import type { SemanticTokensLegend } from "@volar/language-server";
import type { SemanticToken } from "@volar/language-service";
import type { Range } from "@volar/language-server";
import { offsetToPosition, type WebGalScript } from "@webgal/language-core";
import { computeSemanticTokens } from "@webgal/language-service";
import type { TextDocument } from "vscode-languageserver-textdocument";

export default function () {
	return function provideDocumentSemanticTokens(
		script: WebGalScript | undefined,
		document: TextDocument,
		range: Range,
		legend: SemanticTokensLegend
	): SemanticToken[] {
		if (!script) {
			return [];
		}
		const typeIndex = new Map(
			legend.tokenTypes.map((type, index) => [type, index])
		);
		const modifierIndex = new Map(
			legend.tokenModifiers.map((modifier, index) => [modifier, index])
		);
		const rangeStart = document.offsetAt(range.start);
		const rangeEnd = document.offsetAt(range.end);

		const tokens: SemanticToken[] = [];
		for (const token of computeSemanticTokens(script)) {
			if (token.span.start < rangeStart || token.span.end > rangeEnd) {
				continue;
			}
			const type = typeIndex.get(token.type);
			if (type === undefined) {
				continue;
			}
			let modifiers = 0;
			for (const name of token.modifiers ?? []) {
				const index = modifierIndex.get(name);
				if (index !== undefined) {
					modifiers |= 1 << index;
				}
			}
			const { line, character } = offsetToPosition(
				script.lineStarts,
				token.span.start
			);
			tokens.push([
				line,
				character,
				token.span.end - token.span.start,
				type,
				modifiers
			]);
		}
		return tokens;
	};
}
