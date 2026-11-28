import type {
	Argument,
	Statement,
	ValueNode,
	WebGalNode,
	WebGalScript
} from "../ast/types";
import { scanInterpolations } from "../parser";
import { analyzeReachability } from "../analysis/reachability";
import { analyzeCommandUsage } from "../analysis/commandUsage";
import type { VariableValueSource } from "../variableCommands";
import type {
	LabelSymbol,
	SceneDep,
	ScriptIndex,
	ScriptReference,
	SemanticDiagnostic,
	VarSymbol,
	VariableValueType
} from "./types";

/**
 * 从 AST 构建 `ScriptIndex`。
 *
 * 与 `analyze.ts` 里那批「一个 feature 一个派生函数」不同，这里是**一次遍历**把
 * 符号、引用、依赖、诊断全部产出，feature 各取所需：definition 查符号表、
 * references/rename 查引用表、依赖图查 deps、诊断查 diagnostics。
 */

/**
 * 按「值来源 + 初始值原文」推断类型。
 *
 * - `userInput`：运行时输入，恒为字符串
 * - `return`：被调场景的返回值，静态不可知 → `unknown`
 * - `script`：只看字面量；表达式（`a + 1`）也按字符串处理（历史行为）
 */
export const inferVariableType = (
	initText: string | undefined,
	source: VariableValueSource = "script"
): VariableValueType => {
	if (source === "userInput") {
		return "string";
	}
	if (source === "return") {
		return "unknown";
	}
	if (initText === undefined) {
		return "string";
	}
	const trimmed = initText.trim();
	if (/^-?\d+(\.\d+)?$/.test(trimmed)) {
		return "number";
	}
	if (/^(true|false)$/i.test(trimmed)) {
		return "boolean";
	}
	return "string";
};

/**
 * 向上收集紧邻的注释行作为文档注释。
 *
 * 注释行之间允许空行；遇到任何语句即停止。
 */
export const collectDocComment = (
	nodes: WebGalNode[],
	index: number
): string => {
	const desc: string[] = [];
	for (let i = index - 1; i >= 0; i--) {
		const node = nodes[i]!;
		if (node.kind === "comment") {
			desc.unshift(node.content);
		} else if (node.kind === "blank") {
			continue;
		} else {
			break;
		}
	}
	return desc.join("\n");
};

const isExpressionContext = (statement: Statement, arg: Argument): boolean =>
	(arg.kind === "flag" && arg.name === "when") ||
	(arg.kind === "positional" && statement.command === "if");

const pushInto = <T>(map: Map<string, T[]>, key: string, item: T): void => {
	const bucket = map.get(key);
	if (bucket) {
		bucket.push(item);
	} else {
		map.set(key, [item]);
	}
};

interface CollectContext {
	statement: Statement;
	line: number;
	command: string;
	fromFlagArgument: boolean;
	references: ScriptReference[];
	deps: SceneDep[];
}

const pushReference = (
	ctx: CollectContext,
	reference: Omit<ScriptReference, "line" | "command" | "fromFlagArgument">
) => {
	ctx.references.push({
		...reference,
		line: ctx.line,
		command: ctx.command,
		fromFlagArgument: ctx.fromFlagArgument
	});
};

const pushVarReference = (
	ctx: CollectContext,
	name: string,
	span: ScriptReference["span"],
	syntax: ScriptReference["syntax"]
) => {
	if (name.length === 0) {
		return;
	}
	pushReference(ctx, {
		kind: "variable",
		name,
		span,
		syntax,
		crossFile: true
	});
};

const pushSceneReference = (
	ctx: CollectContext,
	fileName: string,
	span: ScriptReference["span"]
) => {
	pushReference(ctx, {
		kind: "scene",
		name: fileName,
		span,
		syntax: "literal",
		crossFile: true
	});
	ctx.deps.push({
		fileName,
		command: ctx.command,
		span,
		line: ctx.line
	});
};

const collectOptionsReferences = (
	ctx: CollectContext,
	value: Extract<ValueNode, { kind: "options" }>,
	text: string
) => {
	for (const item of value.items) {
		for (const interpolation of [
			...scanInterpolations(text, item.textSpan),
			...scanInterpolations(text, item.target.span)
		]) {
			pushVarReference(
				ctx,
				interpolation.name,
				interpolation.span,
				"interpolation"
			);
		}
		if (item.target.kind === "scene") {
			pushSceneReference(ctx, item.target.file, item.target.span);
		} else if (item.target.kind === "labelRef") {
			pushReference(ctx, {
				kind: "label",
				name: item.target.name,
				span: item.target.span,
				syntax: "literal",
				crossFile: false
			});
		}
	}
};

