# @webgal/language-server

English | [中文](./README.md)

WebGAL LSP language server supports two running modes: STDio and WebSocket, and can be used for VSCode extensions or browser side language services.

## Install

```bash
npm i @webgal/language-server
```

## Start (CLI)

```bash
npx webgal-lsp --stdio
```

```bash
npx webgal-lsp --ws --wsPort=5882 --wsPath=/webgal-lsp
```

## Embedding as a library

**Importing a library entry point never starts a server.** Only `./cli`
(the `webgal-lsp` command) reads `process.argv` and begins listening. They are
split so embedders can choose when and over which connection to start, instead of
mutating `process.argv` before an import.

| Entry | Purpose |
| :-- | :-- |
| `@webgal/language-server` / `.../node` | Node API: `startServer`, `startWebSocketServer`, `getWsOptions` |
| `@webgal/language-server/cli` | Process entry: picks stdio or WebSocket from `--ws` |
| `@webgal/language-server/browser` | Start inside a browser worker |
| `@webgal/language-server/browser-worker` | Drop-in worker entry script |
| `@webgal/language-server/utils` | Helpers for embedders: snapshot/virtual code → AST, index, document links, folding ranges |

```ts
import {
	startWebSocketServer,
	getWsOptions
} from "@webgal/language-server/node";

startWebSocketServer(
	getWsOptions(["--wsPort=5882", "--wsPath=/webgal-lsp"])
);
```

```ts
import { startServer } from "@webgal/language-server/browser";

startServer(); // inside a worker
```

## Repository

https://github.com/xiaoxustudio/webgal-language-tools/tree/main/packages/language-server
