import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const EXAMPLE_SCENE_DIR = fileURLToPath(
	new URL("../../../example/game/scene", import.meta.url)
);

export function readScene(name: string): string {
	return readFileSync(join(EXAMPLE_SCENE_DIR, name), "utf8");
}

export function listScenes(): string[] {
	return readdirSync(EXAMPLE_SCENE_DIR)
		.filter((name) => name.endsWith(".txt"))
		.sort();
}
