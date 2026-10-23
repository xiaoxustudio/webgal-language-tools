import type {
	ScriptIndex,
	Span,
	WebGalProject,
	WebGalScript
} from "@webgal/language-core";
import { INTERPOLATION_NAME, locateValueAtOffset } from "@webgal/language-core";

export type RenameTargetKind = "variable" | "label";

export interface RenameTarget {
	kind: RenameTargetKind;
	name: string;
	span: Span;
}

export interface RenameEdit {
	uri: string;
	span: Span;
	lineStarts: readonly number[];
}

export type RenameResult =
	{ ok: true; edits: RenameEdit[] } | { ok: false; reason: string };

const unwrapBraces = (text: string, span: Span): Span => {
	if (text[span.start] === "{" && text[span.end - 1] === "}") {
		return { start: span.start + 1, end: span.end - 1 };
	}
	return span;
};

/**
 * 光标下是否有一个可重命名的名字。
 *
 * 命中规则与 `locateValueAtOffset` 一致（最内层优先）：`{hp}` 命中 `varRef`、
 * `setVar:hp=1;` 的 `hp` 命中 `varDef`、`label:start;` / `jumpLabel:start` 命中
 * label 两种节点。落在别处（普通对话、资源文件名、flag 名等）返回 `undefined`。
 */
export const findRenameTarget = (
	script: WebGalScript,
	offset: number
): RenameTarget | undefined => {
	const value = locateValueAtOffset(script, offset)?.value;
	if (!value) {
		return undefined;
	}
	switch (value.kind) {
		case "varRef":
			return {
				kind: "variable",
				name: value.name,
				span: unwrapBraces(script.text, value.span)
			};
		case "varDef":
			return { kind: "variable", name: value.name, span: value.nameSpan };
		case "labelRef":
		case "labelDef":
			return { kind: "label", name: value.name, span: value.span };
		default:
			return undefined;
	}
};

/**
 * 名字合法性。
 *
 * - **变量**必须沿用 core 的插值名规则（`INTERPOLATION_NAME`）：改完的名字
 *   还要能被插值 / 表达式解析器认出来，允许中文与 `a.b` 点路径；
 * - **标签**没有插值那套约束，只挡住必然破坏语法的结构字符。
 *
 * 返回错误信息；合法返回 `undefined`。
 */
export const validateRenameName = (
	kind: RenameTargetKind,
	newName: string
): string | undefined => {
	if (newName.length === 0) {
		return "新名称不能为空";
	}
	if (kind === "variable" && !INTERPOLATION_NAME.test(newName)) {
		return (
			`「${newName}」不是合法的变量名（需以字母 / _ / $ 开头，` +
			`其后为字母 / 数字 / _ / $ / .）`
		);
	}
	if (/[\s{}:;=,"'|]/.test(newName)) {
		return `新名称含有非法字符（空白或 { } : ; = , " ' |）`;
	}
	if (newName.startsWith("-")) {
		return "新名称不能以 - 开头（会与参数 flag 语法冲突）";
	}
	return undefined;
};

/**
 * 计算重命名编辑。
 *
 * 返回的编辑覆盖**全部**命中点（定义 + 引用）；调用方拿到后按 URI 分组即可。
 * 拒绝时给出人话原因，调用方自行决定如何呈现（LSP 本身没有表达「拒绝原因」的通道）。
 */
export const computeRenameEdits = (input: {
	project: WebGalProject;
	uri: string;
	target: RenameTarget;
	newName: string;
	index?: ScriptIndex;
}): RenameResult => {
	const { project, uri, target, newName, index } = input;

	const invalid = validateRenameName(target.kind, newName);
	if (invalid) {
		return { ok: false, reason: invalid };
	}
	if (newName === target.name) {
		return { ok: false, reason: `新名称与原名称相同：${newName}` };
	}
	if (target.kind === "label" && index?.labels.has(newName)) {
		return {
			ok: false,
			reason: `本文件已存在同名标签：${newName}（标签在同一场景内不可重名）`
		};
	}

	const references = project.findReferences(
		target.kind === "variable" ? "variable" : "label",
		target.name,
		{
			includeDeclaration: true,
			...(target.kind === "label" ? { sameFileUri: uri } : {})
		}
	);
	if (references.length === 0) {
		return {
			ok: false,
			reason: `未找到「${target.name}」的任何定义或引用`
		};
	}

	const foreign = references.filter((reference) => reference.uri !== uri);
	if (foreign.length > 0) {
		return {
			ok: false,
			reason:
				`变量「${target.name}」在其它 ${foreign.length} 个场景文件中也有引用，` +
				`当前仅支持所有引用都在本文件内的重命名`
		};
	}

	return {
		ok: true,
		edits: references.map((reference) => {
			const span = reference.isDeclaration
				? reference.span
				: unwrapBraces(
						project.get(reference.uri)?.text ?? "",
						reference.span
					);
			return {
				uri: reference.uri,
				span,
				lineStarts: reference.lineStarts
			};
		})
	};
};
