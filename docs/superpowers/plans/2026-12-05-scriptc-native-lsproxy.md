# Native lsproxy via scriptc — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the lsproxy daemon (`apps/proxy`) and CLI (`apps/cli`) as fully static scriptc executables, with no Node islands. Then decide what remains of the experimental Rust bridge (PRs #299–#301).

**Architecture:** Three changes unblock a native build:

1. Workspace packages compile from their TypeScript sources through the `scriptc` export condition instead of from `dist/*.js`.
2. zod leaves every module the daemon and CLI reach at run time. A hand-written, typed JSON-RPC envelope guard replaces `messageSchema` in the transports, and the server's param validation becomes opt-in, loaded only when it is used.
3. The remaining scriptc blockers in `apps/proxy` and the bridge code get rewritten into shapes scriptc compiles.

zod stays the source of truth for the published `@lspeasy/core/schemas` API and for Node-hosted validation. It just stops being reachable from the native entry points.

**Tech Stack:** TypeScript 5 strict, scriptc 0.5.0 (LLVM backend), zod 4.6, Vitest, Rust 2024 (bridge only), pnpm workspace.

## Baseline (measured 2026-12-04, scriptc 0.5.0, PR #301 head `588711c`)

| Entry | Static | Hard blockers | Notes |
|---|---|---|---|
| `apps/proxy/src/main.ts` | 99% (7369/7379) | 4 | 4552 statements in the dynamic tier. zod would run in an object-model Node island. |
| `apps/cli/src/index.ts` | 99% (4444/4456) | 0 | Builds only with a Node island for zod (9.7 MB). With `--node-islands=off`: `SC1016` circular import in `zod/v4/core/util.js:857`. |
| `apps/cli/src/cli.ts` (the `lsproxy` bin) | — | — | `scriptc coverage` was OOM-killed under a 3 GB memory cgroup. Re-measure on a larger runner (Task 0). |

Hard blockers in `apps/proxy`:

