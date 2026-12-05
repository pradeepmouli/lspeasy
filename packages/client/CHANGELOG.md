# @lspeasy/client

## 4.0.0

### Major Changes

- 9049cbd: Require Node.js 22 or later for core, client, server, and the Pino middleware (which now peers on the new core major). Core now declares type-fest 6, which its published TypeScript declarations import, so consumers no longer depend on a missing or incompatible hoisted copy. If you still use Node.js 20, remain on the previous major versions.

### Patch Changes

- Updated dependencies [9049cbd]
- Updated dependencies
  - @lspeasy/core@4.0.0

## 3.1.11

### Patch Changes

- - chore(deps): update runtime dependencies
- 75fb8a2: Update Zod to 4.6.7 across the client, core, server, and CLI. Update camelcase to 10 in the client and server, and update Commander to 15.1 and smol-toml to 1.9.1 in the CLI.
- Updated dependencies
- Updated dependencies [75fb8a2]
  - @lspeasy/core@3.0.2

## 3.1.10

### Patch Changes

- - chore(deps): update runtime dependencies
- Updated dependencies
  - @lspeasy/core@3.0.1

## 3.1.9

### Patch Changes

- 027e839: **Breaking (`@lspeasy/core`): runtime validation moved to `@lspeasy/core/schemas`.**
  
  The main barrel now exports **types and transports only** — it no longer pulls
  in zod. Anything that validates at runtime (`LSPSchemas`, `getSchemaForMethod`,
  `getResultSchemaForMethod`, every `*ParamsSchema`, the `jsonrpc` message
  schemas, `exampleFromZod`, `unwrapZodType`) moved to the `./schemas` subpath.
  
  ```diff
  - import { getSchemaForMethod, LSPSchemas } from '@lspeasy/core';
  + import { getSchemaForMethod, LSPSchemas } from '@lspeasy/core/schemas';
  ```
  
  Types are unchanged:
  
  ```ts
  import type { WorkspaceEdit, Transport } from '@lspeasy/core';
  ```
  
  **Also breaking: the browser transport implementations left the main barrel.**
  `SharedWorkerTransport` pulls zod (it validates envelopes arriving over a port
  anything can post to), so keeping any of them on the barrel kept zod on it.
  Five values moved:
  
  ```diff
  - import { WebSocketTransport, createWebSocketClient } from '@lspeasy/core';
  + import { WebSocketTransport, createWebSocketClient } from '@lspeasy/core/transport/websocket';
  
  - import { DedicatedWorkerTransport } from '@lspeasy/core';
  + import { DedicatedWorkerTransport } from '@lspeasy/core/transport/dedicated-worker';
  
  - import { SharedWorkerTransport } from '@lspeasy/core';
  + import { SharedWorkerTransport } from '@lspeasy/core/transport/shared-worker';
  
  - import { TransportEventEmitter } from '@lspeasy/core';
  + import { TransportEventEmitter } from '@lspeasy/core/transport/events';
  ```
  
  Their option types (`WebSocketTransportOptions`, …), the `Transport` interface,
  `isMessage` and `isWorkerTransportEnvelope` all stay on the barrel. Node
  transports were already only on `@lspeasy/core/node` and are unaffected.
  
  Every transport now also has a per-transport subpath (`@lspeasy/core/transport/stdio`,
  `/tcp`, `/socket`, `/ipc`, …). Prefer them over both aggregates when you need
  only one: `@lspeasy/core/node` re-exports every Node transport and
  `@lspeasy/core/transport` every portable one, and `Tcp`/`Socket`/`SharedWorker`
  import zod to validate frames read off a channel anything can write to — so
  importing an aggregate for `StdioTransport` alone costs you zod.
  `packages/core/src/transport/index.ts` documents which transports pull what.
  
  Two composed schemas are newly exported from `@lspeasy/core/schemas`:
  `TextEditArraySchema` and `NonEmptyWorkspaceEditSchema`.
  
  **`lsproxy` cold start is ~40% faster.** `lsproxy --version` drops from a 0.08s
  median to 0.05s, and its startup module graph from 194 modules to 104 with zero
  zod modules (previously 79). The CLI's Commander tree, help text, JSON Schemas
  and examples are now precomputed at build time instead of walked from zod
  schemas on every invocation; the schemas that validate a language server's
  *response* load on demand, after a request has already completed.
  `apps/cli/src/startup-purity.test.ts` and
  `packages/core/src/barrel-purity.test.ts` keep it that way.
  
  `@lspeasy/client` makes its two dynamic-capability guards load on demand, so
  importing the client no longer pulls zod onto a consumer's startup path. No API
  change.
  
  `@lsproxy/proxy` imports `StdioTransport` from the narrow
  `@lspeasy/core/transport/stdio` subpath instead of the `@lspeasy/core/node`
  aggregate, so spawning a backend no longer loads zod. No API change.
