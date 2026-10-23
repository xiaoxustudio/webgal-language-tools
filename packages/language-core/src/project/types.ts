import type { WebGalScript } from "../ast/types";
import type { ScriptIndex } from "../binder/types";

export interface ProjectDocument {
	uri: string;
	version: number;
	text: string;
	script: WebGalScript;
	index: ScriptIndex;
}

export interface SceneCatalogFile {
	name: string;
	text: string;
	uri?: string;
}

export interface ProjectVariableScope {
	names: ReadonlySet<string>;
	complete: boolean;
}

export interface WebGalProjectOptions {
	builtinVariables?: Iterable<string>;
}
