# @webgal/language-client

English | [中文](./README.md)

WebGAL language **client** integration package: Monaco initialization, syntax and
theme resources, virtual file system (VFS), and client request handlers.

Split out of `@webgal/language-service`. The language logic itself is not here —
it lives in `@webgal/language-service`, which does not depend on Monaco or vscode.

The two packages are fully decoupled: `@webgal/language-service` no longer
re-exports this one. Import Monaco, VFS, client request handlers, syntaxes and
themes from this package directly.

## Entry points

| Entry | Contents |
| :-- | :-- |
| `@webgal/language-client` | VFS abstraction + client request handlers (`createWebgalClientHandlers`) |
| `@webgal/language-client/monaco` | Monaco bootstrap, language clients (WebSocket / Worker), workspace helper |
| `@webgal/language-client/node` | `node:fs`-backed VFS (`createNodeFileSystem`) |
| `@webgal/language-client/syntaxes` | TextMate grammars and language-configuration (**single source**) |
| `@webgal/language-client/themes` | Dark / light themes |

> `createNodeFileAccessor` (the Node implementation of core's `FileAccessor`) is
> **not** here — it follows the contract and lives in
> `@webgal/language-core/node`.

## Install

```bash
npm i @webgal/language-client
```

## Repository

https://github.com/xiaoxustudio/webgal-language-tools/tree/main/packages/language-client
