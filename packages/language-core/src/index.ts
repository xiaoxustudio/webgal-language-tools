import * as expressions from "angular-expressions";

export const source = "WebGal Script";
export const SCHEME = "webgal-virtual-doc";

/**
 * 解析 `$变量` 表达式的执行器入口。
 *
 * 注意：core 不再持有可变的全局文件访问器（`fsAccessor`）。
 * 需要读盘的调用方（例如 VSCode 调试器）自行创建 `FileAccessor` 实例
 * 并显式传入；Node 实现见 `@webgal/language-core/node`。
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
