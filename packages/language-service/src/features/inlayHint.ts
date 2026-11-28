import {
	isVariableDeclaringCommand,
	type ScriptIndex,
	type WebGalScript
} from "@webgal/language-core";
import type { IsShowHintMode } from "../host";
import { variableTypeLabel } from "../i18n";

const KIND_TYPE = 1;

export interface InlayHintDescriptor {
	offset: number;
	label: string;
	kind: number;
	paddingLeft: boolean;
	paddingRight: boolean;
}

export interface InlayHintInput {
	script: WebGalScript;
	index: ScriptIndex;
	showHint: IsShowHintMode;
	/** 客户端 locale（LSP `InitializeParams.locale`）；省略时用英语 */
	locale?: string;
}

const anchorOffset = (
	script: WebGalScript,
	line: number,
	span: { start: number; end: number },
	showHint: IsShowHintMode
): number => {
	switch (showHint) {
		case "最前面":
			return script.lineStarts[line] ?? 0;
		case "变量名前":
			return span.start;
		case "最后面": {
			const lineStart = script.lineStarts[line] ?? 0;
			const lineText = script.text.split(/\r?\n/)[line] ?? "";
			return lineStart + lineText.length;
		}
		default:
			return span.end;
	}
};

/**
 * 变量类型提示。
 *
 * **匹配判据是指令，而不是「变量表里碰巧有这条」**：变量符号现在带
 * `command`（来自 binder），这里用语法层的 `VARIABLE_DECLARING_COMMANDS`
 * 判断它是否由「会声明变量的指令」产生。于是：
 * - 新增一条声明指令 → 只改 `variableCommands.ts`，提示自动跟随；
 * - 任何不声明变量的指令（哪怕参数长得像 `name=value`）不会误报。
 *
 * 标签跟随客户端 locale（`: 数字` / `: number`），见 `../i18n`。
 * 配置由调用方按请求传入（`showHint`、`locale` 都来自请求上下文），
 * 本模块不持有任何配置状态。
 */
export const computeInlayHints = (
	input: InlayHintInput
): InlayHintDescriptor[] => {
	const { script, index, showHint, locale } = input;
	if (showHint === "关闭") {
		return [];
	}

	const hints: InlayHintDescriptor[] = [];
	for (const symbols of index.variables.values()) {
		for (const symbol of symbols) {
			if (!isVariableDeclaringCommand(symbol.command)) {
				continue;
			}
			hints.push({
				offset: anchorOffset(
					script,
					symbol.line,
					symbol.span,
					showHint
				),
				label: `: ${variableTypeLabel(symbol.inferredType, locale)}`,
				kind: KIND_TYPE,
				paddingLeft: showHint === "变量名后" || showHint === "最后面",
				paddingRight: showHint === "最前面" || showHint === "变量名前"
			});
		}
	}
	return hints;
};
