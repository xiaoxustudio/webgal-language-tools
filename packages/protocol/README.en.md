# @webgal/protocol

English | [中文](./README.md)

The **custom LSP protocol contract** for the WebGAL language toolchain:
server → client request method names and request/response types, plus
client → server notification names.

This package has **zero dependencies** (no `@volar/*`, no `node:*`, no other
workspace package), so the language server, VS Code extension, Monaco hosts and
the playground can all depend on it safely. It exists for one reason: **a single
source of truth for the contract**.

## Contents

```ts
import { ClientMethod, ServerNotification } from "@webgal/protocol";

// server → client custom requests (values are the on-the-wire method names)
ClientMethod.readFile; // "client/vfs/readFile"
ClientMethod.getAllTextWithScene; // "client/getAllTextWithScene"

// client → server notifications
ServerNotification.updateConfiguration; // "webgal/updateConfiguration"
```

`WebGalClientProtocol` declares each request's signature using
`ClientMethod.*` as computed property names. The client implements that
interface; the server derives argument and return types from it. Adding a
request means changing this package only — TypeScript drives the other side.

## Naming

- Custom **requests** (server → client) keep the historical `client/` prefix
  (e.g. `client/FJoin` / `client/FStat`). Changing the values would break
  already-published clients, so only the method names are centralized here.
- Custom **notifications** (client → server) use the `webgal/` prefix.
- Standard LSP method names are defined by the specification, see
  `StandardClientRequest`.

## Install

```bash
npm i @webgal/protocol
```

## Repository

https://github.com/xiaoxustudio/webgal-language-tools/tree/main/packages/protocol
