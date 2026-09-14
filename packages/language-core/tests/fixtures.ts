import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const EXAMPLE_DIR = fileURLToPath(
	new URL("../../../example/game", import.meta.url)
);

/** 读取 example/game/scene 下的场景文件 */
export function readScene(name: string): string {
	return readFileSync(join(EXAMPLE_DIR, "scene", name), "utf8");
}

/**
 * example/game/scene 下所有场景文件名。
 * 排序后再返回，保证快照在不同文件系统上的顺序稳定。
 */
export function listScenes(): string[] {
	return readdirSync(join(EXAMPLE_DIR, "scene"))
		.filter((name) => name.endsWith(".txt"))
		.sort();
}

/** 读取 example/game/config.txt */
export function readConfig(): string {
	return readFileSync(join(EXAMPLE_DIR, "config.txt"), "utf8");
}
