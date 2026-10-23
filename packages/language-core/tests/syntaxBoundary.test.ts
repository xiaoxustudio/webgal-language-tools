import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { posix } from "node:path";
import { fileURLToPath } from "node:url";
import * as syntax from "../src/syntax";

/**
 * 语法层边界。
 *
 * `src/syntax.ts` 是对外的第二个出口（`@webgal/language-core/syntax`）。
 * 它之所以值得单独存在，是因为这一层**零外部依赖**：只有文本 → AST。
 * 一旦有人往这里塞了 project / binder / schema 命令表 / formatter / diagnostics，
 * 或者引入了第三方包，这个出口就失去了意义 —— 所以用测试钉住。
 *
 * 这份白名单也正好是「将来真要拆成独立包」时的搬运清单。
 */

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
	// 允许指向 ast/ 目录本身（`export * from "./ast"` 的写法）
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

	it("语法层体量占比受限（层内文件不超过整包的 30%）", () => {
		const sizeOf = (file: string) =>
			Buffer.byteLength(readText(file), "utf8");
		const syntaxSize = SYNTAX_FILES.reduce(
			(total, file) => total + sizeOf(file),
			0
		);
		const allSize = listSourceFiles().reduce(
			(total, file) => total + sizeOf(file),
			0
		);
		expect(syntaxSize / allSize).toBeLessThan(0.3);
	});
});

describe("打包配置与导出表", () => {
	it("tsdown 同时产出 index 与 syntax 两个入口", () => {
		const config = stripComments(readText("tsdown.config.ts"));
		expect(config).toContain("src/index.ts");
		expect(config).toContain("src/syntax.ts");
	});

	it("package.json 的 ./syntax 子路径指向 syntax 产物", () => {
		const pkg = JSON.parse(readText("package.json")) as {
			exports: Record<string, Record<string, string>>;
		};
		expect(Object.keys(pkg.exports).sort()).toEqual([".", "./syntax"]);
		expect(pkg.exports["./syntax"]).toMatchObject({
			browser: "./build/syntax.mjs",
			import: "./build/syntax.mjs",
			require: "./build/syntax.cjs"
		});
	});
});
