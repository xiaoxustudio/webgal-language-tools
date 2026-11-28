import type { Span, WebGalLanguageId } from "../ast/types";

/** 变量值的静态类型；`unknown` 表示静态推不出来（如被调场景的返回值） */
export type VariableValueType = "number" | "boolean" | "string" | "unknown";

export interface VarSymbol {
	name: string;
	span: Span;
	line: number;
	/** 声明该变量的指令（`setVar` / `getUserInput` …），来自语法层的声明指令表 */
	command: string;
	isGlobal: boolean;
	isGetUserInput: boolean;
	inferredType: VariableValueType;
	initText?: string;
	doc?: string;
	statementText: string;
}

export interface LabelSymbol {
	name: string;
	span: Span;
	line: number;
	statementText: string;
}

export type ReferenceKind = "variable" | "label" | "scene";

export type ReferenceSyntax = "interpolation" | "expression" | "literal";

export interface ScriptReference {
	kind: ReferenceKind;
	name: string;
	span: Span;
	line: number;
	command: string;
	fromFlagArgument: boolean;
	syntax: ReferenceSyntax;
	crossFile: boolean;
}

export interface SceneDep {
	fileName: string;
	command: string;
	span: Span;
	line: number;
}

export type SemanticDiagnosticSeverity = "error" | "warning" | "hint";

export type SemanticDiagnosticCode =
	| "undefined-label"
	| "duplicate-label"
	| "undefined-variable"
	| "unknown-scene-file"
	| "unused-variable"
	| "unreachable-label"
	| "unreachable-code"
	| "unknown-command"
	| "unknown-argument"
	| "ignored-continuation";

export interface SemanticDiagnostic {
	code: SemanticDiagnosticCode;
	severity: SemanticDiagnosticSeverity;
	message: string;
	span: Span;
	line: number;
}

export interface ScriptIndex {
	uri: string;
	languageId: WebGalLanguageId;
	variables: Map<string, VarSymbol[]>;
	labels: Map<string, LabelSymbol[]>;
	references: ScriptReference[];
	deps: SceneDep[];
	diagnostics: SemanticDiagnostic[];
}

export const emptyScriptIndex = (
	uri = "",
	languageId: WebGalLanguageId = "webgal"
): ScriptIndex => ({
	uri,
	languageId,
	variables: new Map(),
	labels: new Map(),
	references: [],
	deps: [],
	diagnostics: []
});
