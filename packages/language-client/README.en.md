# @webgal/language-client

English | [中文](./README.md)

WebGAL language **client** integration package: Monaco initialization, syntax and
theme resources, virtual file system (VFS), and client request handlers.

Split out of `@webgal/language-service`. The language logic itself is not here —
it lives in `@webgal/language-service`, which does not depend on Monaco or vscode.

The two packages are fully decoupled: `@webgal/language-service` no longer
re-exports this one. Import Monaco, VFS, client request handlers, syntaxes and
themes from this package directly.

## Install

```bash
npm i @webgal/language-client
```

## Repository

https://github.com/xiaoxustudio/webgal-language-tools/tree/main/packages/language-client