const collectValueReferences = (
	ctx: CollectContext,
	arg: Argument,
	value: ValueNode,
	text: string
) => {
	for (const interpolation of value.interpolations ?? []) {
		pushVarReference(
			ctx,
			interpolation.name,
			interpolation.span,
			"interpolation"
		);
	}

	switch (value.kind) {
		case "varRef":
			pushVarReference(ctx, value.name, value.span, "interpolation");
			break;
		case "labelRef":
			pushReference(ctx, {
				kind: "label",
				name: value.name,
				span: value.span,
				syntax: "literal",
				crossFile: false
			});
			break;
		case "scene":
			if (
				arg.kind === "flag" ||
				ctx.command === "callScene" ||
				ctx.command === "changeScene"
			) {
				pushSceneReference(ctx, value.file, value.span);
			}
			break;
		case "expression":
			if (isExpressionContext(ctx.statement, arg)) {
				for (const reference of value.references) {
					pushVarReference(
						ctx,
						reference.name,
						reference.span,
						"expression"
					);
				}
			}
			break;
		case "options":
			collectOptionsReferences(ctx, value, text);
			break;
		case "varDef":
			if (value.init) {
				collectValueReferences(ctx, arg, value.init, text);
			}
			break;
		default:
			break;
	}
};

const buildDiagnostics = (
	labels: Map<string, LabelSymbol[]>,
	references: ScriptReference[]
): SemanticDiagnostic[] => {
	const diagnostics: SemanticDiagnostic[] = [];

	for (const [name, symbols] of labels) {
		if (symbols.length < 2) {
			continue;
		}
		for (const symbol of symbols.slice(1)) {
			diagnostics.push({
				code: "duplicate-label",
				severity: "warning",
				message: `标签 "${name}" 在同一场景中被重复定义，跳转只会命中第一个`,
				span: symbol.span,
				line: symbol.line
			});
		}
	}

	for (const reference of references) {
		if (reference.kind !== "label" || labels.has(reference.name)) {
			continue;
		}
		diagnostics.push({
			code: "undefined-label",
			severity: "error",
			message: `未找到标签 "${reference.name}"`,
			span: reference.span,
			line: reference.line
		});
	}

	return diagnostics;
};

export const buildScriptIndex = (script: WebGalScript): ScriptIndex => {
	const variables = new Map<string, VarSymbol[]>();
	const labels = new Map<string, LabelSymbol[]>();
	const references: ScriptReference[] = [];
	const deps: SceneDep[] = [];

	const nodeIndexes = new Map<WebGalNode, number>();
	for (let i = 0; i < script.nodes.length; i++) {
		nodeIndexes.set(script.nodes[i]!, i);
	}

	for (const statement of script.statements) {
		const line = statement.line;
		const command = statement.command;
		const doc = collectDocComment(
			script.nodes,
			nodeIndexes.get(statement) ?? 0
		);

		for (const interpolation of statement.commandInterpolations) {
			pushVarReference(
				{
					statement,
					line,
					command,
					fromFlagArgument: false,
					references,
					deps
				},
				interpolation.name,
				interpolation.span,
				"interpolation"
			);
		}

		for (const arg of statement.args) {
			const ctx: CollectContext = {
				statement,
				line,
				command,
				fromFlagArgument: arg.kind === "flag",
				references,
				deps
			};

			const value = arg.value;
			if (value.kind === "varDef") {
				// 变量声明可能来自位置参数（setVar / getUserInput），
				// 也可能来自 flag（callScene -writeReturnTo）—— 两种都收。
				pushInto(variables, value.name, {
					name: value.name,
					span: value.nameSpan,
					line,
					command,
					isGlobal: value.isGlobal,
					isGetUserInput: value.isGetUserInput,
					inferredType: inferVariableType(
						value.init?.text,
						value.valueSource
					),
					initText: value.init?.text,
					doc,
					statementText: statement.text
				});
			} else if (value.kind === "labelDef") {
				pushInto(labels, value.name, {
					name: value.name,
					span: value.span,
					line,
					statementText: statement.text
				});
			}

			collectValueReferences(ctx, arg, value, script.text);
		}
	}

	return {
		uri: script.uri,
		languageId: script.languageId,
		variables,
		labels,
		references,
		deps,
		diagnostics: [
			...buildDiagnostics(labels, references),
			...analyzeReachability(script),
			...analyzeCommandUsage(script)
		].sort((a, b) =>
			a.span.start === b.span.start
				? a.span.end - b.span.end
				: a.span.start - b.span.start
		)
	};
};
