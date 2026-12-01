---
"@lspeasy/core": major
"@lspeasy/client": major
"@lspeasy/server": major
"@lspeasy/middleware-pino": major
---

Require Node.js 22 or later for core, client, server, and the Pino middleware (which now peers on the new core major). Core now declares type-fest 6, which its published TypeScript declarations import, so consumers no longer depend on a missing or incompatible hoisted copy. If you still use Node.js 20, remain on the previous major versions.
