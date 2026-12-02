import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { posix } from "node:path";
import { fileURLToPath } from "node:url";
import * as syntax from "../src/syntax";

const PACKAGE_ROOT = fileURLToPath(new URL("../", import.meta.url)).replace(
	/\\/g,
	"/"
);

const SYNTAX_FILES = [
	"src/ast/types.ts",
	"src/ast/position.ts",
	"src/ast/locate.ts",
	"src/lexer.ts",
	"src/parser.ts",
	"src/schema/resources.ts",
	"src/variableCommands.ts",
	"src/syntax.ts"
];

const SYNTAX_FILE_SET = new Set(SYNTAX_FILES);

const readText = (relative: string): string =>
	readFileSync(posix.join(PACKAGE_ROOT, relative), "utf8");

const stripComments = (code: string): string =>
	code.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "");

const importSpecifiers = (code: string): string[] => {
	const cleaned = stripComments(code);
	const specifiers: string[] = [];
	for (const pattern of [
		/\bfrom\s+["']([^"']+)["']/g,
		/\bimport\s+["']([^"']+)["']/g,
		/\bimport\s*\(\s*["']([^"']+)["']\s*\)/g
	]) {
		let match: RegExpExecArray | null;
		while ((match = pattern.exec(cleaned)) !== null) {
			specifiers.push(match[1]!);
		}
	}
	return specifiers;
};

const resolveRelative = (fromFile: string, specifier: string): string =>
	posix.normalize(posix.join(posix.dirname(fromFile), specifier));

const isInsideSyntaxLayer = (resolved: string): boolean =>
	SYNTAX_FILE_SET.has(`${resolved}.ts`) ||
	(resolved.endsWith("/ast") &&
		SYNTAX_FILES.some((f) => f.startsWith(`${resolved}/`)));

const listSourceFiles = (dir = "src"): string[] =>
	readdirSync(posix.join(PACKAGE_ROOT, dir), {
		withFileTypes: true
	}).flatMap((entry) => {
		const relative = posix.join(dir, entry.name);
		if (entry.isDirectory()) {
			return listSourceFiles(relative);
		}
		return entry.name.endsWith(".ts") ? [relative] : [];
	});

describe("语法层包边界（src/syntax.ts 出口）", () => {
	it("层内只 import 自己人，没有任何第三方或上层模块", () => {
		const violations: string[] = [];
		for (const file of SYNTAX_FILES) {
			for (const specifier of importSpecifiers(readText(file))) {
				if (!specifier.startsWith(".")) {
					violations.push(`${file} → ${specifier}（裸模块）`);
					continue;
				}
				if (!isInsideSyntaxLayer(resolveRelative(file, specifier))) {
					violations.push(`${file} → ${specifier}（越界）`);
				}
			}
		}
		expect(violations).toEqual([]);
	});

	it("白名单里的文件都存在（重构改名后这里先失败）", () => {
		const missing = SYNTAX_FILES.filter((file) => {
			try {
				readText(file);
				return false;
			} catch {
				return true;
			}
		});
		expect(missing).toEqual([]);
	});

	it("syntax 出口能脱离完整核心单独使用：解析、定位、资源表都在", () => {
		expect(typeof syntax.parseWebgalScript).toBe("function");
		expect(typeof syntax.tokenizeWebgal).toBe("function");
		expect(typeof syntax.isContinuationLine).toBe("function");
		expect(typeof syntax.buildLineStarts).toBe("function");
		expect(typeof syntax.locateStatementAtOffset).toBe("function");

		const script = syntax.parseWebgalScript("changeBg:a.png;");
		expect(script.statements).toHaveLength(1);
		expect(syntax.RESOURCE_FILE_EXTENSIONS).toContain("png");
	});

	it("syntax 出口不带出上层符号（fs / project / formatter / diagnostics）", () => {
		for (const name of [
			"fsAccessor",
			"WebGalProject",
			"formatText",
			"validateText",
			"WebGALKeywords"
		]) {
			expect(name in syntax, `${name} 不该出现在语法层出口`).toBe(false);
		}
	});

	it("语法层体量有预算（防止把上层逻辑塞进白名单）", () => {
		const sizeOf = (file: string) =>
			Buffer.byteLength(readText(file), "utf8");
		const syntaxSize = SYNTAX_FILES.reduce(
			(total, file) => total + sizeOf(file),
			0
		);
		expect(syntaxSize).toBeLessThan(48_000);
	});
});

describe("打包配置与导出表", () => {
	it("tsdown 产出 index / syntax / node 三个入口", () => {
		const config = stripComments(readText("tsdown.config.ts"));
		expect(config).toContain("src/index.ts");
		expect(config).toContain("src/syntax.ts");
		expect(config).toContain("src/node.ts");
	});

	it("package.json 的 ./syntax 子路径指向 syntax 产物", () => {
		const pkg = JSON.parse(readText("package.json")) as {
			exports: Record<string, Record<string, unknown>>;
		};
		expect(Object.keys(pkg.exports).sort()).toEqual([
			".",
			"./node",
			"./syntax"
		]);
		expect(pkg.exports["./syntax"]).toMatchObject({
			browser: {
				types: "./build/syntax.d.mts",
				default: "./build/syntax.mjs"
			},
			import: {
				types: "./build/syntax.d.mts",
				default: "./build/syntax.mjs"
			},
			require: {
				types: "./build/syntax.d.cts",
				default: "./build/syntax.cjs"
			}
		});
	});

	it("ESM 条件用 .d.mts、CJS 条件用 .d.cts（不混用）", () => {
		const pkg = JSON.parse(readText("package.json")) as {
			exports: Record<
				string,
				Record<string, { types: string; default: string }>
			>;
		};
		const root = pkg.exports["."]!;
		expect(root.import!.types).toBe("./build/index.d.mts");
		expect(root.import!.default).toBe("./build/index.mjs");
		expect(root.require!.types).toBe("./build/index.d.cts");
		expect(root.require!.default).toBe("./build/index.cjs");
		expect(root.browser!.default).toBe("./build/index.mjs");
	});

	it("./node 子路径只指向 node 产物，且不进浏览器条件", () => {
		const pkg = JSON.parse(readText("package.json")) as {
			exports: Record<string, Record<string, unknown>>;
		};
		const node = pkg.exports["./node"] as Record<
			string,
			{ types: string; default: string }
		>;
		expect(Object.keys(node).sort()).toEqual(["import", "require"]);
		expect(node.import!.default).toBe("./build/node.mjs");
		expect(node.require!.default).toBe("./build/node.cjs");
	});
});
