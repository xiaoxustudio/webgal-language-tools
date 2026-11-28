# @webgal/language-core

English | [中文](./README.md)

The core of the WebGAL script language: lexer/parser, binder, project state,
formatter and diagnostics. **No LSP, Monaco or VS Code dependency.**

The command and engine-state tables now live in
[`@webgal/language-schema`](../language-schema). Core re-exports them wholesale,
so existing `import { WebGALKeywords } from "@webgal/language-core"` keeps working.

## Entry points

| Entry                          | Contents                                                                                             | Dependencies                                                                  |
| :----------------------------- | :--------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------- |
| `@webgal/language-core`        | Full kernel: parser, binder, project, formatter, diagnostics, analysis (plus the re-exported schema) | `@webgal/language-schema`, `angular-expressions`, `js-beautify`, `vscode-uri` |
| `@webgal/language-core/syntax` | Syntax layer only (text → AST): lexer, parser, ast, resource tables                                  | **zero dependencies**                                                         |
| `@webgal/language-core/node`   | `FileAccessor` implementation for Node hosts (`createNodeFileAccessor`)                              | `node:fs/promises`                                                            |

## Commands that declare variables

`VARIABLE_DECLARING_COMMANDS` is a table in the syntax layer (zero dependencies);
each entry says where the name lives and where the value comes from:

| Command        | Where the name is                | Where the value comes from                       |
| :------------- | :------------------------------- | :----------------------------------------------- |
| `setVar`       | positional `name=init`           | the initializer in the script                    |
| `getUserInput` | the positional argument          | runtime user input                               |
| `callScene`    | the `-writeReturnTo=<name>` flag | the callee's return value (not statically known) |

The parser turns those sites into `varDef` nodes, the binder records the declaring
command and type, and diagnostics, InlayHint and the formatter all derive from the
table — adding a declaration command means editing this single table.

## File access

Core **no longer owns a mutable global file accessor**. `FileAccessor` is just an
interface; whoever needs to read from disk creates an instance and injects it
explicitly (the Node implementation comes from `.../node`).

## Generated files

`scripts/gen.commands.ts` regenerates the official parser command snapshot into
`tests/officialCommandTable.ts` (`pnpm gen:commands`). The engine state tree is
generated inside `@webgal/language-schema` (`pnpm gen`).

## Install

```bash
npm i @webgal/language-core
```

## Repository

https://github.com/xiaoxustudio/webgal-language-tools/tree/main/packages/language-core
