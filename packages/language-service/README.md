# @webgal/language-service

[English](./README.en.md) | 中文

WebGAL 语言服务包：纯语言逻辑，输入 `(doc, project, host, cfg)`，输出补全、hover、
定义、引用、诊断等结果。

不依赖 LSP、不做 I/O、不依赖 Monaco / vscode。Monaco 初始化、VFS、客户端请求
处理器等集成能力在 **`@webgal/language-client`**；本包**不再** re-export 客户端代码。

## InlayHint

变量类型提示由**指令**驱动，而不是「变量表里碰巧有什么」：

- 哪些指令会声明变量、变量名写在哪，唯一来源是语法层的
  `VARIABLE_DECLARING_COMMANDS`（`@webgal/language-core`）：
    - `setVar` —— 位置参数 `name=init`
    - `getUserInput` —— 位置参数就是变量名
    - `callScene -writeReturnTo=<变量名>` —— flag 形式，值是场景返回值
- 新增一条声明指令只改那张表，提示、诊断、格式化会自动跟随。

标签跟随客户端语言（LSP `InitializeParams.locale`）：中文环境是 `: 数字`
`: 字符串` `: 布尔值` `: 未知`，其余回退 `: number` `: string` `: boolean`
`: unknown`（`未知` 表示静态推不出来，例如 `callScene` 的返回值）。
本地化入口见 `src/i18n.ts`（`normalizeLocale` / `variableTypeLabel`）。

## 安装

```bash
npm i @webgal/language-service
```

## 仓库

https://github.com/xiaoxustudio/webgal-language-tools/tree/main/packages/language-service
