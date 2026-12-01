import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmSync,
  writeFileSync
} from 'node:fs';
import { isBuiltin, createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');
// Consumers must not be able to resolve the workspace's node_modules.
const scratch = realpathSync(mkdtempSync(join(tmpdir(), 'lspeasy-packed-')));
const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));
const writeJson = (path, value) => writeFileSync(path, JSON.stringify(value, null, 2) + '\n');
const run = (cmd, args, cwd, quiet = false) =>
  execFileSync(cmd, args, {
    cwd,
    env: { ...process.env, NODE_PATH: '' },
    encoding: 'utf8',
    stdio: ['ignore', quiet ? 'pipe' : 'inherit', 'inherit']
  });

const core = '@lspeasy/core';
const downstream = ['@lspeasy/client', '@lspeasy/server'];
const dependencyNames = (manifest) =>
  new Set([
    ...Object.keys(manifest.dependencies ?? {}),
    ...Object.keys(manifest.optionalDependencies ?? {}),
    ...Object.keys(manifest.peerDependencies ?? {})
  ]);

function declarations(path) {
  return readdirSync(path, { withFileTypes: true }).flatMap((entry) => {
    const file = join(path, entry.name);
    if (entry.isDirectory() && entry.name !== 'node_modules') return declarations(file);
    return entry.isFile() && /\.d\.[cm]?ts$/.test(entry.name) ? [file] : [];
  });
}

function packageRoot(resolvedFile, name) {
  for (let dir = dirname(resolvedFile); dir !== dirname(dir); dir = dirname(dir)) {
    const manifest = join(dir, 'package.json');
    if (existsSync(manifest) && readJson(manifest).name === name) return dir;
  }
  assert.fail(`Cannot locate ${name} manifest from ${resolvedFile}`);
}

function audit(ts, packed) {
  const omissions = [];
  for (const [name, { dir, manifest }] of packed) {
    const deps = dependencyNames(manifest);
    const modules = new Set();
    const files = declarations(dir);
    assert(files.length, `No emitted declarations in ${name}; run pnpm build first`);
    for (const file of files) {
      const source = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest);
      const visit = (node) => {
        const specifier =
          ts.isImportDeclaration(node) || ts.isExportDeclaration(node)
            ? node.moduleSpecifier
            : ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)
              ? node.argument.literal
              : ts.isExternalModuleReference(node)
                ? node.expression
                : undefined;
        if (specifier && ts.isStringLiteral(specifier)) {
          const id = specifier.text;
          if (!/^[.#/]/.test(id) && !isBuiltin(id)) {
            const pkg = id
              .split('/')
              .slice(0, id.startsWith('@') ? 2 : 1)
              .join('/');
            if (pkg !== name) {
              modules.add(pkg);
              if (!deps.has(pkg)) omissions.push(`${name}: ${file.slice(dir.length + 1)} → ${pkg}`);
            }
          }
        }
        ts.forEachChild(node, visit);
      };
      visit(source);
    }
    console.log(
      `  ${name} (${files.length} declarations): ${[...modules].sort().join(', ') || 'no external imports'}`
    );
  }
  assert.equal(omissions.length, 0, `Undeclared declaration imports:\n${omissions.join('\n')}`);
}

function checkResolution(ts, dir, shape, installedMajor, packedCore) {
  const options = {
    module: ts.ModuleKind.NodeNext,
    moduleResolution: ts.ModuleResolutionKind.NodeNext
  };
  const resolveModule = (id, importer) => {
    const result = ts.resolveModuleName(
      id,
      importer,
      options,
      ts.sys,
      undefined,
      undefined,
      ts.ModuleKind.ESNext
    ).resolvedModule;
    assert(result, `${id} could not be resolved from ${importer}`);
    const path = realpathSync(result.resolvedFileName);
    assert(path.startsWith(join(dir, 'node_modules') + '/'), `Not isolated: ${path}`);
    return path;
  };
  const fixture = join(dir, 'fixture.ts');
  const localCore = packageRoot(resolveModule(core, fixture), core);
  const importer = join(localCore, 'dist/protocol/capability-methods.d.ts');
  const packagedFile = join(packedCore.dir, 'dist/protocol/capability-methods.d.ts');
  assert.deepEqual(readFileSync(importer), readFileSync(packagedFile));
  const declaredRange = readJson(join(localCore, 'package.json')).dependencies?.['type-fest'];
  assert.match(
    declaredRange ?? '',
    /^\^6\./,
    'Packed core must declare a bounded type-fest 6 range'
  );
  const depRoot = packageRoot(resolveModule('type-fest', importer), 'type-fest');
  const dep = readJson(join(depRoot, 'package.json'));
  assert.match(dep.version, /^6\./);
  assert.equal(
    dep.engines?.node,
    '>=22',
    'Review the supported Node floor if type-fest changes its engines'
  );
  assert.equal(readJson(join(localCore, 'package.json')).engines?.node, '>=22.0.0');
  if (installedMajor) {
    const top = packageRoot(resolveModule('type-fest', fixture), 'type-fest');
    assert.equal(readJson(join(top, 'package.json')).version, installedMajor);
  }
  if (shape === 'downstream') {
    for (const name of downstream) {
      assert.equal(packageRoot(resolveModule(core, resolveModule(name, fixture)), core), localCore);
    }
  }
  return dep;
}

