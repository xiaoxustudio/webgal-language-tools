# @webgal/language-service

English | [中文](./README.md) 

WebGAL language service package: pure language logic — `(doc, project, host, cfg)`
in, completion / hover / definition / references / diagnostics out.

It does not depend on LSP, does no I/O, and has no Monaco / vscode dependency.
Monaco initialization, VFS and client request handlers live in
**`@webgal/language-client`**; this package no longer re-exports any client code.

## Install

```bash
npm i @webgal/language-service
```

## Repository

https://github.com/xiaoxustudio/webgal-language-tools/tree/main/packages/language-service
