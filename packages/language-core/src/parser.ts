import { tokenizeWebgal } from "./lexer";
import { buildLineStarts } from "./ast/position";
import type {
	AnimationValue,
	Argument,
	ChooseOption,
	CommentStatement,
	ExpressionValue,
	LabelDefValue,
	LabelRefValue,
	LiteralValue,
	OptionsValue,
	ResourceType,
	ResourceValue,
	SceneValue,
	Span,
	Statement,
	ValueNode,
	VarDefValue,
	VarRefValue,
	WebGalLanguageId,
	WebGalNode,
	WebGalScript
} from "./ast/types";
import {
	guessResourceType,
	POSITIONAL_RESOURCE_TYPE,
	RESOURCE_FILE_EXTENSIONS
} from "./schema/resources";
import {
	declaringFlagOf,
	isPositionalVariableDeclaration,
	variableValueSourceOf
} from "./variableCommands";

const SCENE_COMMANDS = new Set(["changeScene", "callScene"]);
const LABEL_DEF_COMMANDS = new Set(["label"]);
const LABEL_REF_COMMANDS = new Set(["jumpLabel", "chooseLabel"]);
const OPTION_COMMANDS = new Set(["choose"]);
const ANIMATION_COMMANDS = new Set([
	"setAnimation",
	"setTempAnimation",
	"setTransition"
]);
const EXPRESSION_COMMANDS = new Set(["if"]);

type FlagValueRule =
	| { kind: "expression" }
	| { kind: "resource"; type: ResourceType }
	| { kind: "animation" };

const FLAG_VALUE_KIND: Record<string, FlagValueRule> = {
	when: { kind: "expression" },
	vocal: { kind: "resource", type: "vocal" },
	enter: { kind: "animation" },
	exit: { kind: "animation" },
	animation: { kind: "animation" }
};

const isWhitespace = (ch: string | undefined) =>
	ch === " " || ch === "\t" || ch === "\r" || ch === "\n";

const RESOURCE_FLAG_TOKEN = new RegExp(
	`^[A-Za-z][A-Za-z0-9_.-]*\\.(?:${RESOURCE_FILE_EXTENSIONS.join("|")})$`,
	"i"
);

const identifierPattern = /[A-Za-z_$][A-Za-z0-9_$]*/g;

const trimSpan = (text: string, span: Span): Span => {
	let start = span.start;
	let end = span.end;
	while (start < end && isWhitespace(text[start])) {
		start++;
	}
	while (end > start && isWhitespace(text[end - 1])) {
		end--;
	}
	return { start, end };
};

export const INTERPOLATION_NAME = /^[\p{L}_$][\p{L}\p{N}_$.]*$/u;

/** 扫描 `{var}` 插值（跳过 `\{` 转义，并校验名字是否像变量） */
export const scanInterpolations = (text: string, span: Span): VarRefValue[] => {
	const source = text.slice(span.start, span.end);
	const result: VarRefValue[] = [];
	for (let i = 0; i < source.length; i++) {
		const ch = source[i];
		if (ch === "\\") {
			i++;
			continue;
		}
		if (ch !== "{") {
			continue;
		}
		const close = source.indexOf("}", i + 1);
		if (close === -1) {
			break;
		}
		const name = source.slice(i + 1, close).trim();
		if (name.length > 0 && INTERPOLATION_NAME.test(name)) {
			result.push({
				kind: "varRef",
				name,
				text: source.slice(i, close + 1),
				span: {
					start: span.start + i,
					end: span.start + close + 1
				}
			});
		}
		i = close;
	}
	return result;
};

const scanExpressionReferences = (text: string, span: Span): VarRefValue[] => {
	const source = text.slice(span.start, span.end);
	const result: VarRefValue[] = [];
	let i = 0;
	while (i < source.length) {
		const ch = source[i]!;
		if (ch === '"' || ch === "'") {
			const close = source.indexOf(ch, i + 1);
			i = close === -1 ? source.length : close + 1;
			continue;
		}
		if (ch === "\\") {
			i += 2;
			continue;
		}
		if (!/[A-Za-z_$]/.test(ch)) {
			i++;
			continue;
		}
		const start = i;
		i++;
		while (i < source.length && /[A-Za-z0-9_$]/.test(source[i]!)) {
			i++;
		}
		if (start > 0 && source[start - 1] === ".") {
			continue;
		}
		const name = source.slice(start, i);
		result.push({
			kind: "varRef",
			name,
			text: name,
			span: { start: span.start + start, end: span.start + i }
		});
	}
	return result;
};

