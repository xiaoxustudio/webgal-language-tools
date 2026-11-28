import type { VariableValueSource } from "../variableCommands";

export interface Span {
	start: number;
	end: number;
}

export interface TextPosition {
	line: number;
	character: number;
}

export type WebGalLanguageId = "webgal" | "webgal-config";

export const RESOURCE_TYPES = [
	"animation",
	"background",
	"bgm",
	"figure",
	"scene",
	"tex",
	"video",
	"vocal"
] as const;

export type ResourceType = (typeof RESOURCE_TYPES)[number];

export type ValueNodeKind =
	| "literal"
	| "resource"
	| "scene"
	| "labelRef"
	| "labelDef"
	| "varRef"
	| "varDef"
	| "expression"
	| "options"
	| "animation";

interface ValueNodeBase {
	kind: ValueNodeKind;
	text: string;
	span: Span;
	interpolations?: VarRefValue[];
}

export interface LiteralValue extends ValueNodeBase {
	kind: "literal";
	interpolations: VarRefValue[];
}

export interface ResourceValue extends ValueNodeBase {
	kind: "resource";
	path: string;
	resourceType: ResourceType;
}

export interface SceneValue extends ValueNodeBase {
	kind: "scene";
	file: string;
}

export interface LabelRefValue extends ValueNodeBase {
	kind: "labelRef";
	name: string;
}

export interface LabelDefValue extends ValueNodeBase {
	kind: "labelDef";
	name: string;
}

export interface VarRefValue extends ValueNodeBase {
	kind: "varRef";
	name: string;
}

export interface VarDefValue extends ValueNodeBase {
	kind: "varDef";
	name: string;
	nameSpan: Span;
	/** 值从哪来：脚本初始值 / 用户输入 / 被调场景的返回值（见 variableCommands） */
	valueSource: VariableValueSource;
	isGlobal: boolean;
	isGetUserInput: boolean;
	init?: ValueNode;
}

export interface ExpressionValue extends ValueNodeBase {
	kind: "expression";
	source: string;
	references: VarRefValue[];
}

export interface AnimationValue extends ValueNodeBase {
	kind: "animation";
	name: string;
}

export interface ChooseOption {
	text: string;
	textSpan: Span;
	target: SceneValue | LabelRefValue | LiteralValue;
}

export interface OptionsValue extends ValueNodeBase {
	kind: "options";
	items: ChooseOption[];
}

export type ValueNode =
	| LiteralValue
	| ResourceValue
	| SceneValue
	| LabelRefValue
	| LabelDefValue
	| VarRefValue
	| VarDefValue
	| ExpressionValue
	| AnimationValue
	| OptionsValue;

export interface Argument {
	kind: "positional" | "flag";
	span: Span;
	name?: string;
	nameSpan?: Span;
	value: ValueNode;
}

export type SyntaxErrorCode =
	| "unterminated-statement"
	| "unknown-command"
	| "missing-colon"
	| "malformed-setVar"
	| "malformed-choose";

export interface SyntaxError {
	code: SyntaxErrorCode;
	message: string;
	span: Span;
}

export interface BlankStatement {
	kind: "blank";
	line: number;
	span: Span;
	text: string;
}

export interface CommentStatement {
	kind: "comment";
	line: number;
	span: Span;
	text: string;
	content: string;
}

export interface Statement {
	kind: "statement";
	line: number;
	/** 语句覆盖的最后一行（多行语句时大于 `line`） */
	endLine: number;
	span: Span;
	text: string;
	command: string;
	commandSpan: Span;
	commandInterpolations: VarRefValue[];
	hasColon: boolean;
	bodySpan: Span;
	body: string;
	terminatorSpan?: Span;
	args: Argument[];
	syntaxErrors: SyntaxError[];
}

export type WebGalNode = BlankStatement | CommentStatement | Statement;

export interface WebGalScript {
	uri: string;
	languageId: WebGalLanguageId;
	text: string;
	lineStarts: number[];
	nodes: WebGalNode[];
	statements: Statement[];
	comments: CommentStatement[];
	syntaxErrors: SyntaxError[];
}
