import type { FileAccessor } from "@webgal/language-core";
import { createNodeFileAccessor } from "@webgal/language-core/node";

/**
 * 调试会话用的 `FileAccessor` 实例。
 *
 * 历史上这个单例住在 `@webgal/language-core` 里（`fsAccessor` +
 * `setFsAccessor` 一对模块级可变绑定），但 core 内部从来没读过它 ——
 * 唯一消费者就是这里的调试会话。于是它其实是调试器的状态，
 * 只是寄存在一个发布出去的包里。现在实例归调试器自己所有，
 * `DebugSession` 通过构造函数显式拿到它（本来就是这么用的）。
 */
let accessor: FileAccessor | undefined;

export const getDebugFileAccessor = (): FileAccessor =>
	(accessor ??= createNodeFileAccessor());