const makeLiteral = (text: string, span: Span): LiteralValue => ({
	kind: "literal",
	text: text.slice(span.start, span.end),
	span,
	interpolations: scanInterpolations(text, span)
});

const makeExpression = (text: string, span: Span): ExpressionValue => ({
	kind: "expression",
	source: text.slice(span.start, span.end),
	text: text.slice(span.start, span.end),
	span,
	references: scanExpressionReferences(text, span)
});

const withInterpolations = <T extends ValueNode>(text: string, value: T): T => {
	if (
		value.kind === "literal" ||
		value.kind === "varDef" ||
		value.kind === "expression" ||
		value.kind === "options"
	) {
		return value;
	}
	return { ...value, interpolations: scanInterpolations(text, value.span) };
};

const findFlagStarts = (body: string): number[] => {
	const starts: number[] = [];
	for (let i = 0; i < body.length; i++) {
		const ch = body[i];
		if (ch === "\\") {
			i++;
			continue;
		}
		if (ch !== "-") {
			continue;
		}
		const next = body[i + 1];
		if (next === undefined || !/[A-Za-z]/.test(next)) {
			continue;
		}
		if (i !== 0 && !isWhitespace(body[i - 1])) {
			continue;
		}
		starts.push(i);
	}
	return starts;
};

/** varDef 的公共元信息：值来源由声明指令表决定，`isGetUserInput` 是它的派生便利字段 */
const varDefMeta = (command: string) => {
	const valueSource = variableValueSourceOf(command) ?? "script";
	return { valueSource, isGetUserInput: valueSource === "userInput" };
};

const parseVarDef = (
	text: string,
	command: string,
	span: Span
): VarDefValue => {
	const body = text.slice(span.start, span.end);
	const eq = body.indexOf("=");
	const rawName = (eq === -1 ? body : body.slice(0, eq)).trim();
	identifierPattern.lastIndex = 0;
	const nameMatch = identifierPattern.exec(rawName);
	const name = nameMatch?.[0] ?? rawName;
	const nameOffset = nameMatch?.index ?? 0;
	const nameSpan: Span = {
		start: span.start + nameOffset,
		end: span.start + nameOffset + name.length
	};
	let init: ValueNode | undefined;
	if (eq !== -1) {
		const initSpan = trimSpan(text, {
			start: span.start + eq + 1,
			end: span.end
		});
		if (initSpan.end > initSpan.start) {
			init = makeExpression(text, initSpan);
		}
	}
	const trimmed = trimSpan(text, span);
	return {
		kind: "varDef",
		name,
		nameSpan,
		text: text.slice(trimmed.start, trimmed.end),
		span: trimmed,
		...varDefMeta(command),
		isGlobal: false,
		init
	};
};

/**
 * flag 形式的变量声明：`callScene:file.txt -writeReturnTo=name;`
 *
 * 与 `parseVarDef` 的区别只在「名字从哪来」：这里没有 `name=init` 的结构，
 * flag 的值**就是**变量名，值来源是被调用场景的返回值（无法静态推断）。
 */
const parseFlagVarDef = (
	text: string,
	command: string,
	valueSpan: Span
): VarDefValue => {
	const trimmed = trimSpan(text, valueSpan);
	const name = text.slice(trimmed.start, trimmed.end);
	return {
		kind: "varDef",
		name,
		nameSpan: trimmed,
		text: name,
		span: trimmed,
		...varDefMeta(command),
		isGlobal: false
	};
};

