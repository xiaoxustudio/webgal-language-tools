import type {
	BlankStatement,
	CommentStatement,
	Span,
	Statement,
	WebGalNode
} from "./ast/types";
import { buildLineStarts } from "./ast/position";

const isWhitespace = (ch: string) => ch === " " || ch === "\t" || ch === "\r";

const findUnescaped = (
	text: string,
	from: number,
	target: string,
	to = text.length
): number => {
	for (let i = from; i < to; i++) {
		const ch = text[i];
		if (ch === "\\") {
			i++;
			continue;
		}
		if (ch === target) {
			return i;
		}
	}
	return -1;
};

const findUnescapedAny = (
	text: string,
	from: number,
	targets: string,
	to = text.length
): { index: number; char: string } => {
	for (let i = from; i < to; i++) {
		const ch = text[i];
		if (ch === "\\") {
			i++;
			continue;
		}
		if (ch !== undefined && targets.includes(ch)) {
			return { index: i, char: ch };
		}
	}
	return { index: -1, char: "" };
};

export interface LexOptions {
	startLine?: number;
}

/**
 * 把整篇脚本文本切成节点流。
 *
 * 只做「分行 + 定界」，不做任何语义判定；语义分类在 parser 中完成。
 */
export const tokenizeWebgal = (
	text: string,
	options?: LexOptions
): WebGalNode[] => {
	const startLine = options?.startLine ?? 0;
	const lineStarts = buildLineStarts(text);
	const nodes: WebGalNode[] = [];

	for (let lineIndex = 0; lineIndex < lineStarts.length; lineIndex++) {
		const lineStart = lineStarts[lineIndex]!;
		let lineEnd =
			lineIndex + 1 < lineStarts.length
				? lineStarts[lineIndex + 1]! - 1
				: text.length;
		let contentEnd = lineEnd;
		while (contentEnd > lineStart && text[contentEnd - 1] === "\r") {
			contentEnd--;
		}
		const raw = text.slice(lineStart, contentEnd);
		const line = startLine + lineIndex;
		lineEnd = contentEnd;
		const span: Span = { start: lineStart, end: lineEnd };

		if (raw.trim().length === 0) {
			const blank: BlankStatement = {
				kind: "blank",
				line,
				span,
				text: raw
			};
			nodes.push(blank);
			continue;
		}

		let cursor = lineStart;
		while (cursor < lineEnd && isWhitespace(text[cursor]!)) {
			cursor++;
		}

		if (text[cursor] === ";") {
			const comment: CommentStatement = {
				kind: "comment",
				line,
				span,
				text: raw,
				content: raw.slice(cursor - lineStart + 1)
			};
			nodes.push(comment);
			continue;
		}

		const delimiter = findUnescapedAny(text, cursor, ":;", lineEnd);
		const commandEnd = delimiter.index === -1 ? lineEnd : delimiter.index;
		const command = text.slice(cursor, commandEnd);

		const statement: Statement = {
			kind: "statement",
			line,
			span,
			text: raw,
			command,
			commandSpan: { start: cursor, end: commandEnd },
			commandInterpolations: [],
			hasColon: delimiter.char === ":",
			bodySpan: { start: commandEnd, end: commandEnd },
			body: "",
			args: [],
			syntaxErrors: []
		};

		if (delimiter.char === ":") {
			const bodyStart = commandEnd + 1;
			const terminator = findUnescaped(text, bodyStart, ";", lineEnd);
			const bodyEnd = terminator === -1 ? lineEnd : terminator;
			statement.bodySpan = { start: bodyStart, end: bodyEnd };
			statement.body = text.slice(bodyStart, bodyEnd);
			if (terminator !== -1) {
				statement.terminatorSpan = {
					start: terminator,
					end: terminator + 1
				};
			} else {
				statement.syntaxErrors.push({
					code: "unterminated-statement",
					message: "语句缺少结尾分号 `;`",
					span
				});
			}
		} else if (delimiter.char === ";") {
			statement.terminatorSpan = {
				start: commandEnd,
				end: commandEnd + 1
			};
			statement.bodySpan = { start: cursor, end: commandEnd };
			statement.body = text.slice(cursor, commandEnd);
		} else {
			statement.syntaxErrors.push({
				code: "unterminated-statement",
				message: "语句缺少结尾分号 `;`",
				span
			});
		}

		nodes.push(statement);
	}

	return nodes;
};
