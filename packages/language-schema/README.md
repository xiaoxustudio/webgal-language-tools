# @webgal/language-schema

[English](./README.en.md) | 中文

WebGAL 的**命令表与引擎状态表**：命令/参数补全项、`$variable` 状态树、以及
复刻 LSP 枚举的镜像类型。

只包含数据与查表逻辑，不含 parser / project / formatter / diagnostics，
**不依赖任何 workspace 包**（依赖方向是 `language-core` → 本包）。

## 内容

| 模块         | 内容                                                                           |
| :----------- | :----------------------------------------------------------------------------- |
| `provider`   | `WebGALKeywords`、`WebGALConfigCompletionMap`、参数补全表、`isKnownCommand`    |
| `state`      | 引擎状态树 `stateTree`、按路径取节点的 `getState`、剥元数据的 `stripStateMeta` |
| `tableTypes` | `CompletionItemKind` 等 LSP 镜像枚举（唯一一份）                               |
| `types`      | `StateMap` / `StateTree` / `StateTreeMember`                                   |

`state.generated.ts` 由 `scripts/index.d.ts`（引擎类型定义）生成：

```bash
pnpm gen        # 重新生成（脚本内部用仓库的 prettier 配置格式化后再比对，无变化不写盘）
pnpm gen:check  # CI：确认生成物没有漂移
```

## 数据来源

命令表是手写的，**状态树是生成物**，分两层：

```
WebGAL 引擎源码（本地检出，默认 ../../WebGAL）
        │ pnpm gen:state        scripts/gen.state-dts.ts（声明切片）
        ▼
scripts/index.d.ts                  ← 生成物，勿手改
        │ pnpm gen              scripts/gen.ts
        ▼
src/state.generated.ts              ← 生成物，勿手改
```

- 引擎定位：默认仓库同级的 `../../WebGAL`，可用环境变量 `WEBGAL_ENGINE_DIR` 覆盖；
  找不到引擎时只有 `gen:state` 不可用，构建与测试仍只依赖提交的 `index.d.ts`。
- `pnpm gen:state --check` 只比对不写盘；本地有引擎时
  `tests/engineStateSync.test.ts` 会自动对比，引擎类型一改就会提示重新生成。
- `gen` / `gen:check` 与之前一致，只把 `index.d.ts` 转成状态树数据。

## 安装

```bash
npm i @webgal/language-schema
```

## 仓库

https://github.com/xiaoxustudio/webgal-language-tools/tree/main/packages/language-schema