- `proxy-server.ts:31`: `Set<Socket>`. `SC1090`: Set elements must be numbers, strings, booleans, bigints or identity references.
- `proxy-session.ts:38`: `new LSPServer(...)`. `SC1090`: constructing values other than classes declared in the program. `@lspeasy/server` is compiled from `dist/*.js`.
- `proxy-session.ts:86`: `polyfill.patchCapabilities?.(caps)` read on a union. `SC1090`: narrow first.
- `stdio-mux-bridge.ts:77` (PR #300 only): `this.output.write(frame, done)` with an optional `done`. `SC2020`: write-completion callbacks of this shape.

Where zod enters the native graphs:

- `packages/core/src/transport/socket.ts` and `tcp.ts` import `messageSchema`. The daemon reaches them through `socketToTransport` and `duplexToTransport`; the CLI through `SocketTransport`.
- `packages/server/src/validation.ts` statically imports `@lspeasy/core/schemas`, the full LSP protocol zod schemas. `server.ts:45` imports it eagerly, even when `validateParams: false`.
- Remaining hand-offs that `scriptc coverage --print=diagnostics` reports at `backend-pool.ts:76`, `proxy-server.ts:77` and `stdio-mux-bridge.ts:99`. Trace these in Task 3.

## Decision record: zod-compiler and `z.compile()`

Both were evaluated on 2026-12-04 against `packages/core/src/jsonrpc/schemas.ts`. **Neither is used on the native path.**

- **`z.compile()` / `zod/compile`** (zod ≥ 4.5) generates validators with `new Function` at run time. A scriptc executable has no engine to evaluate that code. It also keeps the whole zod runtime in the graph.
- **zod-compiler 2.0.14** (build-time) compiles all 7 envelope schemas at 100% (`zod-compiler check`). However:
  - Every emit mode (`schema`, `bag`, `compact`) still imports `zod` and `zod/v4/core` at run time, for `config()` and `ZodRealError`. The `schema` and `compact` modes also re-import the source schemas.
  - The generated `.compiled.ts` is untyped JS: 166 implicit-`any` errors under `strict`, so it would need `// @ts-nocheck` and would land in scriptc's dynamic tier.
  - Even with `// @ts-nocheck`, `scriptc build --node-islands=off` refuses it: `SC2020` on `Object.defineProperty` (line 8) and `SC1090` on union reads of `.continue` (lines 19, 27, 37, 87, …).
- **Allowed later, Node-only:** zod-compiler (`--emit compact`) may be used to speed up `@lspeasy/server` param validation in Node hosts, but only if profiling shows validation is hot. That is out of scope here. If adopted, the generated files must never be reachable from `apps/proxy/src/main.ts` or `apps/cli/src/cli.ts`; Task 3's guard test enforces this.

## Global Constraints

- TypeScript strict, no `any` in new code. Named exports, no default exports.
- Don't break the published API. `messageSchema` and friends stay exported from `@lspeasy/core/schemas`, and `Message` and the related types stay exported from `@lspeasy/core`. Every package change needs a changeset (`pnpm changeset`).
- Pin scriptc in one place (`scripts/scriptc/VERSION`). Upgrading it is a separate PR, because 0.5.0 shipped a long breaking-changes list and minors keep refusing shapes that used to compile.
- Every task leaves green: `pnpm exec vitest run`, `pnpm type-check`, `pnpm lint`, plus the Task 0 coverage gate for whatever entry the task targets.
- Run vitest and oxlint from the **repo root** (root `vitest.config.ts` owns the include globs).
- Don't add `// scriptc-allow` escapes or `scriptc types patch` entries to paper over the blockers listed above. Fix the shape. Type patches are fine only for wrong third-party declarations, each recorded in this plan.

---

## File Structure

| File | Responsibility |
|---|---|
| `scripts/scriptc/VERSION` (new) | Pinned scriptc version (`0.5.0`) |
| `scripts/scriptc/coverage.sh` (new) | Runs `scriptc coverage` on the native entries; `--fail-on` per stage |
| `.github/workflows/scriptc.yml` (new) | Non-blocking coverage job; becomes blocking in Task 7 |
| `packages/*/package.json`, `apps/proxy/package.json` (modify) | Add the `scriptc` export condition pointing at `src/*.ts` |
| `packages/core/src/jsonrpc/validate.ts` (new) | `parseMessage(value: unknown): Message \| null`, a typed envelope guard with no zod |
| `packages/core/src/jsonrpc/validate.test.ts` (new) | Differential tests: guard vs `messageSchema.safeParse` |
| `packages/core/src/transport/{socket,tcp,shared-worker}.ts` (modify) | Use `parseMessage` instead of `messageSchema` |
| `packages/server/src/server.ts`, `validation.ts` (modify) | Load param validation lazily; nothing loads when `validateParams: false` |
| `apps/proxy/src/proxy-session.ts` (modify) | `validateParams: false`; narrow the polyfill union |
| `apps/proxy/src/proxy-server.ts` (modify) | `Map<number, Socket>` instead of `Set<Socket>` |
| `apps/proxy/src/native-graph.test.ts` (new) | Asserts no zod module is reachable from the daemon entry |
| `apps/proxy/src/stdio-mux-bridge.ts`, `native/lsproxy-bridge/src/main.rs`, `apps/cli/src/connect.ts`, `apps/cli/src/native-bridge.ts` (PR stack) | Bridge fixes and rework (Task 6) |

---

## Task 0: Coverage harness and baseline

**Files:** create `scripts/scriptc/VERSION`, `scripts/scriptc/coverage.sh`, `.github/workflows/scriptc.yml`

- [ ] **Step 1:** Write `0.5.0` to `scripts/scriptc/VERSION`.
- [ ] **Step 2:** Write `coverage.sh`. It installs `scriptc@$(cat VERSION)` into a temp prefix (the CLI requires Node ≥ 24). Then, for each entry in `apps/proxy/src/main.ts` and `apps/cli/src/cli.ts`, it runs `scriptc coverage <entry> --node-islands=off --print=diagnostics`, writes the report to `.scriptc-reports/<name>.txt`, and passes through a `--fail-on` value given as `$1` (default: none).
- [ ] **Step 3:** Add `.github/workflows/scriptc.yml`: Node 24, `pnpm install --frozen-lockfile`, `pnpm build`, `scripts/scriptc/coverage.sh`, and upload `.scriptc-reports/` as an artifact. Set `continue-on-error: true` for now. Use a runner with ≥ 8 GB RAM: `cli.ts` coverage OOMs at 3 GB.
- [ ] **Step 4:** Run it once and paste the `cli.ts` numbers into the Baseline table above. That entry was never measured.
- [ ] **Step 5:** Commit: `ci: add non-blocking scriptc coverage job`.

## Task 1: Compile workspace packages from TypeScript source

Why: proxy blocker #2 (`new LSPServer`) and most of the 272 "trusts unverified types" conversions come from scriptc compiling `@lspeasy/*` from `dist/*.js`. scriptc picks a package's `scriptc` export branch before `node`/`import`/`default`, and compiles `.ts` workspace sources as program code.

**Files:** `packages/{core,client,server,middleware,polyfill}/package.json`, `apps/proxy/package.json`

- [ ] **Step 1:** For every `exports` entry, add `"scriptc": "./src/<same path>.ts"` after `types`. Example for core:

```json
".": { "types": "./dist/index.d.ts", "scriptc": "./src/index.ts", "import": "./dist/index.js" },
"./transport/socket": { "types": "./dist/transport/socket.d.ts", "scriptc": "./src/transport/socket.ts", "import": "./dist/transport/socket.js" }
```

- [ ] **Step 2:** Make sure `src/` ships in the published tarball (`files`). Otherwise an installed consumer resolving `scriptc` fails with a missing file. Alternatively, set `"scriptc": { "source": true }` only for workspace builds. Choose one approach and record why in the changeset.
- [ ] **Step 3:** Add a unit test that loads each `package.json` and asserts every `exports` key has a `scriptc` branch whose file exists, so a newly added subpath can't silently fall back to `dist`.
- [ ] **Step 4:** Re-run `coverage.sh`. Expected: `proxy-session.ts:38` clears, and "compiled from its JavaScript" disappears for `@lspeasy/*`. Record the new numbers.
- [ ] **Step 5:** Changeset (patch, all touched packages). Commit: `build: publish scriptc export condition for workspace packages`.

## Task 2: Typed JSON-RPC envelope guard (zod off the transport path)

**Files:** create `packages/core/src/jsonrpc/validate.ts` and `validate.test.ts`; modify `transport/socket.ts` (two sites), `transport/tcp.ts`, `transport/shared-worker.ts` (two sites)

- [ ] **Step 1: Write the failing differential test.** Use a fixture table of valid and invalid messages: each of the four message kinds; missing or wrong `jsonrpc`; `id` as null, string, number, boolean or object; `method` that isn't a string; `error` missing `code` or `message`; `params` and `result` absent vs `undefined`; extra top-level keys; arrays; primitives. For each fixture, assert that `parseMessage(x) === null` exactly when `!messageSchema.safeParse(x).success`.
- [ ] **Step 2: Decide the two zod quirks and pin them in tests.** Checked against zod 4.6.7 on 2026-12-04, `messageSchema.safeParse` behaves like this:

  | Input | zod today |
  |---|---|
  | `{jsonrpc, id: 1, result: 2, extra: true}` | accepted; `data` **drops `extra`** |
  | `{jsonrpc, id: null, method: 'x'}` | accepted **as a notification**; `data` drops `id` |
  | `{jsonrpc, id: 1}` (no `result`, no `error`) | rejected |
  | `{jsonrpc, id: 1, error: 'bad'}` / `error: {}` | rejected |
  | `{jsonrpc, id: 1, method: 1}` | rejected |
  | `{jsonrpc, id: null, result: 1}` | rejected |

  - **Unknown keys.** **(a) Preserve:** return the input object (recommended for a proxy; vendor extensions survive). **(b) Strip:** exact parity with today.
  - **`id: null` on a message with `method`.** Today a malformed request silently becomes a notification, so the sender never gets a response. Options: **(a) Reject** it (recommended; JSON-RPC requires string or number ids in LSP), or **(b) keep zod's behavior**.

  Write the tests for the chosen behaviors, and list every behavior change in the changeset.
- [ ] **Step 3: Implement.** Use `typeof`/`in` checks only: no zod import, no `Object.defineProperty`, no unions read without narrowing. Shape (zod-parity accept set, before applying the Step 2 decisions):

```ts
// packages/core/src/jsonrpc/validate.ts
import type { Message } from './messages.js';

function isId(v: unknown): v is string | number {
  return typeof v === 'string' || typeof v === 'number';
}

/** Structural JSON-RPC 2.0 envelope check. Same accept/reject set as
 *  `messageSchema` (see validate.test.ts), without loading zod. */
export function parseMessage(value: unknown): Message | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const m = value as Record<string, unknown>;
  if (m['jsonrpc'] !== '2.0') return null;
  // Request or notification. zod accepts any `id` here; Step 2 may tighten it.
  if (typeof m['method'] === 'string') return value as Message;
  if (!isId(m['id'])) return null;
  if ('result' in m) return value as Message; // success response; any JSON result
  const e = m['error'];
  if (typeof e !== 'object' || e === null) return null;
  const err = e as Record<string, unknown>;
  if (typeof err['code'] !== 'number' || typeof err['message'] !== 'string') return null;
  return value as Message; // error response
}
```

  Add every row of the Step 2 table to the Step 1 fixtures. The differential test is the spec: where Step 2 deliberately departs from zod, mark that fixture as an expected difference rather than deleting it.
- [ ] **Step 4:** Replace the five `messageSchema.safeParse` sites with `parseMessage`. Keep the exact error strings (`'Invalid JSON-RPC message received on socket transport'` / `'… TCP transport'`). Keep `jsonrpc/schemas.ts` and its exports unchanged.
- [ ] **Step 5:** Update the comment in `packages/core/src/transport/index.ts` (around line 23) that says socket/tcp/shared-worker are the only transports that pull zod. After this task none do.
- [ ] **Step 6:** Benchmark `parseMessage` vs `safeParse` in `vitest.benchmark.config.ts` and note the result in the changeset.
- [ ] **Step 7:** Changeset (`@lspeasy/core` minor if you chose (a), patch otherwise). Commit: `perf(core): validate JSON-RPC envelopes without zod`.

## Task 3: Lazy server param validation, and prove zod is unreachable

**Files:** `packages/server/src/server.ts`, `packages/server/src/validation.ts`, `apps/proxy/src/proxy-session.ts`; create `apps/proxy/src/native-graph.test.ts`

- [ ] **Step 1:** In `server.ts`, replace the static `import { validateParams } from './validation.js'` (line 45). Load validation on first use, only when `options.validateParams !== false`, and cache it per server. Handlers already `await`, so the wrap at lines 211–216 and 267–272 can await the loader. Add a test that a server constructed with `validateParams: false` never loads `validation.js` (mock the module and assert no import).
- [ ] **Step 2:** Pass `validateParams: false` in `ProxySession`'s `new LSPServer({...})`, matching `pass-through.test.ts`. The proxy forwards params verbatim and the backend validates them.
- [ ] **Step 3:** Trace the remaining zod hand-offs reported at `backend-pool.ts:76`, `proxy-server.ts:77` and `stdio-mux-bridge.ts:99` with `scriptc coverage apps/proxy/src/main.ts --node-islands=off --print=diagnostics`. Move any zod-valued import those modules make to a lazy import or a non-zod helper.
- [ ] **Step 4:** Write `native-graph.test.ts`. Walk the static import graph from `apps/proxy/src/main.ts` and `apps/cli/src/cli.ts` with the TypeScript module resolver under the `scriptc` condition, skipping dynamic imports, and fail if any resolved file is under `node_modules/zod` or is a `*.compiled.ts`. Model it on `apps/cli/src/startup-purity.test.ts`. This is the guard that keeps zod and zod-compiler output off the native path.
- [ ] **Step 5:** Re-run `coverage.sh`. Expected: the "Node islands" section no longer lists `zod` for either entry.
- [ ] **Step 6:** Changesets: `@lspeasy/server` minor (validation is now lazy, observable timing), `@lsproxy/proxy` patch. Commit: `perf(server): load param validation only when enabled`.

## Task 4: Remaining apps/proxy blockers

**Files:** `apps/proxy/src/proxy-server.ts`, `apps/proxy/src/proxy-session.ts`

- [ ] **Step 1:** Change `activeSockets: Set<Socket>` to `Map<number, Socket>` keyed by a counter. Assign the id in the connection handler and delete it in `'close'`. `stop()` iterates `.values()`. Existing `proxy-server.test.ts` covers shutdown; add a case where two sockets are open at `stop()`.
- [ ] **Step 2:** In `resolveCapabilities`, narrow before calling: `const patch = polyfill.patchCapabilities; return patch ? (patch(caps) ?? caps) : caps;`. If coverage still reports the union, give `applicablePolyfills` a declared return element type with `patchCapabilities` present on every arm (optional function type), rather than relying on inference.
- [ ] **Step 3:** Clear the `SC6001`/`SC6014` divergences at `backend-pool.ts:151` (client-capabilities literal copied into the `ClientCapabilities` layout). Annotate the literal as `ClientCapabilities` at its declaration, written in the type's key order, so no conversion copies it. These compile today, but key order can differ from Node's, which matters for byte-identical `initialize` traffic.
- [ ] **Step 4:** `coverage.sh --fail-on blockers` passes for `apps/proxy/src/main.ts`. Commit: `refactor(proxy): remove scriptc blockers`.

## Task 5: CLI residue

**Files:** depends on the Task 0 report for `cli.ts`

- [ ] **Step 1:** **commander 15 island gap** (`lib/option.js:184`: `'string[] | undefined.includes'`, `SC2020`). Find out whether it is reached at startup. If it is, file an upstream scriptc issue with a minimal repro, and meanwhile add a `scriptc types patch commander …` only if the declaration is wrong. Otherwise record it as an accepted deferred site.
- [ ] **Step 2:** **smol-toml `stringify` `instanceof`** (5 deferred sites, `dist/stringify.js:39–43`). This runs only when the CLI writes TOML (`config` subcommands). Either keep it as a deferred site and add an integration test proving the native binary errors clearly on that path, or switch writes to a typed serializer. Decide in this step.
- [ ] **Step 3:** **`LSPAnySchema` reference** (`packages/core/dist/protocol/schemas.js:487–488`). Confirm it disappears after Tasks 1–3. If not, find which CLI module still reaches `@lspeasy/core/schemas` and make that import lazy.
- [ ] **Step 4:** `coverage.sh --fail-on blockers` passes for `apps/cli/src/cli.ts`. Commit.

## Task 6: Land or rework the bridge PR stack (#299 → #300 → #301)

- [ ] **Step 1: #299.** Update the pin in `scripts/scriptc/serialize-framing.ts` from `scriptc@0.1.7` to `$(cat scripts/scriptc/VERSION)`. Rebase onto `develop` and merge.
- [ ] **Step 2: #300, Rust server.** Replace the nonblocking `accept()` + `thread::sleep(10ms)` loop with a blocking `accept()` on a dedicated thread. Watch daemon exit from the existing `child.try_wait()` path on a second thread, or with `child.wait()`, and shut the listener down from there. This removes up to 10 ms of connect latency and 100 wakeups/s while idle. Add a Rust test that measures connect-to-first-byte under 5 ms on loopback.
- [ ] **Step 3: #300, Node side.** In `StdioMuxBridge.accept`, stop doing `Buffer.concat([this.buffer, chunk])` on every chunk, which is quadratic near the 16 MiB frame cap. Keep a chunk list plus a running length and copy once when a full frame is available. Add a test that streams one 16 MiB frame in 4 KiB chunks.
- [ ] **Step 4: #300, scriptc blocker.** In `writeFrame`, call `this.output.write(frame, done)` only when `done` is defined, and `this.output.write(frame)` otherwise (`SC2020` at line 77).
- [ ] **Step 5: #301, rework.** The Rust server's socket carries plain LSP on each connection, so the Node CLI doesn't need the Rust `client`. Delete `connectNativeBridge` and `probeNativeBridge` and keep the existing `SocketTransport` / `createConnection` paths. Only `spawnDaemon` changes, to launch `lsproxy-bridge server … -- node bridge-main.js`. Keep the Commander typing fixes from `ae46090` and `588711c`.
- [ ] **Step 6:** Merge the reworked #300 and #301 behind `LSPROXY_BRIDGE_BIN` (still opt-in).

## Task 7: Native daemon and CLI builds

- [ ] **Step 1:** `scriptc build apps/proxy/src/main.ts --node-islands=off -o dist-native/lsps`, plus a Linux build with `--static` (musl target). Same for `apps/cli/src/cli.ts` → `dist-native/lsproxy`.
- [ ] **Step 2:** Run the proxy e2e and integration suites against the native binaries as well as Node: same fixtures, compare outputs. Add a vitest project that selects the binary through `LSPROXY_PROXY_BIN` / `LSPROXY_CLI_BIN`.
- [ ] **Step 3:** Measure and record cold start (`lsproxy --help`, `lsproxy status`), daemon RSS idle and with 2 backends, and binary size, Node vs native.
- [ ] **Step 4:** Flip `.github/workflows/scriptc.yml` to blocking with `--fail-on blockers,node-islands`, and run Step 2 in CI on Linux x64.

## Task 8: Decide the Rust bridge's future

Once the daemon itself is native (Task 7), it can own the Unix socket directly. That makes the Rust `server` half of #300 redundant. The native daemon also replaces the Node daemon behind it.

- [ ] **Step 1:** If Task 7 passed, remove `lsproxy-bridge server`, `bridge-main.ts` and `StdioMuxBridge`, and make `spawnDaemon` launch the native `lsps` directly.
- [ ] **Step 2:** Keep `lsproxy-bridge client` only if a non-Node, non-scriptc consumer needs a stdio peer (editors, agents). Otherwise replace it with a ~30-line TypeScript relay built by scriptc, so the repo has no Rust toolchain dependency. Measure both and record the choice here.

---

## Out of scope

- Using zod-compiler for Node-hosted validation (see the decision record).
- Windows native builds: the bridge is Unix-only, and scriptc's Windows Node islands are new in 0.5.0.
- Browser and worker transports (`shared-worker.ts` gets the guard from Task 2 only because it shares the call site).
