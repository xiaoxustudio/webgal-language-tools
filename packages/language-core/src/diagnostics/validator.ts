import type { DiagnosticItem } from "./types";
import { rules } from "./rules";
import type { WebGalScript } from "../ast/types";
import { parseWebgalScript } from "../parser";

/**
 * 对已解析脚本跑一遍风格规则。
 *
 * 与 `validateText` 的区别：多行语句的「缺分号」不会误报——语句本身带着
 * `terminatorSpan`，不需要再按行猜。
 */
export function validateScript(
	script: WebGalScript,
	maxProblems: number
): DiagnosticItem[] {
	const results: DiagnosticItem[] = [];
	for (const rule of rules) {
		if (results.length >= maxProblems) {
			break;
		}
		results.push(...rule.validate({ script, maxProblems }));
	}
	return results.slice(0, maxProblems);
}

/** 文本入口：内部按脚本解析后再校验 */
export function validateText(
	text: string,
	maxProblems: number
): DiagnosticItem[] {
	return validateScript(parseWebgalScript(text), maxProblems);
}
