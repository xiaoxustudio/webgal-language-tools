import {
	locateStatementAtOffset,
	suggestArgumentName,
	suggestCommandName,
	type Span,
	type WebGalScript
} from "@webgal/language-core";

export interface CodeActionDescriptor {
	title: string;
	kind: "quickfix";
	span: Span;
	newText: string;
}

export interface CodeActionInput {
	script?: WebGalScript;
	text: string;
	range: Span;
}

const overlaps = (a: Span, b: Span): boolean =>
	a.start <= b.end && b.start <= a.end;

const contains = (outer: Span, offset: number): boolean =>
	offset >= outer.start && offset <= outer.end;

export const computeCodeActions = (
	input: CodeActionInput
): CodeActionDescriptor[] => {
	const { script, range } = input;
	if (!script) {
		return [];
	}
	const statement =
		locateStatementAtOffset(script, range.start) ??
		locateStatementAtOffset(script, range.end);
	if (!statement) {
		return [];
	}

	const actions: CodeActionDescriptor[] = [];

	if (overlaps(statement.commandSpan, range)) {
		const suggestion = suggestCommandName(statement.command);
		if (suggestion !== undefined) {
			actions.push({
				title: `改为 "${suggestion}"`,
				kind: "quickfix",
				span: statement.commandSpan,
				newText: suggestion
			});
		}
	}

	for (const arg of statement.args) {
		if (arg.kind !== "flag" || !arg.nameSpan || !arg.name) {
			continue;
		}
		if (
			!overlaps(arg.nameSpan, range) &&
			!contains(range, arg.nameSpan.start)
		) {
			continue;
		}
		const suggestion = suggestArgumentName(statement.command, arg.name);
		if (suggestion !== undefined) {
			actions.push({
				title: `改为 "-${suggestion}"`,
				kind: "quickfix",
				span: arg.nameSpan,
				newText: suggestion
			});
		}
	}

	if (!statement.terminatorSpan) {
		const at = statement.span.end;
		actions.push({
			title: "补充分号 `;`",
			kind: "quickfix",
			span: { start: at, end: at },
			newText: ";"
		});
	}

	return actions;
};
