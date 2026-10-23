import { describe, expect, it } from "vitest";
import { DiagnosticSeverity, type Range } from "@volar/language-server";
import { TextDocument } from "vscode-languageserver-textdocument";
import { WebGalProject } from "@webgal/language-core";
import type { WebGalSettings } from "@webgal/language-service";
import onDiagnostics from "../src/events/onDiagnostics";
import type { ClientCapabilities } from "@/types";

const URI = "file:///game/scene/t.txt";

const CAPABILITIES: ClientCapabilities = {
	hasConfigurationCapability: false,
	hasWorkspaceFolderCapability: false,
	hasDiagnosticRelatedInformationCapability: false
};

const CONFIG: WebGalSettings = {
	maxNumberOfProblems: 1000,
	isShowWarning: true,
	isShowHint: "变量名后",
	isShowImagePreview: true,
	isShowSemanticHighlighting: false
};

const run = async (
	text: string,
	capabilities: Partial<ClientCapabilities> = {}
) => {
	const document = TextDocument.create(URI, "webgal", 0, text);
	const project = new WebGalProject();
	project.update(URI, text);
	return onDiagnostics({ ...CAPABILITIES, ...capabilities })(
		document,
		text,
		URI,
		project,
		CONFIG
	);
};

const sliceRange = (text: string, range: Range): string => {
	const document = TextDocument.create(URI, "webgal", 0, text);
	return text.slice(
		document.offsetAt(range.start),
		document.offsetAt(range.end)
	);
};

describe("provideDiagnostics（适配层）", () => {
	it("style 诊断：warning 级、区间覆盖命中片段、默认不带关系信息", async () => {
		const text = "你好  -next;";
		const [item] = await run(text);
		expect(item!.severity).toBe(DiagnosticSeverity.Warning);
		expect(item!.source).toBe("WebGal Script Lint");
		expect(sliceRange(text, item!.range)).toBe("  -next");
		expect(item!.relatedInformation).toBeUndefined();
	});

	it("客户端声明支持关系信息时才带上 relatedInformation", async () => {
		const text = "你好  -next;";
		const [item] = await run(text, {
			hasDiagnosticRelatedInformationCapability: true
		});
		expect(item!.relatedInformation).toEqual([
			{ location: { uri: URI, range: item!.range }, message: "  -next" }
		]);
	});

	it("semantic 诊断：error 级、带 code，且不产生 relatedInformation", async () => {
		const items = await run("jumpLabel:nope;", {
			hasDiagnosticRelatedInformationCapability: true
		});
		const semantic = items.find(
			(diagnostic) => diagnostic.code === "undefined-label"
		);
		expect(semantic).toBeDefined();
		expect(semantic!.severity).toBe(DiagnosticSeverity.Error);
		expect(semantic!.source).toBe("WebGal Script Semantic");
		expect(semantic!.relatedInformation).toBeUndefined();
		expect(sliceRange("jumpLabel:nope;", semantic!.range)).toBe("nope");
	});
});
