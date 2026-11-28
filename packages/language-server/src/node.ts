/**
 * `@webgal/language-server/node` —— Node 端可编程 API。
 *
 * 这里**不做任何启动动作**：没有 `process.argv` 解析、没有 `listen()`。
 * 进程入口是 `@webgal/language-server/cli`（`webgal-lsp` 命令行走那条路）。
 */
export {
	getWsOptions,
	startServer,
	startWebSocketServer
} from "./server/wrap";
export type { StartServerOptions, LspFeatureOptions } from "./types";
