import type { CodeAction, WorkspaceEdit } from "@volar/language-server";
import { CodeActionKind } from "@volar/language-server";
import type { Range } from "@volar/language-server";
import type { WebGalScript } from "@webgal/language-core";
import { computeCodeActions } from "@webgal/language-service";
import type { TextDocument } from "vscode-languageserver-textdocument";

/**
 * quick fix 适配层：把 service 的「一处替换」翻译成 LSP CodeAction。
 *
 * 诊断的 `code`（unknown-command / unknown-argument / MISSING_ENDING_SEMICOLON）
 * 与这里的修正是同一套判断，所以不会出现「提示说改 A、一键改 B」。
 */
export default function () {
	return function provideCodeActions(
		document: TextDocument,
		range: Range,
		script: WebGalScript | undefined,
		uri: string
	): CodeAction[] {
		const actions = computeCodeActions({
			script,
			text: document.getText(),
			range: {
				start: document.offsetAt(range.start),
				end: document.offsetAt(range.end)
			}
		});
		return actions.map((action) => {
			const edit: WorkspaceEdit = {
				changes: {
					[uri]: [
						{
							range: {
								start: document.positionAt(action.span.start),
								end: document.positionAt(action.span.end)
							},
							newText: action.newText
						}
					]
				}
			};
			return {
				title: action.title,
				kind: CodeActionKind.QuickFix,
				edit
			} satisfies CodeAction;
		});
	};
}
