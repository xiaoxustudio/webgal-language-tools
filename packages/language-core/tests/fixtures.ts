import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const EXAMPLE_DIR = fileURLToPath(
	new URL("../../../example/game", import.meta.url)
);

/**
 * 读测试语料时统一成 LF。
 *
 * 快照里的 `offset` 是字符偏移：Windows 检出（core.autocrlf）是 CRLF，
 * Linux/CI 是 LF。不归一化的话，同一份快照在两个平台互斥——改谁都会
 * 让另一个平台变红。
 */
export function readScene(name: string): string {
	return readFileSync(join(EXAMPLE_DIR, "scene", name), "utf8").replace(
		/\r\n?/g,
		"\n"
	);
}

export function listScenes(): string[] {
	return readdirSync(join(EXAMPLE_DIR, "scene"))
		.filter((name) => name.endsWith(".txt"))
		.sort();
}

export function readConfig(): string {
	return readFileSync(join(EXAMPLE_DIR, "config.txt"), "utf8");
}
