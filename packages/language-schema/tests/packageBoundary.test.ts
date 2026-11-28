import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * `@webgal/language-schema` 的包边界。
 *
 * 这个包存在的意义就是「可以被任何宿主单独依赖，且不会把 core 拖进来」。
 * 一旦它开始 import `@webgal/*`，依赖方向就反了（core → schema 是唯一正确方向），
 * 一旦它 import 编辑器/Node 内置模块，浏览器/文档站就不能用它。
 * 两个都靠这里钉住。
 */

const PACKAGE_ROOT = fileURLToPath(new URL("../", import.meta.url));

const readText = (relative: string) =>
	readFileSync(join(PACKAGE_ROOT, relative), "utf8");

const stripComments = (code: string) =>
	code.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "");

const listTsFiles = (dir = "src"): string[] =>
	readdirSync(join(PACKAGE_ROOT, dir), { withFileTypes: true }).flatMap(
		(entry) => {
			const relative = join(dir, entry.name);
			if (entry.isDirectory()) {
				return listTsFiles(relative);
			}
			return entry.name.endsWith(".ts") ? [relative] : [];
		}
	);

describe("language-schema 包边界", () => {
	it("不依赖任何 workspace 包（方向只能是 core → schema）", () => {
		const pkg = JSON.parse(readText("package.json")) as {
			dependencies?: Record<string, string>;
		};
		for (const [name, version] of Object.entries(pkg.dependencies ?? {})) {
			expect(version, `${name} 用了 workspace 协议`).not.toMatch(
				/^workspace:/
			);
		}
		// 注释里可以提到 core（说明依赖方向），但代码里不许 import 它
		expect(stripComments(readText("src/index.ts"))).not.toMatch(
			/@webgal\//
		);
	});

	it("src 里没有任何裸模块 import（零依赖）", () => {
		const violations: string[] = [];
		for (const file of listTsFiles()) {
			const code = stripComments(readText(file));
			for (const match of code.matchAll(/from\s+["']([^"']+)["']/g)) {
				const specifier = match[1]!;
				if (!specifier.startsWith(".")) {
					violations.push(`${file} → ${specifier}`);
				}
			}
		}
		expect(violations).toEqual([]);
	});

	it("对外只有一个出口", () => {
		const pkg = JSON.parse(readText("package.json")) as {
			exports: Record<string, unknown>;
			dependencies?: Record<string, string>;
		};
		expect(Object.keys(pkg.exports)).toEqual(["."]);
		// 运行期不该有任何第三方依赖
		expect(pkg.dependencies ?? {}).toEqual({});
	});

	it("生成物带「请勿手改」抬头（由 scripts/index.d.ts 生成）", () => {
		expect(
			readText("src/state.generated.ts").startsWith("/** 由 `pnpm gen`")
		).toBe(true);
	});
});