- Updated dependencies [027e839]
  - @lspeasy/core@3.0.0

## 3.1.8

### Patch Changes

- fc6e0e3: - chore: upgrade to TypeScript 7, pin docs app to TS6 for typedoc compat
  - chore: bump typedoc-plugin-skillit to 2.0.3, remove unused @to-skills/vitepress
  - chore: pnpm update --latest across the workspace
- Updated dependencies [fc6e0e3]
  - @lspeasy/core@2.7.1

## 3.1.7

### Patch Changes

- Updated dependencies [8df99f3]
- Updated dependencies [681ce70]
- Updated dependencies [944d94d]
  - @lspeasy/core@2.7.0

## 3.1.6

### Patch Changes

- Updated dependencies [c44550e]
  - @lspeasy/core@2.6.1

## 3.1.5

### Patch Changes

- Updated dependencies [bf94e80]
  - @lspeasy/core@2.6.0

## 3.1.4

### Patch Changes

- Updated dependencies [6d973ba]
  - @lspeasy/core@2.5.0

## 3.1.3

### Patch Changes

- Updated dependencies [36f42f6]
  - @lspeasy/core@2.4.0

## 3.1.2

### Patch Changes

- 0d93464: Move `camelcase` from root devDependencies to package dependencies — it is imported at runtime by capability-proxy and was missing from installed packages

## 3.1.1

### Patch Changes

- Updated dependencies [0eb1694]
- Updated dependencies [03fd44c]
  - @lspeasy/core@2.3.0

## 3.1.0

### Minor Changes

