import type { DefinitionLink } from "@volar/language-server";
import { LocationLink, Range } from "@volar/language-server";
import type { ScriptIndex, Span, WebGalScript } from "@webgal/language-core";
import { offsetToPosition } from "@webgal/language-core";
import { findDefinitionsAt } from "@webgal/language-service";
import type { TextDocument } from "vscode-languageserver-textdocument";

const toRange = (script: WebGalScript, span: Span): Range =>
	Range.create(
		offsetToPosition(script.lineStarts, span.start),
		offsetToPosition(script.lineStarts, span.end)
	);

export default function () {
	return function provideDefinition(
		document: TextDocument,
		position: { line: number; character: number },
		index: ScriptIndex | undefined,
		script?: WebGalScript
	): DefinitionLink[] {
		if (!script || !index) {
			return [];
		}
		const result = findDefinitionsAt(
			script,
			index,
			document.offsetAt(position)
		);
		if (!result || result.targets.length === 0) {
			return [];
		}
		const originRange = toRange(script, result.originSpan);
		return result.targets.map((target) =>
			LocationLink.create(
				document.uri,
				toRange(script, target.span),
				toRange(script, target.selectionSpan),
				originRange
			)
		);
	};
}
