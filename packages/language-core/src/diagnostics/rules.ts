import type { DiagnosticItem, DiagnosticRule, RuleContext } from "./types";
import type { Statement } from "../ast/types";
import { INTERPOLATION_NAME } from "../parser";
import { isPositionalVariableDeclaration } from "../variableCommands";

/**
 * 风格 lint：只保留**能确定是缺陷**的检查，全部基于 AST。
 *
 * 曾经的 `EXTRA_SPACES` / `MISSING_SPACE_AFTER_COLON` 已移除：
 * 官方文档与示例通篇是 `changeBg:bg.png;`，要求冒号后加空格会把
 * 正确写法标成错误（几乎每一行都误报）。
 */

const statementSpan = (statement: Statement) => ({
	offset: statement.span.start,
	length: Math.max(1, statement.span.end - statement.span.start)
});

const missingEndingSemicolonRule: DiagnosticRule = {
	id: "MISSING_ENDING_SEMICOLON",
	label: "缺少结尾分号",
	validate(ctx: RuleContext) {
		const results: DiagnosticItem[] = [];
		for (const statement of ctx.script.statements) {
			if (results.length >= ctx.maxProblems) {
				break;
			}
			if (statement.terminatorSpan) {
				continue;
			}
			const span = statementSpan(statement);
			results.push({
				offset: span.offset,
				length: span.length,
				message: "语句缺少结尾分号 `;`",
				code: this.id
			});
		}
		return results;
	}
};

/** `setVar:1abc=1;` —— 变量名不能以数字开头 */
const varStartsWithNumberRule: DiagnosticRule = {
	id: "VAR_STARTS_WITH_NUMBER",
	label: "变量名以数字开头",
	validate(ctx: RuleContext) {
		const results: DiagnosticItem[] = [];
		for (const statement of ctx.script.statements) {
			if (results.length >= ctx.maxProblems) {
				break;
			}
			const command = statement.command.trim();
			// 只检查「位置参数就是 name=init」的声明形式；
			// flag 形式（callScene -writeReturnTo）没有 name=init 可拆。
			if (
				!isPositionalVariableDeclaration(command) ||
				!statement.hasColon
			) {
				continue;
			}
			const body = statement.body;
			const name = body.split("=")[0]!.trim();
			if (!/^\d/.test(name)) {
				continue;
			}
			results.push({
				offset: statement.bodySpan.start,
				length: name.length,
				message: `变量名 "${name}" 不能以数字开头`,
				code: this.id
			});
		}
		return results;
	}
};

/** `{ name }` 里的空格在引擎里不会被 trim，插值会静默失效 */
const spacesInInterpolationRule: DiagnosticRule = {
	id: "SPACES_IN_INTERPOLATION",
	label: "插值内有空格",
	validate(ctx: RuleContext) {
		const results: DiagnosticItem[] = [];
		const text = ctx.script.text;
		for (const statement of ctx.script.statements) {
			if (results.length >= ctx.maxProblems) {
				break;
			}
			const source = text.slice(statement.span.start, statement.span.end);
			const pattern = /\{([^{}]*)\}/g;
			let match: RegExpExecArray | null;
			while ((match = pattern.exec(source)) !== null) {
				const inner = match[1] ?? "";
				if (!/\S/.test(inner) || !/\s/.test(inner)) {
					continue;
				}
				// `-transform={"x": 500}` 这类 JSON 不是变量插值，别误报
				if (!INTERPOLATION_NAME.test(inner.trim())) {
					continue;
				}
				results.push({
					offset: statement.span.start + match.index,
					length: match[0].length,
					message: `插值 \`${match[0]}\` 的花括号内不要有空格`,
					code: this.id
				});
				if (results.length >= ctx.maxProblems) {
					break;
				}
			}
		}
		return results;
	}
};

export const rules: DiagnosticRule[] = [
	missingEndingSemicolonRule,
	varStartsWithNumberRule,
	spacesInInterpolationRule
];
