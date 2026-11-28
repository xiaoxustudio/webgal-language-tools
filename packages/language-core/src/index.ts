import * as expressions from "angular-expressions";

export const source = "WebGal Script";
export const SCHEME = "webgal-virtual-doc";

/**
 * 解析 `$变量` 表达式的执行器入口。
 *
 * 需要读盘的调用方自行创建 `FileAccessor` 实例并显式传入
 * （Node 实现见 `@webgal/language-core/node`）；core 不持有全局访问器。
 */
export const runCode = (text: string, ops?: expressions.CompileFuncOptions) => {
	return expressions.compile(text, ops);
};

export * from "./types";
export * from "./formatter";
export * from "./diagnostics";
export * from "./path";
export * from "./schema";
export * from "./ast/types";
export * from "./ast/position";
export * from "./ast/locate";
export * from "./lexer";
export * from "./text";
export * from "./parser";
export * from "./binder";
export * from "./project";
export * from "./analyze";
export * from "./analysis/reachability";
export * from "./analysis/unusedVariables";
export * from "./analysis/commandUsage";
export * from "./variableCommands";
