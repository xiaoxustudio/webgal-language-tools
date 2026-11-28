import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { existsSync } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createNodeFileAccessor } from "../src/node";

/**
 * `@webgal/language-core/node` 的 `FileAccessor` 适配器。
 *
 * 这些用例原本在 `@webgal/language-client` 的 node.test.ts 里：那时
 * `createNodeFileAccessor` 住在 client 包，而它实现的却是 core 的契约，
 * 属于层级错位。现在实现跟着契约走，测试也跟着实现走。
 */

let root: string;

beforeAll(async () => {
	root = await mkdtemp(join(tmpdir(), "webgal-core-node-"));
	await writeFile(join(root, "seed.txt"), "seed");
});

afterAll(async () => {
	if (root) {
		await rm(root, { recursive: true, force: true });
	}
});

describe("createNodeFileAccessor", () => {
	it("读写真实文件，并暴露平台标记", async () => {
		const accessor = createNodeFileAccessor();
		expect(accessor.isWindows).toBe(process.platform === "win32");

		const target = join(root, "file.txt");
		await accessor.writeFile(target, new TextEncoder().encode("hello"));
		expect(existsSync(target)).toBe(true);

		const bytes = await accessor.readFile(target);
		expect(new TextDecoder().decode(bytes)).toBe("hello");
	});

	it("读取不存在的文件时抛错（由调用方决定回退）", async () => {
		const accessor = createNodeFileAccessor();
		await expect(
			accessor.readFile(join(root, "missing.txt"))
		).rejects.toThrow();
	});
});
