export type VariableValueSource = "script" | "userInput" | "return";

export type VariableDeclarationSite =
	{ kind: "positional" } | { kind: "flag"; flag: string };

export interface VariableDeclaringCommand {
	valueSource: VariableValueSource;
	site: VariableDeclarationSite;
}

export const VARIABLE_DECLARING_COMMANDS = Object.freeze({
	setVar: {
		valueSource: "script",
		site: { kind: "positional" }
	},
	getUserInput: {
		valueSource: "userInput",
		site: { kind: "positional" }
	},
	callScene: {
		valueSource: "return",
		site: { kind: "flag", flag: "writeReturnTo" }
	}
} as const satisfies Record<string, VariableDeclaringCommand>);

const TABLE: Record<string, VariableDeclaringCommand> =
	VARIABLE_DECLARING_COMMANDS;

export const VARIABLE_DECLARING_COMMAND_NAMES: readonly string[] =
	Object.freeze(Object.keys(VARIABLE_DECLARING_COMMANDS));

const DECLARING = new Set(VARIABLE_DECLARING_COMMAND_NAMES);

/** `command` 是否会在某处声明变量（容忍首尾空白） */
export const isVariableDeclaringCommand = (command: string): boolean =>
	DECLARING.has(command.trim());

/** 取变量值来源；非声明指令返回 `undefined` */
export const variableValueSourceOf = (
	command: string
): VariableValueSource | undefined => TABLE[command.trim()]?.valueSource;

/** 取变量名的位置；非声明指令返回 `undefined` */
export const declarationSiteOf = (
	command: string
): VariableDeclarationSite | undefined => TABLE[command.trim()]?.site;

/**
 * 变量名是否由**位置参数**声明。
 *
 * 解析器据此决定「位置参数要不要按 `name=init` 解析」——
 * 不能用 `isVariableDeclaringCommand`：`callScene` 的变量在 flag 里，
 * 它的位置参数是场景文件名，按 varDef 解析会把场景解析坏。
 */
export const isPositionalVariableDeclaration = (command: string): boolean =>
	declarationSiteOf(command)?.kind === "positional";

/** 该指令用哪个 flag 声明变量；不是 flag 形式则 `undefined` */
export const declaringFlagOf = (command: string): string | undefined => {
	const site = declarationSiteOf(command);
	return site?.kind === "flag" ? site.flag : undefined;
};

/**
 * 位置参数是否是 `name=init` 形式（初始值写在脚本里）。
 *
 * 格式化器据此决定要不要美化 `=` 右侧的表达式。注意**不能**只看
 * `isPositionalVariableDeclaration`：`getUserInput:name -title=x;` 的位置参数
 * 没有 `=`，行内出现的 `=` 全是 flag 的（`-title=`），按表达式美化会把
 * `-title=x` 拆成 `- title = x`，直接改坏语句。
 */
export const hasScriptInitializer = (command: string): boolean => {
	const entry = TABLE[command.trim()];
	return entry?.site.kind === "positional" && entry.valueSource === "script";
};
