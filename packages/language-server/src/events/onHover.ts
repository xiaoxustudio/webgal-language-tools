import type { Hover, MarkupContent, Position } from "@volar/language-server";
import { MarkupKind, Range } from "@volar/language-server";
import {
	buildLineStarts,
	offsetToPosition,
	type ScriptIndex,
	type Span,
	type WebGalScript
} from "@webgal/language-core";
import {
	buildImagePreviewMarkdown,
	computeHover,
	type WebGalHost
} from "@webgal/language-service";
import type { TextDocument } from "vscode-languageserver-textdocument";
import { URI } from "vscode-uri";
import type { WebgalDocumentLinkCandidate, WebGalSettings } from "@/types";

const toRange = (lineStarts: readonly number[], span: Span): Range =>
	Range.create(
		offsetToPosition(lineStarts, span.start),
		offsetToPosition(lineStarts, span.end)
	);

export default function (host: WebGalHost) {
	return async function provideHover(
		document: TextDocument,
		position: Position,
		index: ScriptIndex | undefined,
		script: WebGalScript | undefined,
		commandType: string,
		sourceUri: string,
		candidates: WebgalDocumentLinkCandidate[],
		config: Readonly<WebGalSettings>
	): Promise<Hover> {
		const text = document.getText();
		const result = await computeHover({
			text,
			script,
			index,
			offset: document.offsetAt(position),
			commandType,
			uri: document.uri,
			sourceUri,
			candidates,
			host,
			config
		});
		if (!result) {
			return { contents: [] };
		}

		const value =
			result.kind === "image-preview"
				? buildImagePreviewMarkdown(
						URI.file(result.path).toString(),
						result.path
					)
				: result.markdown;
		const hover: Hover = {
			contents: { kind: MarkupKind.Markdown, value } as MarkupContent
		};
		if (result.span) {
			hover.range = toRange(
				script?.lineStarts ?? buildLineStarts(text),
				result.span
			);
		}
		return hover;
	};
}
