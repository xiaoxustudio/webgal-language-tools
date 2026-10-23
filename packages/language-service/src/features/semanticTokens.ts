import type { Span, WebGalScript } from "@webgal/language-core";
import { WebGALKeywords, flattenValues } from "@webgal/language-core";

export const SEMANTIC_TOKEN_TYPES = [
	"comment",
	"keyword",
	"function",
	"variable",
	"parameter",
	"string",
	"number",
	"property"
] as const;

export type SemanticTokenType = (typeof SEMANTIC_TOKEN_TYPES)[number];

export const SEMANTIC_TOKEN_MODIFIERS = ["declaration", "readonly"] as const;

export type SemanticTokenModifier = (typeof SEMANTIC_TOKEN_MODIFIERS)[number];

export interface SemanticTokenDescriptor {
	span: Span;
	type: SemanticTokenType;
	modifiers?: readonly SemanticTokenModifier[];
}

const COMMAND_NAMES: ReadonlySet<string> = new Set(Object.keys(WebGALKeywords));

const TYPE_RANK: Record<SemanticTokenType, number> = {
	variable: 6,
	function: 5,
	parameter: 4,
	property: 3,
	number: 2,
	string: 1,
	comment: 1,
	keyword: 0
};

const innerSpan = (text: string, span: Span): Span =>
	text[span.start] === "{" && text[span.end - 1] === "}"
		? { start: span.start + 1, end: span.end - 1 }
		: span;

const trimSpan = (text: string, span: Span): Span | undefined => {
	const raw = text.slice(span.start, span.end);
	const start = span.start + (raw.length - raw.trimStart().length);
	const end = span.start + raw.trimEnd().length;
	return end > start ? { start, end } : undefined;
};

const pushWithGaps = (
	value: { span: Span; interpolations?: readonly { span: Span }[] },
	type: SemanticTokenType,
	push: (span: Span, type: SemanticTokenType) => void
) => {
	const holes = [...(value.interpolations ?? [])]
		.map((item) => item.span)
		.sort((a, b) => a.start - b.start);
	let cursor = value.span.start;
	for (const hole of holes) {
		if (hole.start > cursor) {
			push({ start: cursor, end: hole.start }, type);
		}
		cursor = Math.max(cursor, hole.end);
	}
	if (cursor < value.span.end) {
		push({ start: cursor, end: value.span.end }, type);
	}
};

const NUMBER_LITERAL = /(?<![\w.$])\d+(?:\.\d+)?(?![\w$])/g;

const crossesLine = (text: string, span: Span): boolean =>
	text.slice(span.start, span.end).includes("\n");

/**
 * 计算语义 token。
 *
 * 返回顺序为「文档顺序（按起点升序）」，区间保证**互不重叠** ——
 * LSP 的语义高亮协议要求数据按起点排序且不得重叠，重叠会让客户端整段丢弃。
 * 值节点本身已按插值切段（`pushWithGaps`），所以常规输入不会重叠；
 * 这里仍做一次「最内层优先」的兜底过滤，避免将来新增节点类型时悄悄产出非法数据。
 */
export const computeSemanticTokens = (
	script: WebGalScript
): SemanticTokenDescriptor[] => {
	const { text } = script;
	const candidates: SemanticTokenDescriptor[] = [];
	const push = (
		span: Span,
		type: SemanticTokenType,
		modifiers?: readonly SemanticTokenModifier[]
	) => {
		if (span.end <= span.start) {
			return;
		}
		if (crossesLine(text, span)) {
			return;
		}
		candidates.push(modifiers ? { span, type, modifiers } : { span, type });
	};

	for (const comment of script.comments) {
		push(comment.span, "comment");
	}

	for (const statement of script.statements) {
		if (statement.command && COMMAND_NAMES.has(statement.command)) {
			const span = trimSpan(text, statement.commandSpan);
			if (span) {
				push(span, "keyword");
			}
		}
		for (const interpolation of statement.commandInterpolations) {
			push(innerSpan(text, interpolation.span), "variable");
		}
		for (const argument of statement.args) {
			if (argument.kind === "flag" && argument.nameSpan) {
				push(argument.nameSpan, "parameter");
			}
		}
		for (const { value } of flattenValues(statement)) {
			switch (value.kind) {
				case "varRef":
					push(innerSpan(text, value.span), "variable");
					break;
				case "varDef":
					push(value.nameSpan, "variable", ["declaration"]);
					break;
				case "labelDef":
					push(value.span, "function", ["declaration"]);
					break;
				case "labelRef":
					pushWithGaps(value, "function", push);
					break;
				case "resource":
				case "scene":
				case "animation":
					pushWithGaps(value, "string", push);
					break;
				case "expression": {
					const source = text.slice(value.span.start, value.span.end);
					NUMBER_LITERAL.lastIndex = 0;
					let match: RegExpExecArray | null;
					while ((match = NUMBER_LITERAL.exec(source)) !== null) {
						push(
							{
								start: value.span.start + match.index,
								end:
									value.span.start +
									match.index +
									match[0].length
							},
							"number"
						);
					}
					break;
				}
				default:
					break;
			}
		}
	}

	return dedupeOverlapping(candidates);
};

const dedupeOverlapping = (
	candidates: SemanticTokenDescriptor[]
): SemanticTokenDescriptor[] => {
	const sorted = [...candidates].sort((a, b) => {
		const lengthA = a.span.end - a.span.start;
		const lengthB = b.span.end - b.span.start;
		if (lengthA !== lengthB) {
			return lengthA - lengthB;
		}
		if (a.span.start !== b.span.start) {
			return a.span.start - b.span.start;
		}
		return TYPE_RANK[b.type] - TYPE_RANK[a.type];
	});

	const accepted: SemanticTokenDescriptor[] = [];
	for (const candidate of sorted) {
		const overlaps = accepted.some(
			(item) =>
				candidate.span.start < item.span.end &&
				item.span.start < candidate.span.end
		);
		if (!overlaps) {
			accepted.push(candidate);
		}
	}
	return accepted.sort((a, b) => a.span.start - b.span.start);
};