- [#111](https://github.com/pradeepmouli/lspeasy/pull/111) [`c1d8792`](https://github.com/pradeepmouli/lspeasy/commit/c1d8792b653440cfe0f7611c1460b5e4c726fc42) Thanks [@pradeepmouli](https://github.com/pradeepmouli)! - - feat: bundle lsp-refactor Claude Code plugin + skill
  - feat(cli): add @lspeasy/cli — LSP-driven refactor CLI
  - fix(client): support rootUri/workspaceFolders + normalize numeric textDocumentSync

### Patch Changes

- Updated dependencies [[`c1d8792`](https://github.com/pradeepmouli/lspeasy/commit/c1d8792b653440cfe0f7611c1460b5e4c726fc42)]:
  - @lspeasy/core@2.2.0

## 3.0.3

### Patch Changes

- [`496936a`](https://github.com/pradeepmouli/lspeasy/commit/496936aa66bb1b7b5ddd1f336a7ef2ae4d6a59d4) Thanks [@pradeepmouli](https://github.com/pradeepmouli)! - Fix trailing comma in core package.json that caused ERR_PNPM_JSON_PARSE on install; remove duplicate zod devDependency entry that shadowed the optionalDependency range.

- Updated dependencies [[`496936a`](https://github.com/pradeepmouli/lspeasy/commit/496936aa66bb1b7b5ddd1f336a7ef2ae4d6a59d4)]:
  - @lspeasy/core@2.1.3

## 3.0.2

### Patch Changes

- [#63](https://github.com/pradeepmouli/lspeasy/pull/63) [`55b8573`](https://github.com/pradeepmouli/lspeasy/commit/55b857348a19535edc37d94b97bc3afe20934ddb) Thanks [@pradeepmouli](https://github.com/pradeepmouli)! - - refactor: extract shared capability guard logic into @lspeasy/core
  - fix: improve CI workflow quality and consistency
- Updated dependencies [[`55b8573`](https://github.com/pradeepmouli/lspeasy/commit/55b857348a19535edc37d94b97bc3afe20934ddb)]:
  - @lspeasy/core@2.1.2

## 3.0.1

### Patch Changes

- [#61](https://github.com/pradeepmouli/lspeasy/pull/61) [`b6ccbcc`](https://github.com/pradeepmouli/lspeasy/commit/b6ccbcc6bb97253d27586ccc43960af910935394) Thanks [@pradeepmouli](https://github.com/pradeepmouli)! - - test: trigger CI pipeline

- Updated dependencies [[`b6ccbcc`](https://github.com/pradeepmouli/lspeasy/commit/b6ccbcc6bb97253d27586ccc43960af910935394)]:
  - @lspeasy/core@2.1.1

## 3.0.0

### Major Changes

- [`c30becc`](https://github.com/pradeepmouli/lspeasy/commit/c30becc8835b03d96ed6e75202fba1ee0aed2a70) Thanks [@pradeepmouli](https://github.com/pradeepmouli)! - BREAKING CHANGE: Unified, fluent capability registration API

  **Server** — `setCapabilities` → `registerCapabilities` (now fluent, returns narrowed type):

  ```ts
  // Before
  server.setCapabilities({ hoverProvider: true });
  server.onRequest("textDocument/hover", handler);

  // After
  const server = new LSPServer().registerCapabilities({ hoverProvider: true });
  server.textDocument.onHover(handler);
  ```

  **Client** — `setCapabilities` → `registerCapabilities` (now fluent, returns narrowed type):

  ```ts
  // Before
  client.setCapabilities({ textDocument: { hover: {} } });

  // After
  const client = new LSPClient().registerCapabilities({
    textDocument: { hover: {} },
  });
  ```

  **Removed** — `registerCapability(key, value)` (singular) on both server and client.
  Use `registerCapabilities({ [key]: value })` instead.

## 2.1.0

### Minor Changes

- [#54](https://github.com/pradeepmouli/lspeasy/pull/54) [`fb73940`](https://github.com/pradeepmouli/lspeasy/commit/fb73940174cc4fa77d0909957c68177fc708b796) Thanks [@github-actions](https://github.com/apps/github-actions)! - ### Features\n\n• add find-skills documentation to assist users in discovering and installing agent skills
  • enhance project constitution with workflow-specific quality gates and templates
  • implement partial result sender for progress notifications
  • add requirements for SharedWorkerTransport error handling and client isolation
  • add feature spec for LSP protocol compliance gaps\n\n### Bug Fixes\n\n• disable git hooks before Create Pull Request step in changeset workflow
  • remove pnpm cache from report job that doesn't run pnpm install
  • update @typescript/native-preview version to 7.0.0-dev.20260219.1 in package.json and pnpm-lock.yaml
  • use pnpm publish to resolve workspace dependencies
  • remove NODE_AUTH_TOKEN to enable OIDC publishing
  • support NPM_TOKEN authentication fallback for publishing
  • retain manual publish step, only remove registry-url for OIDC
  • remove registry-url from setup-node and use changesets action for OIDC publishing
  • update release workflow to support OIDC and improve npm publishing process
  • configure OIDC properly for npm trusted publishing in release workflow
  • remove StdioTransport re-export from server to maintain browser compatibility
  • correct worker-types export path and add error path test coverage
  • clean up TCP socket listeners and remove redundant partialCollectors Map
  • update coverage threshold for branches to 64
  • remove trailing spaces in date fields for consistency\n\n### Code Refactoring\n\n• move Zod to optional dependencies with v4
  • separate Node-dependent modules into @lspeasy/core/node export
  • remove Node dependencies from CancellationTokenSource, TransportEventEmitter, and PendingRequestTracker
  • use DisposableEventEmitter in ConnectionHealthTracker for browser compatibility\n\n### Documentation\n\n• clarify coverage thresholds in vitest.coverage-all.config.ts
  • add clarifications and enhance user scenarios for LSP protocol compliance\n\n### Other Changes\n\nInitial plan
  chore(deps)(deps-dev): bump @types/node in the typescript group
  Initial plan
  chore(deps)(deps-dev): bump @typescript/native-preview
  chore: configure @changesets/changelog-github for PR-linked changelogs
  chore(deps)(deps-dev): bump the code-quality group with 2 updates
  chore: standardize git hooks and pnpm config
  chore: update simple-git-hooks configuration for pre-commit and pre-push
  chore: version packages
  chore: add changeset to fix workspace dependency resolution
  chore: version packages
  chore: add changeset for Zod dependency migration
  ci: align CI/CD with template-ts standard
  chore: version packages
  chore: add auto-generated changeset for minor release
  Add comments explaining npm version configuration
  Fix npm OIDC authentication by updating npm to v11+
  Initial plan
  chore: version packages
  chore: add auto-generated changeset for patch release
  Initial plan
  chore: version packages
  chore: add auto-generated changeset for patch release
  Initial plan
  chore: version packages
  chore: add changeset for lspeasy rename publication
  chore(deps)(deps-dev): bump the code-quality group with 2 updates
  chore: add check for changesets before versioning and publishing
  chore: enhance release workflow to check package status before versioning
  chore: version packages
  chore: add auto-generated changeset for patch release
  chore(deps)(deps-dev): bump type-fest from 5.4.3 to 5.4.4
  Update documentation to reflect removal of bundle size limits
  Remove bundle size limit configuration
  Initial plan
  Update publish command in release workflow
  Update pnpm and changesets action versions
  Initial plan
  Add once method to DisposableEventEmitter with API parity to Node EventEmitter
  Initial plan
  Update cancellation.ts
  Initial plan
  Update index.ts
  Initial plan
  Update index.ts
  Update client.ts
  chore(spec): close remaining middleware DX tasks
  chore: update package versions to 1.0.2 and enhance changelogs for all packages
  chore(release): set scoped package publish access to public
  Fix root cause: defer promise rejections to allow handler attachment
  Update requests.test.ts
  Update requests.test.ts
  Update client.test.ts
  Fix unhandled promise rejections in client tests
  Initial plan\n\n

### Patch Changes

- Updated dependencies [[`fb73940`](https://github.com/pradeepmouli/lspeasy/commit/fb73940174cc4fa77d0909957c68177fc708b796)]:
  - @lspeasy/core@2.1.0

## 2.0.1

### Patch Changes

- 32b3113: Fix workspace dependency resolution in published packages

## 2.0.0

### Major Changes

- 93ebf66: BREAKING CHANGE: Move Zod from peer dependency to optional dependency

  - Upgraded Zod from v3 to v4
  - Changed from `peerDependencies` to `optionalDependencies`
  - Zod is now completely optional - install it only if you need schema validation

### Patch Changes

- Updated dependencies [93ebf66]
  - @lspeasy/core@2.0.0

## 1.1.0

### Minor Changes

- 452626c: ### Features\n\n• add find-skills documentation to assist users in discovering and installing agent skills
  • enhance project constitution with workflow-specific quality gates and templates
  • implement partial result sender for progress notifications
  • add requirements for SharedWorkerTransport error handling and client isolation
  • add feature spec for LSP protocol compliance gaps\n\n### Bug Fixes\n\n• remove NODE_AUTH_TOKEN to enable OIDC publishing
  • support NPM_TOKEN authentication fallback for publishing
  • retain manual publish step, only remove registry-url for OIDC
  • remove registry-url from setup-node and use changesets action for OIDC publishing
  • update release workflow to support OIDC and improve npm publishing process
  • configure OIDC properly for npm trusted publishing in release workflow
  • remove StdioTransport re-export from server to maintain browser compatibility
  • correct worker-types export path and add error path test coverage
  • clean up TCP socket listeners and remove redundant partialCollectors Map
  • update coverage threshold for branches to 64
  • remove trailing spaces in date fields for consistency\n\n### Code Refactoring\n\n• separate Node-dependent modules into @lspeasy/core/node export
  • remove Node dependencies from CancellationTokenSource, TransportEventEmitter, and PendingRequestTracker
  • use DisposableEventEmitter in ConnectionHealthTracker for browser compatibility\n\n### Documentation\n\n• clarify coverage thresholds in vitest.coverage-all.config.ts
  • add clarifications and enhance user scenarios for LSP protocol compliance\n\n### Other Changes\n\nAdd comments explaining npm version configuration
  Fix npm OIDC authentication by updating npm to v11+
  Initial plan
  chore: version packages
  chore: add auto-generated changeset for patch release
  Initial plan
  chore: version packages
  chore: add auto-generated changeset for patch release
  Initial plan
  chore: version packages
  chore: add changeset for lspeasy rename publication
  chore: add check for changesets before versioning and publishing
  chore: enhance release workflow to check package status before versioning
  chore: version packages
  chore: add auto-generated changeset for patch release
  Update documentation to reflect removal of bundle size limits
  Remove bundle size limit configuration
  Initial plan
  Update publish command in release workflow
  Update pnpm and changesets action versions
  Initial plan
  Add once method to DisposableEventEmitter with API parity to Node EventEmitter
  Initial plan
  Update cancellation.ts
  Initial plan
  Update index.ts
  Initial plan
  Update index.ts
  Update client.ts
  chore(spec): close remaining middleware DX tasks
  chore: update package versions to 1.0.2 and enhance changelogs for all packages
  chore(release): set scoped package publish access to public
  Fix root cause: defer promise rejections to allow handler attachment
  Update requests.test.ts
  Update requests.test.ts
  Update client.test.ts
  Fix unhandled promise rejections in client tests
  Initial plan\n\n

### Patch Changes

- Updated dependencies [452626c]
  - @lspeasy/core@1.1.0

## 1.0.6

### Patch Changes

- d4e427b: ### Features\n\n• add find-skills documentation to assist users in discovering and installing agent skills
  • enhance project constitution with workflow-specific quality gates and templates
  • implement partial result sender for progress notifications
  • add requirements for SharedWorkerTransport error handling and client isolation
  • add feature spec for LSP protocol compliance gaps\n\n### Bug Fixes\n\n• remove NODE_AUTH_TOKEN to enable OIDC publishing
  • support NPM_TOKEN authentication fallback for publishing
  • retain manual publish step, only remove registry-url for OIDC
  • remove registry-url from setup-node and use changesets action for OIDC publishing
  • update release workflow to support OIDC and improve npm publishing process
  • configure OIDC properly for npm trusted publishing in release workflow
  • remove StdioTransport re-export from server to maintain browser compatibility
  • correct worker-types export path and add error path test coverage
  • clean up TCP socket listeners and remove redundant partialCollectors Map
  • update coverage threshold for branches to 64
  • remove trailing spaces in date fields for consistency\n\n### Code Refactoring\n\n• separate Node-dependent modules into @lspeasy/core/node export
  • remove Node dependencies from CancellationTokenSource, TransportEventEmitter, and PendingRequestTracker
  • use DisposableEventEmitter in ConnectionHealthTracker for browser compatibility\n\n### Documentation\n\n• clarify coverage thresholds in vitest.coverage-all.config.ts
  • add clarifications and enhance user scenarios for LSP protocol compliance\n\n### Other Changes\n\nInitial plan
  chore: version packages
  chore: add auto-generated changeset for patch release
  Initial plan
  chore: version packages
  chore: add changeset for lspeasy rename publication
  chore: add check for changesets before versioning and publishing
  chore: enhance release workflow to check package status before versioning
  chore: version packages
  chore: add auto-generated changeset for patch release
  Update documentation to reflect removal of bundle size limits
  Remove bundle size limit configuration
  Initial plan
  Update publish command in release workflow
  Update pnpm and changesets action versions
  Initial plan
  Add once method to DisposableEventEmitter with API parity to Node EventEmitter
  Initial plan
  Update cancellation.ts
  Initial plan
  Update index.ts
  Initial plan
  Update index.ts
  Update client.ts
  chore(spec): close remaining middleware DX tasks
  chore: update package versions to 1.0.2 and enhance changelogs for all packages
  chore(release): set scoped package publish access to public
  Fix root cause: defer promise rejections to allow handler attachment
  Update requests.test.ts
  Update requests.test.ts
  Update client.test.ts
  Fix unhandled promise rejections in client tests
  Initial plan\n\n
- Updated dependencies [d4e427b]
  - @lspeasy/core@1.0.6

## 1.0.5

### Patch Changes

- 08daca7: ### Features\n\n• add find-skills documentation to assist users in discovering and installing agent skills
  • enhance project constitution with workflow-specific quality gates and templates
  • implement partial result sender for progress notifications
  • add requirements for SharedWorkerTransport error handling and client isolation
  • add feature spec for LSP protocol compliance gaps\n\n### Bug Fixes\n\n• support NPM_TOKEN authentication fallback for publishing
  • retain manual publish step, only remove registry-url for OIDC
  • remove registry-url from setup-node and use changesets action for OIDC publishing
  • update release workflow to support OIDC and improve npm publishing process
  • configure OIDC properly for npm trusted publishing in release workflow
  • remove StdioTransport re-export from server to maintain browser compatibility
  • correct worker-types export path and add error path test coverage
  • clean up TCP socket listeners and remove redundant partialCollectors Map
  • update coverage threshold for branches to 64
  • remove trailing spaces in date fields for consistency\n\n### Code Refactoring\n\n• separate Node-dependent modules into @lspeasy/core/node export
  • remove Node dependencies from CancellationTokenSource, TransportEventEmitter, and PendingRequestTracker
  • use DisposableEventEmitter in ConnectionHealthTracker for browser compatibility\n\n### Documentation\n\n• clarify coverage thresholds in vitest.coverage-all.config.ts
  • add clarifications and enhance user scenarios for LSP protocol compliance\n\n### Other Changes\n\nInitial plan
  chore: version packages
  chore: add changeset for lspeasy rename publication
  chore: add check for changesets before versioning and publishing
  chore: enhance release workflow to check package status before versioning
  chore: version packages
  chore: add auto-generated changeset for patch release
  Update documentation to reflect removal of bundle size limits
  Remove bundle size limit configuration
  Initial plan
  Update publish command in release workflow
  Update pnpm and changesets action versions
  Initial plan
  Add once method to DisposableEventEmitter with API parity to Node EventEmitter
  Initial plan
  Update cancellation.ts
  Initial plan
  Update index.ts
  Initial plan
  Update index.ts
  Update client.ts
  chore(spec): close remaining middleware DX tasks
  chore: update package versions to 1.0.2 and enhance changelogs for all packages
  chore(release): set scoped package publish access to public
  Fix root cause: defer promise rejections to allow handler attachment
  Update requests.test.ts
  Update requests.test.ts
  Update client.test.ts
  Fix unhandled promise rejections in client tests
  Initial plan\n\n
- Updated dependencies [08daca7]
  - @lspeasy/core@1.0.5

## 1.0.4

### Patch Changes

- 2666498: Publish renamed lspeasy packages to npm
- Updated dependencies [2666498]
  - @lspeasy/core@1.0.4

## 1.0.3

### Patch Changes

- cc02538: ### Features\n\n• add find-skills documentation to assist users in discovering and installing agent skills
  • enhance project constitution with workflow-specific quality gates and templates
  • implement partial result sender for progress notifications
  • add requirements for SharedWorkerTransport error handling and client isolation
  • add feature spec for LSP protocol compliance gaps\n\n### Bug Fixes\n\n• update release workflow to support OIDC and improve npm publishing process
  • configure OIDC properly for npm trusted publishing in release workflow
  • remove StdioTransport re-export from server to maintain browser compatibility
  • correct worker-types export path and add error path test coverage
  • clean up TCP socket listeners and remove redundant partialCollectors Map
  • update coverage threshold for branches to 64
  • remove trailing spaces in date fields for consistency\n\n### Code Refactoring\n\n• separate Node-dependent modules into @lspeasy/core/node export
  • remove Node dependencies from CancellationTokenSource, TransportEventEmitter, and PendingRequestTracker
  • use DisposableEventEmitter in ConnectionHealthTracker for browser compatibility\n\n### Documentation\n\n• clarify coverage thresholds in vitest.coverage-all.config.ts
  • add clarifications and enhance user scenarios for LSP protocol compliance\n\n### Other Changes\n\nUpdate documentation to reflect removal of bundle size limits
  Remove bundle size limit configuration
  Initial plan
  Update publish command in release workflow
  Update pnpm and changesets action versions
  Initial plan
  Add once method to DisposableEventEmitter with API parity to Node EventEmitter
  Initial plan
  Update cancellation.ts
  Initial plan
  Update index.ts
  Initial plan
  Update index.ts
  Update client.ts
  chore(spec): close remaining middleware DX tasks
  chore: update package versions to 1.0.2 and enhance changelogs for all packages
  chore(release): set scoped package publish access to public
  Fix root cause: defer promise rejections to allow handler attachment
  Update requests.test.ts
  Update requests.test.ts
  Update client.test.ts
  Fix unhandled promise rejections in client tests
  Initial plan\n\n
- Updated dependencies [cc02538]
  - @lspeasy/core@1.0.3

## 1.0.2

### Patch Changes

- Bump patch versions to validate release automation and publishing workflow after OIDC trusted publisher setup.
- Updated dependencies
  - @lspeasy/core@1.0.2

## 1.0.1

### Patch Changes

- Fix request lifecycle handling to avoid unhandled promise rejections in cancellation and error-response paths.

  Relocate the pino middleware workspace package from `packages/middleware-pino` to `packages/middleware/pino` and update monorepo workspace/config documentation paths.

  Adjust release and changeset automation defaults for this repository's `master` default branch.

- Updated dependencies
  - @lspeasy/core@1.0.1