const parseOptions = (text: string, span: Span): OptionsValue => {
	const body = text.slice(span.start, span.end);
	const items: ChooseOption[] = [];

	const segments: Span[] = [];
	let segmentStart = span.start;
	for (let i = 0; i < body.length; i++) {
		if (body[i] === "\\") {
			i++;
			continue;
		}
		if (body[i] === "|") {
			segments.push({ start: segmentStart, end: span.start + i });
			segmentStart = span.start + i + 1;
		}
	}
	segments.push({ start: segmentStart, end: span.end });

	for (const segment of segments) {
		const part = text.slice(segment.start, segment.end);
		let colon = -1;
		for (let i = 0; i < part.length; i++) {
			if (part[i] === "\\") {
				i++;
				continue;
			}
			if (part[i] === ":") {
				colon = i;
				break;
			}
		}
		if (colon === -1) {
			continue;
		}
		const textSpan = trimSpan(text, {
			start: segment.start,
			end: segment.start + colon
		});
		const targetSpan = trimSpan(text, {
			start: segment.start + colon + 1,
			end: segment.end
		});
		const targetText = text.slice(targetSpan.start, targetSpan.end);
		let target: ChooseOption["target"];
		if (targetText.endsWith(".txt")) {
			target = {
				kind: "scene",
				file: targetText,
				text: targetText,
				span: targetSpan
			} satisfies SceneValue;
		} else if (targetText.length > 0) {
			target = {
				kind: "labelRef",
				name: targetText,
				text: targetText,
				span: targetSpan
			} satisfies LabelRefValue;
		} else {
			target = makeLiteral(text, targetSpan);
		}
		items.push({
			text: text.slice(textSpan.start, textSpan.end),
			textSpan,
			target
		});
	}

	const trimmed = trimSpan(text, span);
	return {
		kind: "options",
		text: text.slice(trimmed.start, trimmed.end),
		span: trimmed,
		items
	};
};

const classifyPositional = (
	text: string,
	command: string,
	span: Span
): ValueNode => {
	const trimmed = trimSpan(text, span);
	if (trimmed.end <= trimmed.start) {
		return makeLiteral(text, trimmed);
	}
	const raw = text.slice(trimmed.start, trimmed.end);

	const positionalResourceType = POSITIONAL_RESOURCE_TYPE[command];
	if (positionalResourceType !== undefined) {
		return {
			kind: "resource",
			path: raw,
			text: raw,
			span: trimmed,
			resourceType: positionalResourceType
		} satisfies ResourceValue;
	}
	if (SCENE_COMMANDS.has(command)) {
		return {
			kind: "scene",
			file: raw,
			text: raw,
			span: trimmed
		} satisfies SceneValue;
	}
	if (LABEL_DEF_COMMANDS.has(command)) {
		return {
			kind: "labelDef",
			name: raw,
			text: raw,
			span: trimmed
		} satisfies LabelDefValue;
	}
	if (LABEL_REF_COMMANDS.has(command)) {
		return {
			kind: "labelRef",
			name: raw,
			text: raw,
			span: trimmed
		} satisfies LabelRefValue;
	}
	if (isPositionalVariableDeclaration(command)) {
		return parseVarDef(text, command, span);
	}
	if (OPTION_COMMANDS.has(command)) {
		return parseOptions(text, span);
	}
	if (ANIMATION_COMMANDS.has(command)) {
		return {
			kind: "animation",
			name: raw,
			text: raw,
			span: trimmed
		} satisfies AnimationValue;
	}
	if (EXPRESSION_COMMANDS.has(command)) {
		return makeExpression(text, trimmed);
	}
	return makeLiteral(text, trimmed);
};

