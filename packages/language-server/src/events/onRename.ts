import type { Position, WorkspaceEdit } from "@volar/language-server";
import { Range, TextEdit } from "@volar/language-server";
import {
	offsetToPosition,
	type ScriptIndex,
	type WebGalProject,
	type WebGalScript
} from "@webgal/language-core";
import {
	computeRenameEdits,
	findRenameTarget,
	type RenameTarget
} from "@webgal/language-service";
import type { TextDocument } from "vscode-languageserver-textdocument";

export interface PreparedRename {
	range: Range;
	placeholder: string;
}

export const prepareRenameAt = (
	document: TextDocument,
	position: Position,
	script: WebGalScript | undefined
): PreparedRename | null => {
	const target = findTarget(document, position, script);
	if (!target) {
		return null;
	}
	return {
		range: Range.create(
			offsetToPosition(script!.lineStarts, target.span.start),
			offsetToPosition(script!.lineStarts, target.span.end)
		),
		placeholder: target.name
	};
};

export const renameAt = (
	document: TextDocument,
	position: Position,
	newName: string,
	script: WebGalScript | undefined,
	index: ScriptIndex | undefined,
	project: WebGalProject,
	uri: string
): WorkspaceEdit => {
	const target = findTarget(document, position, script);
	if (!target) {
		return {};
	}
	const result = computeRenameEdits({ project, uri, target, newName, index });
	if (!result.ok) {
		return {};
	}

	const changes: Record<string, ReturnType<typeof toTextEdit>[]> = {};
	for (const edit of result.edits) {
		(changes[edit.uri] ??= []).push(toTextEdit(edit, newName));
	}
	return { changes };
};

const findTarget = (
	document: TextDocument,
	position: Position,
	script: WebGalScript | undefined
): RenameTarget | undefined =>
	script ? findRenameTarget(script, document.offsetAt(position)) : undefined;

const toTextEdit = (
	edit: {
		span: { start: number; end: number };
		lineStarts: readonly number[];
	},
	newName: string
) =>
	TextEdit.replace(
		Range.create(
			offsetToPosition(edit.lineStarts, edit.span.start),
			offsetToPosition(edit.lineStarts, edit.span.end)
		),
		newName
	);
