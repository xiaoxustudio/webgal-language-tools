import type { SemanticDiagnostic } from "../binder/types";
import type { Statement, WebGalScript } from "../ast/types";
import { offsetToPosition } from "../ast/position";
import {
	argsMap,
	globalArgs,
	isKnownCommand,
	knownCommandNames,
	WebGALKeywords
} from "@webgal/language-schema";

/**
 * 指令用法诊断：拼错命令名、拼错参数名、以及「分号之后的续行不会执行」。
 *
 * 设计约束（WebGAL 的语法本身就是宽松的）：
 * - **任何**无法识别的命令都会退化成对话，所以不能对「未知命令」一律报错，
 *   否则每一句 `角色A:你好;` 都会被标红。这里只报「看起来像某个已知命令」的写法：
 *   大小写不一致，或与已知命令只差 1 个字符且长度 ≥ 5。
 * - 同理，参数只报「像是某个已声明参数的拼写错误」，完全未知的参数交给引擎忽略。
 * - `say` 不检查参数：`-hold` 这类引擎接受但文档未收录的写法仍在使用。
 */

const ASCII_IDENT = /^[A-Za-z_$][A-Za-z0-9_$]*$/;

const GLOBAL_ARG_NAMES = new Set<string>(
	globalArgs.map((arg) => String(arg.label))
);

/**
 * 任何命令上声明过的参数都算「引擎认识」。
 *
 * 例如 `changeFigure -center`（引擎接受但文档未收录）离 `-enter` 只差一个字符，
 * 只看单条命令的参数表会把它误判成拼写错误。真正的拼写错误（如 `-duraton`）
 * 不会出现在任何命令的参数表里。
 */
const KNOWN_ARG_NAMES = new Set<string>(
	Object.values(argsMap).map((arg) => String(arg.label))
);

/** 编辑距离 ≤ limit 的判定（早退，避免整表 O(n·m) 的开销） */
const withinDistance = (a: string, b: string, limit: number): boolean => {
	if (Math.abs(a.length - b.length) > limit) {
		return false;
	}
	const previous = new Array<number>(b.length + 1);
	const current = new Array<number>(b.length + 1);
	for (let j = 0; j <= b.length; j++) {
		previous[j] = j;
	}
	for (let i = 1; i <= a.length; i++) {
		current[0] = i;
		let rowMin = current[0]!;
		for (let j = 1; j <= b.length; j++) {
			const cost = a[i - 1] === b[j - 1] ? 0 : 1;
			current[j] = Math.min(
				previous[j]! + 1,
				current[j - 1]! + 1,
				previous[j - 1]! + cost
			);
			rowMin = Math.min(rowMin, current[j]!);
		}
		if (rowMin > limit) {
			return false;
		}
		for (let j = 0; j <= b.length; j++) {
			previous[j] = current[j]!;
		}
	}
	return previous[b.length]! <= limit;
};

const nearestByName = (
	name: string,
	candidates: readonly string[],
	limit: number
): string | undefined => {
	const lowered = name.toLowerCase();
	let best: string | undefined;
	for (const candidate of candidates) {
		if (candidate.toLowerCase() === lowered) {
			return candidate;
		}
		if (withinDistance(lowered, candidate.toLowerCase(), limit)) {
			if (best === undefined || candidate.length < best.length) {
				best = candidate;
			}
		}
	}
	return best;
};

const declaredArgsOf = (command: string): Set<string> | undefined => {
	const config = WebGALKeywords[command as keyof typeof WebGALKeywords];
	if (!config) {
		return undefined;
	}
	return new Set(config.args.map((arg) => String(arg.label)));
};

/**
 * 命令名的纠正建议：大小写不一致，或与某个已知命令只差 1 个字符。
 *
 * quick fix 与诊断共用同一套判断，避免「提示说 A、快捷键修成 B」。
 */
export const suggestCommandName = (name: string): string | undefined => {
	const raw = name.trim();
	if (raw.length === 0 || isKnownCommand(raw) || !ASCII_IDENT.test(raw)) {
		return undefined;
	}
	const lower = raw.toLowerCase();
	for (const known of knownCommandNames) {
		if (known.toLowerCase() === lower && known !== raw) {
			return known;
		}
	}
	if (raw.length < 5) {
		return undefined;
	}
	const nearest = nearestByName(raw, knownCommandNames, 1);
	return nearest === raw ? undefined : nearest;
};

