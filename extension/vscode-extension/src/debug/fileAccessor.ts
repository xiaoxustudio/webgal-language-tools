import type { FileAccessor } from "@webgal/language-core";
import { createNodeFileAccessor } from "@webgal/language-core/node";

let accessor: FileAccessor | undefined;

export const getDebugFileAccessor = (): FileAccessor =>
	(accessor ??= createNodeFileAccessor());
