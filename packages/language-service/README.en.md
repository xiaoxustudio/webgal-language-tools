# @webgal/language-service

English | [中文](./README.md)

WebGAL language service package: pure language logic — `(doc, project, host, cfg)`
in, completion / hover / definition / references / diagnostics out.

It does not depend on LSP, does no I/O, and has no Monaco / vscode dependency.
Monaco initialization, VFS and client request handlers live in
**`@webgal/language-client`**; this package no longer re-exports any client code.

## InlayHint

Variable type hints are driven by the **command**, not by "whatever happens to be
in the variable table":

- the single source for "which commands declare a variable, and where the name
  lives" is `VARIABLE_DECLARING_COMMANDS` in the syntax layer
  (`@webgal/language-core`):
    - `setVar` — positional `name=init`
    - `getUserInput` — the positional argument is the name
    - `callScene -writeReturnTo=<name>` — flag form, value comes from the callee
- adding a declaration command means editing that one table — hints, diagnostics
  and formatting follow automatically.

Labels follow the client locale (`InitializeParams.locale`): `: 数字` /
`: 字符串` / `: 布尔值` / `: 未知` for Chinese, otherwise `: number` / `: string` /
`: boolean` / `: unknown` (`未知` means it cannot be inferred statically, e.g. a
`callScene` return value). Localization lives in `src/i18n.ts`
(`normalizeLocale` / `variableTypeLabel`).

## Install

```bash
npm i @webgal/language-service
```

## Repository

https://github.com/xiaoxustudio/webgal-language-tools/tree/main/packages/language-service