/** 参数名的纠正建议（只认「差一个字符」或大小写不同） */
export const suggestArgumentName = (
	command: string,
	name: string
): string | undefined => {
	const declared = declaredArgsOf(command.trim());
	if (!declared) {
		return undefined;
	}
	const nearest = nearestByName(name, [...declared], 1);
	return nearest === name ? undefined : nearest;
};

const sameLine = (script: WebGalScript, offset: number): number =>
	offsetToPosition(script.lineStarts, offset).line;

export const analyzeCommandUsage = (
	script: WebGalScript
): SemanticDiagnostic[] => {
	const diagnostics: SemanticDiagnostic[] = [];
	const caseInsensitive = new Map<string, string>();
	for (const name of knownCommandNames) {
		caseInsensitive.set(name.toLowerCase(), name);
	}

	for (const statement of script.statements) {
		collectCommandDiagnostics(statement, caseInsensitive, diagnostics);
		collectArgumentDiagnostics(statement, diagnostics);
		collectIgnoredContinuation(script, statement, diagnostics);
	}

	return diagnostics;
};

const collectCommandDiagnostics = (
	statement: Statement,
	caseInsensitive: Map<string, string>,
	diagnostics: SemanticDiagnostic[]
): void => {
	const raw = statement.command.trim();
	if (raw.length === 0 || !statement.hasColon) {
		return;
	}
	if (isKnownCommand(raw)) {
		return;
	}
	// 中文说话人、带空格的句子名等都不是「命令拼写错误」
	if (!ASCII_IDENT.test(raw)) {
		return;
	}

	const suggestion = suggestCommandName(raw);
	if (suggestion === undefined) {
		return;
	}
	const lower = raw.toLowerCase();
	const sameCaseInsensitive =
		caseInsensitive.get(lower) === suggestion && suggestion !== raw;
	diagnostics.push({
		code: "unknown-command",
		severity: "warning",
		message: sameCaseInsensitive
			? `指令名大小写有误，应为 "${suggestion}"`
			: `未知指令 "${raw}"，是否想写 "${suggestion}"？`,
		span: statement.commandSpan,
		line: statement.line
	});
};

const collectArgumentDiagnostics = (
	statement: Statement,
	diagnostics: SemanticDiagnostic[]
): void => {
	const command = statement.command.trim();
	const declared = declaredArgsOf(command);
	// 无文档命令（if / chooseLabel / setFilter）与 say 不做参数检查
	if (declared === undefined || command === "say") {
		return;
	}
	for (const arg of statement.args) {
		if (arg.kind !== "flag") {
			continue;
		}
		const name = arg.name ?? "";
		if (
			name.length === 0 ||
			declared.has(name) ||
			GLOBAL_ARG_NAMES.has(name) ||
			KNOWN_ARG_NAMES.has(name)
		) {
			continue;
		}
		// 只报「疑似拼错」：与已声明参数只差一个字符，或只是大小写不同
		const nearest = suggestArgumentName(command, name);
		if (nearest === undefined) {
			continue;
		}
		diagnostics.push({
			code: "unknown-argument",
			severity: "hint",
			message: `指令 ${command} 没有参数 -${name}，是否想写 -${nearest}？`,
			span: arg.nameSpan ?? arg.span,
			line: statement.line
		});
	}
};

const collectIgnoredContinuation = (
	script: WebGalScript,
	statement: Statement,
	diagnostics: SemanticDiagnostic[]
): void => {
	if (!statement.terminatorSpan || statement.endLine <= statement.line) {
		return;
	}
	if (sameLine(script, statement.terminatorSpan.start) >= statement.endLine) {
		return;
	}
	const trailing = script.text
		.slice(statement.terminatorSpan.end, statement.span.end)
		.trim();
	if (!trailing.startsWith("-") && !trailing.startsWith("|")) {
		return;
	}
	diagnostics.push({
		code: "ignored-continuation",
		severity: "warning",
		message: "分号之后的续行不会被执行（引擎把它当作行内注释）",
		span: {
			start: statement.terminatorSpan.end,
			end: statement.span.end
		},
		line: statement.endLine
	});
};
