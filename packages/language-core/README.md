# @webgal/language-core

[English](./README.en.md) | 中文

WebGAL 脚本语言核心：词法/语法分析、Binder、Project 状态、格式化与诊断规则。
**不依赖 LSP、Monaco、VS Code**。

命令表与引擎状态表已独立成 [`@webgal/language-schema`](../language-schema)；
core 仍然把它们整体再导出，所以原来的 `import { WebGALKeywords } from "@webgal/language-core"`
不受影响。

## 出口

| 入口                           | 内容                                                                                     | 依赖                                                                          |
| :----------------------------- | :--------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------- |
| `@webgal/language-core`        | 完整内核：parser、binder、project、formatter、diagnostics、analysis（含再导出的 schema） | `@webgal/language-schema`、`angular-expressions`、`js-beautify`、`vscode-uri` |
| `@webgal/language-core/syntax` | 只到 AST 的语法层：lexer、parser、ast、资源表                                            | **零依赖**（可在任意环境单独使用）                                            |
| `@webgal/language-core/node`   | Node 宿主的 `FileAccessor` 实现（`createNodeFileAccessor`）                              | `node:fs/promises`                                                            |

## 会声明变量的指令

`VARIABLE_DECLARING_COMMANDS` 是语法层（零依赖）里的一张表，每条同时描述两件事：

| 指令           | 变量名在哪                   | 值从哪来                       |
| :------------- | :--------------------------- | :----------------------------- |
| `setVar`       | 位置参数 `name=init`         | 脚本里的初始值                 |
| `getUserInput` | 位置参数                     | 运行时用户输入                 |
| `callScene`    | flag `-writeReturnTo=<name>` | 被调场景的返回值（静态不可知） |

解析器据此产出 `varDef`，binder 记录来源指令与类型，诊断、InlayHint 与
formatter 都从它派生 —— 新增一条声明指令只改这一张表。

## 文件访问

core **不再持有全局可变的文件访问器**。`FileAccessor` 只是一个接口；
需要读盘的调用方自己创建实例并显式注入（Node 实现来自 `.../node`）。
这样就不会出现「谁在什么时候覆盖了全局状态」这种跨包隐式耦合。

## 生成物

`scripts/gen.commands.ts` 会把**已安装** `webgal-parser` 的命令表快照写入
`tests/officialCommandTable.ts`（`pnpm gen:commands`）。引擎状态树本身的生成
在 `@webgal/language-schema`（`pnpm gen`）。

## 安装

```bash
npm i @webgal/language-core
```

## 仓库

https://github.com/xiaoxustudio/webgal-language-tools/tree/main/packages/language-core
