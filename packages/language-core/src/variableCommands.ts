/**
 * 会「声明变量」的指令 —— 全仓库唯一的数据源。
 *
 * 为什么放在语法层（而不是 `@webgal/language-schema` 的命令表里）：
 * `@webgal/language-core/syntax` 这个出口要求**零依赖**，而解析器必须知道
 * 「变量名写在哪」。命令表在 schema 包里，语法层不能反向依赖它，
 * 所以这条最基础的词法规则落在语法层，由上层复用。
 *
 * 一条表项同时描述两件事：
 * - `site`：变量名出现在脚本的哪里（位置参数本身 / 某个 flag 的值）
 * - `valueSource`：值从哪来（脚本里写死 / 运行时用户输入 / 被调用场景的返回值）
 *
 * 新增一条「会声明变量的指令」只需改这张表：
 * - `parser.ts` 把对应位置解析成 `varDef`
 * - `binder` 产出变量符号（`VarSymbol.command` 记录来源指令）
 * - `diagnostics` 的变量命名规则只作用于位置参数形式
 * - InlayHint 的类型提示自动跟随
 * - `formatter` 的表达式美化只作用于位置参数形式
 */

/** 变量值的来源：脚本里写死的初始值 / 运行时用户输入 / 被调场景的返回值 */
export type VariableValueSource = "script" | "userInput" | "return";

/** 变量名在脚本里的位置 */
export type VariableDeclarationSite =
	{ kind: "positional" } | { kind: "flag"; flag: string };

export interface VariableDeclaringCommand {
	valueSource: VariableValueSource;
	site: VariableDeclarationSite;
}

export const VARIABLE_DECLARING_COMMANDS = Object.freeze({
	/** `setVar:name=init;` —— 位置参数是 `name=init`，初始值来自脚本 */
	setVar: {
		valueSource: "script",
		site: { kind: "positional" }
	},
	/** `getUserInput:name;` —— 位置参数就是变量名，值来自运行时输入 */
	getUserInput: {
		valueSource: "userInput",
		site: { kind: "positional" }
	},
	/** `callScene:file.txt -writeReturnTo=name;` —— 变量名在被调用场景的返回值 flag 里 */
	callScene: {
		valueSource: "return",
		site: { kind: "flag", flag: "writeReturnTo" }
	}
} as const satisfies Record<string, VariableDeclaringCommand>);

/** 查表用的宽松视图（键是 string，避免每次调用都做 keyof 断言） */
const TABLE: Record<string, VariableDeclaringCommand> =
	VARIABLE_DECLARING_COMMANDS;

/** 全部声明指令名（顺序稳定） */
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
