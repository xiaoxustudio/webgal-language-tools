import { describe, expect, it } from "vitest";
import { DiagnosticSeverity, type Range } from "@volar/language-server";
import { TextDocument } from "vscode-languageserver-textdocument";
import { WebGalProject } from "@webgal/language-core";
import type { WebGalSettings } from "@webgal/language-service";
import onDiagnostics from "../src/events/onDiagnostics";

const URI = "file:///game/scene/t.txt";

const CONFIG: WebGalSettings = {
	maxNumberOfProblems: 1000,
	isShowWarning: true,
	isShowHint: "变量名后",
	isShowImagePreview: true,
	isShowSemanticHighlighting: false
};

const run = async (text: string) => {
	const document = TextDocument.create(URI, "webgal", 0, text);
	const project = new WebGalProject();
	project.update(URI, text);
	return onDiagnostics()(document, text, URI, project, CONFIG);
};

const sliceRange = (text: string, range: Range): string => {
	const document = TextDocument.create(URI, "webgal", 0, text);
	return text.slice(
		document.offsetAt(range.start),
		document.offsetAt(range.end)
	);
};

describe("provideDiagnostics（适配层）", () => {
	it("style 诊断：warning 级、带 code、区间覆盖整条语句、不带关系信息", async () => {
		const text = "changeBg:bg.png";
		const [item] = await run(text);
		expect(item!.severity).toBe(DiagnosticSeverity.Warning);
		expect(item!.source).toBe("WebGal Script Lint");
		expect(item!.code).toBe("MISSING_ENDING_SEMICOLON");
		expect(item!.message).toBe("语句缺少结尾分号 `;`");
		expect(sliceRange(text, item!.range)).toBe("changeBg:bg.png");
		expect(item!.relatedInformation).toBeUndefined();
	});

	it("多行语句不会被 style 层误报", async () => {
		expect(await run("changeBg:bg.png\n  -next;")).toEqual([]);
	});

	it("semantic 诊断：error 级、带 code，且不产生 relatedInformation", async () => {
		const items = await run("jumpLabel:nope;");
		const semantic = items.find(
			(diagnostic) => diagnostic.code === "undefined-label"
		);
		expect(semantic).toBeDefined();
		expect(semantic!.severity).toBe(DiagnosticSeverity.Error);
		expect(semantic!.source).toBe("WebGal Script Semantic");
		expect(semantic!.relatedInformation).toBeUndefined();
		expect(sliceRange("jumpLabel:nope;", semantic!.range)).toBe("nope");
	});

	it("拼错的指令/参数以诊断的形式冒出来（带 code，可被客户端折叠）", async () => {
		expect((await run("changBg:bg.png;")).map((item) => item.code)).toEqual([
			"unknown-command"
		]);
		expect(
			(await run("changeBg:bg.png -duraton=300;")).map((item) => item.code)
		).toEqual(["unknown-argument"]);
	});
});
