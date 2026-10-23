import { describe, expect, it } from "vitest";
import { WebGalProject } from "@webgal/language-core";
import type { WebGalSettings } from "../src/host";
import { computeDiagnostics } from "../src/features/diagnostics";

const URI = "file:///game/scene/t.txt";

const settings = (overrides: Partial<WebGalSettings> = {}): WebGalSettings => ({
	maxNumberOfProblems: 1000,
	isShowWarning: true,
	isShowHint: "变量名后",
	isShowImagePreview: true,
	isShowSemanticHighlighting: false,
	...overrides
});

const semanticOnly = (overrides: Partial<WebGalSettings> = {}) =>
	settings({ isShowWarning: false, ...overrides });

const prepare = (text: string, options: { catalog?: boolean } = {}) => {
	const project = new WebGalProject();
	project.update(URI, text);
	if (options.catalog) {
		project.setSceneCatalog([{ name: "t.txt", text }]);
	}
	return project;
};

const diagnose = (
	text: string,
	options: { catalog?: boolean; settings?: WebGalSettings } = {}
) =>
	computeDiagnostics({
		text,
		uri: URI,
		project: prepare(text, options),
		config: options.settings ?? settings()
	});

const codes = (items: { code?: string; severity: string }[]) =>
	items.map((item) => `${item.code ?? "style"}:${item.severity}`);

describe("computeDiagnostics：style 层", () => {
	it("消息是给人看的说明，code 才是规则 id", () => {
		const text = "changeBg:bg.png";
		const items = diagnose(text);
		expect(items).toHaveLength(1);
		expect(items[0]).toMatchObject({
			severity: "warning",
			source: "WebGal Script Lint",
			code: "MISSING_ENDING_SEMICOLON",
			message: "语句缺少结尾分号 `;`"
		});
		expect(text.slice(items[0]!.span.start, items[0]!.span.end)).toBe(
			"changeBg:bg.png"
		);
	});

	it("官方写法 `cmd:value;` 不产生 style 诊断", () => {
		expect(diagnose("changeBg:bg.png -next;\nsetVar:a=1;")).toEqual([]);
	});

	it("isShowWarning=false 时完全不产出 style 诊断", () => {
		expect(
			diagnose("changeBg:bg.png", { settings: semanticOnly() })
		).toEqual([]);
	});

	it("style 层排在 semantic 层之前", () => {
		const text = ["changeBg:bg.png", "jumpLabel:nope;"].join("\n");
		const items = diagnose(text);
		expect(items[0]!.source).toBe("WebGal Script Lint");
		expect(items.at(-1)!.code).toBe("undefined-label");
	});
});

describe("computeDiagnostics：semantic 层", () => {
	it("文件本地错误常显（error 不受两个开关影响）", () => {
		const items = diagnose("jumpLabel:nope;", {
			settings: settings({ isShowWarning: false, isShowHint: "关闭" })
		});
		expect(codes(items)).toEqual(["undefined-label:error"]);
		expect(items[0]!.source).toBe("WebGal Script Semantic");
	});

	it("warning 随 isShowWarning 开关", () => {
		const text = "label:dup;\nsay:x;\nlabel:dup;";
		expect(
			diagnose(text).some((item) => item.code === "duplicate-label")
		).toBe(true);
		expect(diagnose(text, { settings: semanticOnly() })).toEqual([]);
	});

	it("hint 随 isShowHint 开关（关闭即隐藏）", () => {
		const text = "setVar:tmp=1;";
		expect(
			codes(diagnose(text, { catalog: true, settings: semanticOnly() }))
		).toEqual(["unused-variable:hint"]);
		expect(
			diagnose(text, {
				catalog: true,
				settings: semanticOnly({ isShowHint: "关闭" })
			})
		).toEqual([]);
	});

	it("项目级诊断一起并入（场景文件不存在），目录未就绪时保守闭嘴", () => {
		const text = "changeScene:missing.txt;";
		expect(
			diagnose(text, { catalog: true }).some(
				(item) => item.code === "unknown-scene-file"
			)
		).toBe(true);
		expect(
			diagnose(text).some((item) => item.code === "unknown-scene-file")
		).toBe(false);
		expect(
			diagnose(text, { catalog: true, settings: semanticOnly() })
		).toEqual([]);
	});

	it("semantic 层按 maxNumberOfProblems 截断", () => {
		const text = ["jumpLabel:a;", "jumpLabel:b;", "jumpLabel:c;"].join(
			"\n"
		);
		const items = diagnose(text, {
			settings: semanticOnly({ maxNumberOfProblems: 2 })
		});
		expect(codes(items)).toEqual([
			"undefined-label:error",
			"undefined-label:error"
		]);
	});
});
