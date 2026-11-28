# @webgal/language-server

[English](./README.en.md) | 中文

WebGAL LSP 语言服务器，支持 stdio 与 WebSocket 两种运行模式，可用于 VSCode 扩展或浏览器端语言服务。

## 安装

```bash
npm i @webgal/language-server
```

## 启动（命令行）

```bash
npx webgal-lsp --stdio
```

```bash
npx webgal-lsp --ws --wsPort=5882 --wsPath=/webgal-lsp
```

## 以库的方式嵌入

**导入库出口不会启动服务器**；只有 `./cli`（也就是 `webgal-lsp` 命令）会读
`process.argv` 并开始监听。两者拆开是为了让嵌入方可以自己决定何时、以什么
连接启动，而不是被迫改 `process.argv` 再 import。

| 入口 | 用途 |
| :-- | :-- |
| `@webgal/language-server` / `.../node` | Node 端 API：`startServer`、`startWebSocketServer`、`getWsOptions` |
| `@webgal/language-server/cli` | 进程入口：按 `--ws` 选择 stdio 或 WebSocket |
| `@webgal/language-server/browser` | 浏览器（Worker）内启动 |
| `@webgal/language-server/browser-worker` | 可直接作为 Worker 入口的脚本 |
| `@webgal/language-server/utils` | 嵌入式扩展用的派生工具：快照/虚拟码 → AST、索引、文档链接、折叠区间 |

```ts
import {
	startWebSocketServer,
	getWsOptions
} from "@webgal/language-server/node";

startWebSocketServer(
	getWsOptions(["--wsPort=5882", "--wsPath=/webgal-lsp"])
);
```

```ts
import { startServer } from "@webgal/language-server/browser";

startServer(); // 在 Worker 里
```

## 仓库

https://github.com/xiaoxustudio/webgal-language-tools/tree/main/packages/language-server
