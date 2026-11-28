import type { FileAccessor } from "@webgal/language-core";
import { createNodeFileAccessor } from "@webgal/language-core/node";

/**
 * 调试会话用的 `FileAccessor` 实例。
 *
 * 调试器是 core 之外唯一需要直读磁盘的消费者，所以实例归这里所有，
 * 由 `DebugSession` 通过构造函数显式接收（它本来就要求显式传入）。
 */
let accessor: FileAccessor | undefined;

export const getDebugFileAccessor = (): FileAccessor =>
	(accessor ??= createNodeFileAccessor());