let passed = false;
try {
  const projects = JSON.parse(run('pnpm', ['-r', 'list', '--depth', '-1', '--json'], root, true));
  const packed = new Map();
  for (const project of projects.filter(({ private: isPrivate }) => isPrivate === false)) {
    const area = join(scratch, project.name.replace(/[@/]/g, '-'));
    mkdirSync(area);
    run('pnpm', ['pack', '--pack-destination', area], project.path, true);
    const tar = join(
      area,
      readdirSync(area).find((entry) => entry.endsWith('.tgz'))
    );
    run('tar', ['-xzf', tar, '-C', area], scratch);
    const dir = join(area, 'package');
    packed.set(project.name, { tar, dir, manifest: readJson(join(dir, 'package.json')) });
  }

  let audited = false;
  const failures = [];
  for (const manager of ['npm', 'pnpm']) {
    for (const shape of ['core', 'downstream']) {
      for (const version of [null, '4.41.0', '6.0.3']) {
        const label = `${manager}/${shape}/type-fest-${version ?? 'none'}`;
        const dir = join(scratch, label.replaceAll('/', '-'));
        mkdirSync(dir);
        copyFileSync(join(here, `${shape}.ts.txt`), join(dir, 'fixture.ts'));
        const dependencies = {
          [core]: `file:../${packed.get(core).tar.slice(scratch.length + 1)}`,
          typescript: '6.0.3',
          '@types/node': '^20.0.0',
          '@types/ws': '^8.0.0'
        };
        if (shape === 'downstream') {
          for (const name of downstream) {
            dependencies[name] = `file:../${packed.get(name).tar.slice(scratch.length + 1)}`;
          }
        }
        if (manager === 'pnpm') {
          // Pack rewrites workspace:* into a release version. Point that edge at
          // the tested tarball even if the same version already exists in npm.
          const overrides =
            shape === 'downstream' ? `overrides:\n  '${core}': '${dependencies[core]}'\n` : '';
          writeFileSync(
            join(dir, 'pnpm-workspace.yaml'),
            `nodeLinker: isolated\nhoist: false\n${overrides}`
          );
        }
        if (version) dependencies['type-fest'] = version;
        writeJson(join(dir, 'package.json'), {
          name: 'packed-consumer',
          private: true,
          type: 'module',
          dependencies
        });
        writeJson(join(dir, 'tsconfig.json'), {
          compilerOptions: {
            target: 'ES2022',
            module: 'NodeNext',
            strict: true,
            verbatimModuleSyntax: true,
            isolatedModules: true,
            noEmit: true,
            skipLibCheck: false,
            types: ['node']
          },
          files: ['fixture.ts']
        });
        try {
          const install =
            manager === 'npm'
              ? ['install', '--ignore-scripts', '--no-audit', '--no-fund', '--prefer-offline']
              : ['install', '--ignore-scripts', '--reporter=append-only', '--prefer-offline'];
          run(manager, install, dir, true);
          const require = createRequire(join(dir, 'package.json'));
          const ts = require('typescript');
          if (!audited) {
            audited = true;
            try {
              audit(ts, packed);
            } catch (error) {
              failures.push(error.message);
            }
          }
          // Compile before inspecting resolution to report the actual consumer diagnostic.
          run(
            process.execPath,
            [require.resolve('typescript/bin/tsc'), '-p', 'tsconfig.json'],
            dir
          );
          const dep = checkResolution(ts, dir, shape, version, packed.get(core));
          console.log(`PASS ${label} (core resolves type-fest ${dep.version})`);
        } catch (error) {
          failures.push(`${label}: ${error.message}`);
          console.error(failures.at(-1));
        }
      }
    }
  }
  assert(audited, 'No packed archives were audited');
  assert.equal(failures.length, 0, failures.join('\n'));
  passed = true;
} finally {
  if (passed && !process.env.KEEP_PACKED_CONSUMERS)
    rmSync(scratch, { recursive: true, force: true });
  else console.log(`Packed-consumer artifacts: ${scratch}`);
}
