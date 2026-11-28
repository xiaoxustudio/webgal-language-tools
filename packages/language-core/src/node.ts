import { readFile, writeFile } from "node:fs/promises";
import type { FileAccessor } from "./types";

/**
 * `@webgal/language-core/node`：Node 宿主的 `FileAccessor` 实现。
 *
 * 这里只放「把 core 的 `FileAccessor` 契约落到 node:fs」这一件事。
 * 单独做成子路径出口，是因为 `fs` 只能在 Node 里用：浏览器/Worker 宿主
 * import 主入口 (`@webgal/language-core`) 时不能被它牵连。
 *
 * 注意这是**显式注入**的适配器，core 内部没有全局单例：
 * 需要读盘的调用方（如 VSCode 调试器）自己创建实例并传下去。
 */
export const createNodeFileAccessor = (): FileAccessor => ({
	isWindows: process.platform === "win32",
	async readFile(targetPath: string): Promise<Uint8Array> {
		return readFile(targetPath);
	},
	async writeFile(targetPath: string, contents: Uint8Array): Promise<void> {
		await writeFile(targetPath, contents);
	}
});
