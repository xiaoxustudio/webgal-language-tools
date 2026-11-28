import {
	createConnection,
	createServer,
	createSimpleProject
} from "@volar/language-server/node";
import { getWsOptions, startServer, startWebSocketServer } from "./server/wrap";

/**
 * `@webgal/language-server/cli` —— **进程入口**。
 *
 * 这是唯一允许读 `process.argv` 并「一 import 就启动服务器」的模块。
 * 需要以编程方式嵌入的调用方请改用库出口：
 * - `@webgal/language-server/node`：`startServer` / `startWebSocketServer`
 * - `@webgal/language-server/browser`：Worker 内的 `startServer`
 *
 * 拆分原因：历史上库和入口都在 `node.ts` 里，导致任何
 * `import "@webgal/language-server"` 都会顺带启动一个服务器，
 * playground 只能先往 `process.argv` 里塞 `--ws` 再 import 来「调用」它。
 */
export function runCli(argv: readonly string[]): void {
	const args = [...argv];
	const useWs = args.some(
		(arg) => arg === "--ws" || arg.startsWith("--ws=")
	);

	if (useWs) {
		void startWebSocketServer(getWsOptions(args));
		return;
	}
	startServer(createConnection(), false, createServer, createSimpleProject);
}

runCli(process.argv.slice(2));
