import type { ScriptIndex, Span, WebGalScript } from "@webgal/language-core";
import { locateValueAtOffset } from "@webgal/language-core";

export interface DefinitionTarget {
	span: Span;
	selectionSpan: Span;
}

export interface DefinitionResult {
	originSpan: Span;
	targets: DefinitionTarget[];
}

/**
 * 光标处是否有可跳转的定义。
 *
 * 命中规则与 `locateValueAtOffset` 一致（最内层优先）：`{hp}` 命中 `varRef`、
 * `setVar:hp=1;` 的 `hp` 命中 `varDef`、`label:start;` / `jumpLabel:start` 命中
 * 两种 label 节点。落在别处（普通对话、资源文件名、命令名）返回 `undefined`。
 */
export const findDefinitionsAt = (
	script: WebGalScript,
	index: ScriptIndex,
	offset: number
): DefinitionResult | undefined => {
	const located = locateValueAtOffset(script, offset);
	if (!located) {
		return undefined;
	}
	const { value } = located;
	let targets: DefinitionTarget[] | undefined;
	switch (value.kind) {
		case "labelRef":
		case "labelDef":
			targets = (index.labels.get(value.name) ?? []).map((symbol) => ({
				span: symbol.span,
				selectionSpan: symbol.span
			}));
			break;
		case "varRef":
		case "varDef":
			targets = (index.variables.get(value.name) ?? []).map((symbol) => ({
				span: symbol.span,
				selectionSpan: symbol.span
			}));
			break;
		default:
			targets = [];
	}
	if (targets.length === 0) {
		return { originSpan: value.span, targets };
	}
	return { originSpan: value.span, targets };
};
