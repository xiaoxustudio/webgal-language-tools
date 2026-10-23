import type {
	BlankStatement,
	CommentStatement,
	Span,
	Statement,
	WebGalNode
} from "./ast/types";
import { buildLineStarts } from "./ast/position";

const isWhitespace = (ch: string | undefined) =>
	ch === " " || ch === "\t" || ch === "\r" || ch === "\n";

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

/**
 * 该行是否是上一行的**续行**（多行语句）。
 *
 * 规则对齐 webgal-parser 的 `sceneTextPreProcess`：
 * - 行首必须是**空格**（tab 缩进不算，引擎也不折叠）；
 * - 去掉缩进后以 `-`（参数续行）或 `|`（文本续行）开头；
 * - 含 `-concat` 的行不折叠（引擎的显式例外）。
 */
export const isContinuationLine = (lineText: string): boolean => {
	if (!lineText.startsWith(" ")) {
		return false;
	}
	const trimmed = lineText.trimStart();
	if (!trimmed.startsWith("-") && !trimmed.startsWith("|")) {
		return false;
	}
	return !lineText.includes("-concat");
};

/** 取出第 index 行的 [start, end)；end 不含 `\r`、不含 `\n` */
const lineRange = (
	text: string,
	lineStarts: readonly number[],
	index: number
): { start: number; end: number } => {
	const start = lineStarts[index] ?? text.length;
	const next = lineStarts[index + 1];
	let end = next === undefined ? text.length : next - 1;
	while (end > start && text[end - 1] === "\r") {
		end--;
	}
	return { start, end };
};

export interface LexOptions {
	startLine?: number;
}

/**
 * 把整篇脚本文本切成节点流。
 *
 * 只做「分行 + 定界 + 续行折叠」，不做任何语义判定；语义分类在 parser 中完成。
 *
 * 续行折叠（webgal-parser 4.6.3 起的多行语句）在这里完成，而不是像官方那样
 * 先改写成占位行：AST 只有一份真实偏移，hover / 定义 / 折叠 / 语义高亮都直接可用。
 */
export const tokenizeWebgal = (
	text: string,
	options?: LexOptions
): WebGalNode[] => {
	const startLine = options?.startLine ?? 0;
	const lineStarts = buildLineStarts(text);
	const nodes: WebGalNode[] = [];

	let lineIndex = 0;
	while (lineIndex < lineStarts.length) {
		const { start: lineStart, end: contentEnd } = lineRange(
			text,
			lineStarts,
			lineIndex
		);
		const raw = text.slice(lineStart, contentEnd);
		const line = startLine + lineIndex;

		if (raw.trim().length === 0) {
			const blank: BlankStatement = {
				kind: "blank",
				line,
				span: { start: lineStart, end: contentEnd },
				text: raw
			};
			nodes.push(blank);
			lineIndex++;
			continue;
		}

		let cursor = lineStart;
		while (cursor < contentEnd && isWhitespace(text[cursor])) {
			cursor++;
		}

		if (text[cursor] === ";") {
			const comment: CommentStatement = {
				kind: "comment",
				line,
				span: { start: lineStart, end: contentEnd },
				text: raw,
				content: raw.slice(cursor - lineStart + 1)
			};
			nodes.push(comment);
			lineIndex++;
			continue;
		}

		// 把紧随其后的续行并入本条语句（对齐官方 sceneTextPreProcess）
		let lastLineIndex = lineIndex;
		while (lastLineIndex + 1 < lineStarts.length) {
			const next = lineRange(text, lineStarts, lastLineIndex + 1);
			if (!isContinuationLine(text.slice(next.start, next.end))) {
				break;
			}
			lastLineIndex++;
		}
		const logicalEnd =
			lastLineIndex === lineIndex
				? contentEnd
				: lineRange(text, lineStarts, lastLineIndex).end;
		const span: Span = { start: lineStart, end: logicalEnd };

		const statement: Statement = {
			kind: "statement",
			line,
			endLine: startLine + lastLineIndex,
			span,
			text: text.slice(lineStart, logicalEnd),
			command: "",
			commandSpan: { start: cursor, end: contentEnd },
			commandInterpolations: [],
			hasColon: false,
			bodySpan: { start: cursor, end: cursor },
			body: "",
			args: [],
			syntaxErrors: []
		};

		// 命令与内容的分界只在**首行**里找（续行不会另起命令）
		const headDelimiter = findUnescapedAny(text, cursor, ":;", contentEnd);

		if (headDelimiter.char === ":") {
			const commandEnd = headDelimiter.index;
			statement.command = text.slice(cursor, commandEnd);
			statement.commandSpan = { start: cursor, end: commandEnd };
			statement.hasColon = true;
			const bodyStart = commandEnd + 1;
			const terminator = findUnescaped(text, bodyStart, ";", logicalEnd);
			const bodyEnd = terminator === -1 ? logicalEnd : terminator;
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
		} else if (headDelimiter.char === ";") {
			const commandEnd = headDelimiter.index;
			statement.command = text.slice(cursor, commandEnd);
			statement.commandSpan = { start: cursor, end: commandEnd };
			statement.terminatorSpan = {
				start: commandEnd,
				end: commandEnd + 1
			};
			statement.bodySpan = { start: cursor, end: commandEnd };
			statement.body = text.slice(cursor, commandEnd);
		} else {
			// 首行既没有 `:` 也没有 `;`：可能是一条「无冒号语句」在续行里收尾
			const terminator = findUnescaped(text, cursor, ";", logicalEnd);
			statement.command = text.slice(cursor, contentEnd);
			statement.commandSpan = { start: cursor, end: contentEnd };
			if (terminator !== -1) {
				statement.terminatorSpan = {
					start: terminator,
					end: terminator + 1
				};
				statement.bodySpan = { start: cursor, end: terminator };
				statement.body = text.slice(cursor, terminator);
			} else {
				// 与旧行为一致：没有分隔符也没有分号时，body 为空，
				// 插值只从 commandSpan 收一次，避免同一处引用被记两遍。
				statement.bodySpan = { start: contentEnd, end: contentEnd };
				statement.body = "";
				statement.syntaxErrors.push({
					code: "unterminated-statement",
					message: "语句缺少结尾分号 `;`",
					span
				});
			}
		}

		nodes.push(statement);
		lineIndex = lastLineIndex + 1;
	}

	return nodes;
};
