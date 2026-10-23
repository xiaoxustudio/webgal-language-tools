import { describe, expect, it } from "vitest";
import type { SemanticTokensLegend } from "@volar/language-server";
import type { SemanticToken } from "@volar/language-service";
import { parseWebgalScript } from "@webgal/language-core";
import {
	SEMANTIC_TOKEN_MODIFIERS,
	SEMANTIC_TOKEN_TYPES
} from "@webgal/language-service";
import { TextDocument } from "vscode-languageserver-textdocument";
import onSemanticTokens from "../src/events/onSemanticTokens";

const URI = "file:///game/scene/t.txt";
const TEXT = [";注释", "label:start;", "changeBg:a.png -when=hp>1;"].join("\n");

const document = TextDocument.create(URI, "webgal", 1, TEXT);
const script = parseWebgalScript(TEXT, { uri: URI, languageId: "webgal" });
const provide = onSemanticTokens();

const LEGEND: SemanticTokensLegend = {
	tokenTypes: [...SEMANTIC_TOKEN_TYPES],
	tokenModifiers: [...SEMANTIC_TOKEN_MODIFIERS]
};

const FULL = {
	start: { line: 0, character: 0 },
	end: document.positionAt(TEXT.length)
};

const render = (tokens: SemanticToken[], legend: SemanticTokensLegend) =>
	tokens.map((token) => {
		const [line, character, length, type, modifiers] = token;
		const startOffset = document.offsetAt({ line, character });
		const text = TEXT.slice(startOffset, startOffset + length);
		const typeName = legend.tokenTypes[type] ?? `?${type}`;
		const names = legend.tokenModifiers.filter(
			(_name, index) => (modifiers & (1 << index)) !== 0
		);
		return `${typeName}@${text}${names.length ? `#${names.join(",")}` : ""}`;
	});

describe("provideDocumentSemanticTokens（适配层）", () => {
	it("按图例顺序把类型名换成下标，并换算出行列与长度", () => {
		const tokens = provide(script, document, FULL, LEGEND);
		expect(render(tokens, LEGEND)).toEqual([
			"comment@;注释",
			"keyword@label",
			"function@start#declaration",
			"keyword@changeBg",
			"string@a.png",
			"parameter@when",
			"variable@hp",
			"number@1"
		]);
	});

	it("图例顺序被打乱时结果不变（按名字查下标，不按下标猜）", () => {
		const shuffled: SemanticTokensLegend = {
			tokenTypes: [...SEMANTIC_TOKEN_TYPES].reverse(),
			tokenModifiers: [...SEMANTIC_TOKEN_MODIFIERS].reverse()
		};
		expect(
			render(provide(script, document, FULL, shuffled), shuffled)
		).toEqual(render(provide(script, document, FULL, LEGEND), LEGEND));
	});

	it("图例里没有的类型会被丢弃，而不是错位着色", () => {
		const partial: SemanticTokensLegend = {
			tokenTypes: ["comment"],
			tokenModifiers: []
		};
		const tokens = provide(script, document, FULL, partial);
		expect(render(tokens, partial)).toEqual(["comment@;注释"]);
	});

	it("只返回请求区间内的 token", () => {
		const range = {
			start: document.positionAt(TEXT.indexOf("label:")),
			end: document.positionAt(
				TEXT.indexOf("label:") + "label:start;".length
			)
		};
		expect(
			render(provide(script, document, range, LEGEND), LEGEND)
		).toEqual(["keyword@label", "function@start#declaration"]);
	});

	it("没有 AST 时安全返回空", () => {
		expect(provide(undefined, document, FULL, LEGEND)).toEqual([]);
	});
});
