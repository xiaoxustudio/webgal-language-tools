import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const EXAMPLE_DIR = fileURLToPath(
	new URL("../../../example/game", import.meta.url)
);

export function readScene(name: string): string {
	return readFileSync(join(EXAMPLE_DIR, "scene", name), "utf8");
}

export function listScenes(): string[] {
	return readdirSync(join(EXAMPLE_DIR, "scene"))
		.filter((name) => name.endsWith(".txt"))
		.sort();
}

export function readConfig(): string {
	return readFileSync(join(EXAMPLE_DIR, "config.txt"), "utf8");
}