const parseArguments = (statement: Statement, text: string): Argument[] => {
	const args: Argument[] = [];
	const bodySpan = statement.bodySpan;
	if (bodySpan.end <= bodySpan.start) {
		return args;
	}
	const body = text.slice(bodySpan.start, bodySpan.end);
	const flagStarts = findFlagStarts(body);
	const positionalEnd = flagStarts[0] ?? body.length;

	if (positionalEnd > 0) {
		const rawSpan: Span = {
			start: bodySpan.start,
			end: bodySpan.start + positionalEnd
		};
		if (trimSpan(text, rawSpan).end > trimSpan(text, rawSpan).start) {
			args.push({
				kind: "positional",
				span: rawSpan,
				value: withInterpolations(
					text,
					statement.hasColon
						? classifyPositional(text, statement.command, rawSpan)
						: makeLiteral(text, rawSpan)
				)
			});
		}
	}

	for (let i = 0; i < flagStarts.length; i++) {
		const flagOffset = flagStarts[i]!;
		const nextOffset = flagStarts[i + 1] ?? body.length;
		const segment = body.slice(flagOffset, nextOffset);

		identifierPattern.lastIndex = 0;
		const nameMatch = identifierPattern.exec(segment.slice(1));
		const name = nameMatch?.[0] ?? "";
		const nameSpan: Span = {
			start: bodySpan.start + flagOffset + 1,
			end: bodySpan.start + flagOffset + 1 + name.length
		};
		const afterName = 1 + name.length;
		const hasValue = segment[afterName] === "=";
		const token = segment.slice(1).trim();
		const isResourceToken = !hasValue && RESOURCE_FLAG_TOKEN.test(token);
		const valueSpan = hasValue
			? trimSpan(text, {
					start: bodySpan.start + flagOffset + afterName + 1,
					end: bodySpan.start + nextOffset
				})
			: isResourceToken
				? trimSpan(text, {
						start: bodySpan.start + flagOffset + 1,
						end: bodySpan.start + nextOffset
					})
				: {
						start: bodySpan.start + flagOffset + afterName,
						end: bodySpan.start + flagOffset + afterName
					};
		const rawValue = text.slice(valueSpan.start, valueSpan.end);
		const rule = FLAG_VALUE_KIND[name];
		let value: ValueNode;
		if (
			name !== "" &&
			hasValue &&
			valueSpan.end > valueSpan.start &&
			declaringFlagOf(statement.command) === name
		) {
			// flag 形式的变量声明：`callScene:file.txt -writeReturnTo=name;`
			// 缺值（`-writeReturnTo;` / `-writeReturnTo=;`）不声明变量，
			// 否则会产生一个空名变量并冒出一条没有锚点的提示。
			value = parseFlagVarDef(text, statement.command, valueSpan);
		} else if (isResourceToken) {
			value = {
				kind: "resource",
				path: rawValue,
				text: rawValue,
				span: valueSpan,
				resourceType: guessResourceType(rawValue)
			} satisfies ResourceValue;
		} else if (rule?.kind === "expression") {
			value = makeExpression(text, valueSpan);
		} else if (rule?.kind === "resource") {
			value = {
				kind: "resource",
				path: rawValue,
				text: rawValue,
				span: valueSpan,
				resourceType: rawValue ? rule.type : guessResourceType(rawValue)
			} satisfies ResourceValue;
		} else if (rule?.kind === "animation") {
			value = {
				kind: "animation",
				name: rawValue,
				text: rawValue,
				span: valueSpan
			} satisfies AnimationValue;
		} else {
			value = makeLiteral(text, valueSpan);
		}
		args.push({
			kind: "flag",
			name,
			nameSpan,
			span: {
				start: bodySpan.start + flagOffset,
				end: bodySpan.start + nextOffset
			},
			value: withInterpolations(text, value)
		});
	}

	return args;
};

export interface ParseOptions {
	uri?: string;
	languageId?: WebGalLanguageId;
}

/**
 * 解析整篇脚本为 AST。
 *
 * hover / definition / documentLink / folding / diagnostic / completion
 * 都从这里取数据，不再各自写正则。
 */
export const parseWebgalScript = (
	text: string,
	options?: ParseOptions
): WebGalScript => {
	const lineStarts = buildLineStarts(text);
	const nodes: WebGalNode[] = tokenizeWebgal(text);
	const statements: Statement[] = [];
	const comments: CommentStatement[] = [];
	const syntaxErrors: WebGalScript["syntaxErrors"] = [];

	for (const node of nodes) {
		if (node.kind !== "statement") {
			if (node.kind === "comment") {
				comments.push(node);
			}
			continue;
		}
		node.args = parseArguments(node, text);
		node.commandInterpolations = scanInterpolations(text, node.commandSpan);
		const isGlobal = node.args.some(
			(arg) => arg.kind === "flag" && arg.name === "global"
		);
		for (const arg of node.args) {
			if (arg.value.kind === "varDef") {
				arg.value.isGlobal = isGlobal;
			}
		}
		statements.push(node);
		syntaxErrors.push(...node.syntaxErrors);
	}

	return {
		uri: options?.uri ?? "",
		languageId: options?.languageId ?? "webgal",
		text,
		lineStarts,
		nodes,
		statements,
		comments,
		syntaxErrors
	};
};
