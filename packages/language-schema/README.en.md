# @webgal/language-schema

English | [中文](./README.md)

WebGAL **command and engine state tables**: command/argument completion items, the
`$variable` state tree, and mirror types for the LSP enums.

Data and table lookups only — no parser, project, formatter or diagnostics — and
it **depends on no workspace package** (the direction is `language-core` → this).

## Contents

| Module | Contents |
| :-- | :-- |
| `provider` | `WebGALKeywords`, `WebGALConfigCompletionMap`, argument tables, `isKnownCommand` |
| `state` | Engine state tree `stateTree`, path lookup `getState`, `stripStateMeta` |
| `tableTypes` | `CompletionItemKind` and friends (single copy) |
| `types` | `StateMap` / `StateTree` / `StateTreeMember` |

`state.generated.ts` is generated from `scripts/index.d.ts` (engine type defs):

```bash
pnpm gen        # regenerate (the script formats with the repo prettier config first, and only writes on change)
pnpm gen:check  # CI: fail when the generated file drifted
```

## Install

```bash
npm i @webgal/language-schema
```

## Repository

https://github.com/xiaoxustudio/webgal-language-tools/tree/main/packages/language-schema
