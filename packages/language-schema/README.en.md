# @webgal/language-schema

English | [中文](./README.md)

WebGAL **command and engine state tables**: command/argument completion items, the
`$variable` state tree, and mirror types for the LSP enums.

Data and table lookups only — no parser, project, formatter or diagnostics — and
it **depends on no workspace package** (the direction is `language-core` → this).

## Contents

| Module       | Contents                                                                         |
| :----------- | :------------------------------------------------------------------------------- |
| `provider`   | `WebGALKeywords`, `WebGALConfigCompletionMap`, argument tables, `isKnownCommand` |
| `state`      | Engine state tree `stateTree`, path lookup `getState`, `stripStateMeta`          |
| `tableTypes` | `CompletionItemKind` and friends (single copy)                                   |
| `types`      | `StateMap` / `StateTree` / `StateTreeMember`                                     |

`state.generated.ts` is generated from `scripts/index.d.ts` (engine type defs):

```bash
pnpm gen        # regenerate (the script formats with the repo prettier config first, and only writes on change)
pnpm gen:check  # CI: fail when the generated file drifted
```

## Where the data comes from

The command table is hand-written; the **state tree is generated**, in two layers:

```
WebGAL engine sources (local checkout, default ../../WebGAL)
        │ pnpm gen:state        scripts/gen.state-dts.ts (declaration slicing)
        ▼
scripts/index.d.ts                  ← generated, do not edit
        │ pnpm gen              scripts/gen.ts
        ▼
src/state.generated.ts              ← generated, do not edit
```

- Engine lookup: `../../WebGAL` next to this repo by default, override with
  `WEBGAL_ENGINE_DIR`. Without the engine only `gen:state` is unavailable; builds and
  tests rely on the committed `index.d.ts`.
- `pnpm gen:state --check` compares without writing; when the engine is present,
  `tests/engineStateSync.test.ts` compares automatically and fails once engine types change.
- `gen` / `gen:check` are unchanged: they only convert `index.d.ts` into the state tree.

## Install

```bash
npm i @webgal/language-schema
```

## Repository

https://github.com/xiaoxustudio/webgal-language-tools/tree/main/packages/language-schema
