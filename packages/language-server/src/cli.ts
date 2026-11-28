import {
	createConnection,
	createServer,
	createSimpleProject
} from "@volar/language-server/node";
import { getWsOptions, startServer, startWebSocketServer } from "./server/wrap";

/**
 * `@webgal/language-server/cli` —— **进程入口**。
 *
 * 只有这里读 `process.argv` 并「一 import 就启动服务器」。需要编程式嵌入的
 * 调用方用库出口：`@webgal/language-server/node`（`startServer` /
 * `startWebSocketServer`）与 `.../browser`（Worker 内 `startServer`）。
 *
 * 不要把启动逻辑搬回 `node.ts`：那样任何
 * `import "@webgal/language-server"` 都会顺带起一个服务器。
 */
export function runCli(argv: readonly string[]): void {
	const args = [...argv];
	const useWs = args.some((arg) => arg === "--ws" || arg.startsWith("--ws="));

	if (useWs) {
		void startWebSocketServer(getWsOptions(args));
		return;
	}
	startServer(createConnection(), false, createServer, createSimpleProject);
}

runCli(process.argv.slice(2));
