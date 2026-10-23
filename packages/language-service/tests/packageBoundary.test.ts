import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const PACKAGE_ROOT = fileURLToPath(new URL("../", import.meta.url));

const readText = (relative: string) =>
	readFileSync(join(PACKAGE_ROOT, relative), "utf8");

const stripComments = (code: string) =>
	code.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "");

const listSourceFiles = (dir = "src"): string[] => {
	const absolute = join(PACKAGE_ROOT, dir);
	return readdirSync(absolute, { withFileTypes: true }).flatMap((entry) => {
		const relative = join(dir, entry.name);
		if (entry.isDirectory()) {
			return listSourceFiles(relative);
		}
		return entry.name.endsWith(".ts") ? [relative] : [];
	});
};

describe("language-service 包边界", () => {
	it("不再 re-export @webgal/language-client", () => {
		const index = stripComments(readText("src/index.ts"));
		expect(index).not.toMatch(/@webgal\/language-client/);
	});

	it("src 下没有任何客户端 / LSP / Node / 编辑器 import", () => {
		for (const file of listSourceFiles()) {
			const code = stripComments(readText(file));
			expect(code, `${file} 不应 import language-client`).not.toMatch(
				/@webgal\/language-client/
			);
			expect(code, `${file} 不应 import LSP / 编辑器 / Node`).not.toMatch(
				/from\s+["'](?:@volar\/|@codingame\/|vscode|monaco-editor|node:)/
			);
			expect(code, `${file} 不应使用 Node 全局`).not.toMatch(
				/\b(?:process\.|Buffer\b|__dirname\b|require\()/
			);
		}
	});

	it("package.json 的依赖与导出口径", () => {
		const pkg = JSON.parse(readText("package.json"));
		expect(pkg.dependencies["@webgal/language-core"]).toBe("workspace:*");
		expect(pkg.dependencies).not.toHaveProperty("@webgal/language-client");

		for (const banned of [
			"monaco-editor",
			"vscode",
			"@volar/language-server",
			"@volar/language-service",
			"@codingame/monaco-vscode-api"
		]) {
			expect(pkg.dependencies).not.toHaveProperty(banned);
		}

		expect(Object.keys(pkg.exports)).toEqual(["."]);
	});

	it("tsconfig 只引用 language-core", () => {
		const tsconfig = JSON.parse(readText("tsconfig.json"));
		const references: string[] = (tsconfig.references ?? []).map(
			(reference: { path: string }) => reference.path
		);
		expect(references).toEqual(["../language-core/tsconfig.json"]);
	});
});
