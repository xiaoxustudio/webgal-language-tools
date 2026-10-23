import * as expressions from "angular-expressions";
import type { FileAccessor } from "./types";

export const source = "WebGal Script";
export const SCHEME = "webgal-virtual-doc";

export const createUnboundFileAccessor = (): FileAccessor => ({
	isWindows: false,
	async readFile(path: string): Promise<Uint8Array> {
		throw new Error(
			`WebGal：尚未注入文件访问器，无法读取 ${path}` +
				`（Node 宿主请先 setFsAccessor(createNodeFileAccessor())）`
		);
	},
	async writeFile(path: string): Promise<void> {
		throw new Error(
			`WebGal：尚未注入文件访问器，无法写入 ${path}` +
				`（Node 宿主请先 setFsAccessor(createNodeFileAccessor())）`
		);
	}
});

export let fsAccessor: FileAccessor = createUnboundFileAccessor();

export const setFsAccessor = (accessor: FileAccessor) => {
	fsAccessor = accessor;
};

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
