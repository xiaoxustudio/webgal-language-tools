import type {
	CompletionItem,
	Position,
	CompletionItemKind,
	InsertTextFormat
} from "@volar/language-server";
import { Range } from "@volar/language-server";
import {
	buildLineStarts,
	offsetToPosition,
	type ScriptIndex,
	type WebGalScript
} from "@webgal/language-core";
import {
	computeCompletionItems,
	type CompletionDescriptor,
	type WebGalHost
} from "@webgal/language-service";
import type { TextDocument } from "vscode-languageserver-textdocument";

const toCompletionItem =
	(lineStarts: readonly number[]) =>
	(item: CompletionDescriptor): CompletionItem => {
		const completion: CompletionItem = {
			label: item.label,
			kind: item.kind as CompletionItemKind | undefined,
			documentation: item.documentation,
			detail: item.detail,
			filterText: item.filterText,
			insertText: item.insertText,
			insertTextFormat: item.insertTextFormat as
				InsertTextFormat | undefined
		};
		if (item.replaceSpan) {
			completion.textEdit = {
				range: Range.create(
					offsetToPosition(lineStarts, item.replaceSpan.start),
					offsetToPosition(lineStarts, item.replaceSpan.end)
				),
				newText: item.label
			};
		}
		return completion;
	};

export default function (host: WebGalHost) {
	return async function provideCompletionItems(
		document: TextDocument,
		position: Position,
		index: ScriptIndex | undefined,
		script: WebGalScript | undefined,
		sourceUri: string,
		enableResourceCompletion: boolean
	): Promise<CompletionItem[]> {
		const text = document.getText();
		const items = await computeCompletionItems({
			text,
			script,
			index,
			offset: document.offsetAt(position),
			uri: sourceUri,
			enableResourceCompletion,
			host
		});
		return items.map(
			toCompletionItem(script?.lineStarts ?? buildLineStarts(text))
		);
	};
}
