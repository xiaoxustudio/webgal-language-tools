import type {
	ReferenceKind,
	SemanticDiagnostic,
	SceneDep,
	ScriptIndex
} from "../binder/types";
import { buildScriptIndex } from "../binder/build";
import { parseWebgalScript } from "../parser";
import { findUnusedVariables } from "../analysis/unusedVariables";
import type { Span } from "../ast/types";
import type {
	ProjectDocument,
	ProjectVariableScope,
	SceneCatalogFile,
	WebGalProjectOptions
} from "./types";

export * from "./types";

const EXPRESSION_KEYWORDS = new Set([
	"true",
	"false",
	"null",
	"undefined",
	"NaN",
	"Infinity",
	"and",
	"or",
	"not",
	"in",
	"if",
	"else"
]);

/** 从 uri 取出场景文件名（`file:///.../scene/start.txt` → `start.txt`） */
export const sceneFileNameOf = (uri: string): string => {
	const raw = uri.split(/[\\/]/).pop() ?? "";
	try {
		return decodeURIComponent(raw);
	} catch {
		return raw;
	}
};

export interface ProjectReference {
	uri: string;
	name: string;
	fromOpenDocument: boolean;
	span: Span;
	line: number;
	command: string;
	lineStarts: number[];
	isDeclaration: boolean;
}

const CATALOG_PREFIX = "catalog:";

const definitionsOf = (
	index: ScriptIndex,
	kind: ReferenceKind,
	name: string
): { span: Span; line: number }[] => {
	if (kind === "variable") {
		return (index.variables.get(name) ?? []).map((symbol) => ({
			span: symbol.span,
			line: symbol.line
		}));
	}
	if (kind === "label") {
		return (index.labels.get(name) ?? []).map((symbol) => ({
			span: symbol.span,
			line: symbol.line
		}));
	}
	return [];
};

interface CatalogEntry {
	file: SceneCatalogFile;
	index: ScriptIndex;
	lineStarts: number[];
}

export class WebGalProject {
	private readonly documents = new Map<string, ProjectDocument>();
	private readonly catalog = new Map<string, CatalogEntry>();
	private readonly builtin: Set<string>;
	private catalogReady = false;
	private autoVersion = 0;
	private dependentsCache?: Map<string, ProjectReference[]>;
	private readNamesCache?: Set<string>;

	constructor(options: WebGalProjectOptions = {}) {
		this.builtin = new Set(options.builtinVariables ?? []);
	}

	update(uri: string, text: string, version?: number): ProjectDocument {
		const script = parseWebgalScript(text, { uri, languageId: "webgal" });
		const document: ProjectDocument = {
			uri,
			version: version ?? ++this.autoVersion,
			text,
			script,
			index: buildScriptIndex(script)
		};
		this.documents.set(uri, document);
		this.dependentsCache = undefined;
		this.readNamesCache = undefined;
		return document;
	}

	close(uri: string): void {
		if (this.documents.delete(uri)) {
			this.dependentsCache = undefined;
			this.readNamesCache = undefined;
		}
	}

	get(uri: string): ProjectDocument | undefined {
		return this.documents.get(uri);
	}

	getAllDocuments(): ProjectDocument[] {
		return [...this.documents.values()];
	}

	findBySceneFile(name: string): ProjectDocument | undefined {
		const normalized = name.toLowerCase();
		for (const document of this.documents.values()) {
			if (sceneFileNameOf(document.uri).toLowerCase() === normalized) {
				return document;
			}
		}
		return undefined;
	}

	getDependencies(uri: string): SceneDep[] {
		return this.documents.get(uri)?.index.deps ?? [];
	}

	getDependents(uri: string): ProjectReference[] {
		const name = sceneFileNameOf(uri).toLowerCase();
		const map = (this.dependentsCache ??= this.computeDependents());
		return (map.get(name) ?? []).filter(
			(item) =>
				item.name.toLowerCase() !== name &&
				sceneFileNameOf(item.uri).toLowerCase() !== name
		);
	}

	findReferences(
		kind: ReferenceKind,
		name: string,
		options: { sameFileUri?: string; includeDeclaration?: boolean } = {}
	): ProjectReference[] {
		const result: ProjectReference[] = [];
		const wantDeclarations =
			options.includeDeclaration === true && kind !== "scene";

		const openNames = this.openDocumentNames();

		for (const document of this.documents.values()) {
			if (options.sameFileUri && document.uri !== options.sameFileUri) {
				continue;
			}
			for (const reference of document.index.references) {
				if (reference.kind !== kind || reference.name !== name) {
					continue;
				}
				result.push({
					uri: document.uri,
					name: sceneFileNameOf(document.uri),
					fromOpenDocument: true,
					span: reference.span,
					line: reference.line,
					command: reference.command,
					lineStarts: document.script.lineStarts,
					isDeclaration: false
				});
			}
			if (wantDeclarations) {
				for (const symbol of definitionsOf(
					document.index,
					kind,
					name
				)) {
					result.push({
						uri: document.uri,
						name: sceneFileNameOf(document.uri),
						fromOpenDocument: true,
						span: symbol.span,
						line: symbol.line,
						command: "",
						lineStarts: document.script.lineStarts,
						isDeclaration: true
					});
				}
			}
		}

		for (const [fileName, entry] of this.catalog) {
			if (options.sameFileUri || openNames.has(fileName.toLowerCase())) {
				continue;
			}
			for (const reference of entry.index.references) {
				if (reference.kind !== kind || reference.name !== name) {
					continue;
				}
				result.push({
					uri: entry.file.uri ?? `${CATALOG_PREFIX}${fileName}`,
					name: fileName,
					fromOpenDocument: false,
					span: reference.span,
					line: reference.line,
					command: reference.command,
					lineStarts: entry.lineStarts,
					isDeclaration: false
				});
			}
			if (wantDeclarations) {
				for (const symbol of definitionsOf(entry.index, kind, name)) {
					result.push({
						uri: entry.file.uri ?? `${CATALOG_PREFIX}${fileName}`,
						name: fileName,
						fromOpenDocument: false,
						span: symbol.span,
						line: symbol.line,
						command: "",
						lineStarts: entry.lineStarts,
						isDeclaration: true
					});
				}
			}
		}

		return result;
	}

	private computeDependents(): Map<string, ProjectReference[]> {
		const map = new Map<string, ProjectReference[]>();
		const openNames = this.openDocumentNames();
		const add = (
			dep: SceneDep,
			base: Omit<
				ProjectReference,
				"span" | "line" | "command" | "isDeclaration"
			>
		) => {
			const key = dep.fileName.toLowerCase();
			const bucket = map.get(key) ?? [];
			bucket.push({
				...base,
				span: dep.span,
				line: dep.line,
				command: dep.command,
				isDeclaration: false
			});
			map.set(key, bucket);
		};
		for (const document of this.documents.values()) {
			const name = sceneFileNameOf(document.uri);
			for (const dep of document.index.deps) {
				add(dep, {
					uri: document.uri,
					name,
					fromOpenDocument: true,
					lineStarts: document.script.lineStarts
				});
			}
		}
		for (const [name, entry] of this.catalog) {
			if (openNames.has(name.toLowerCase())) {
				continue;
			}
			for (const dep of entry.index.deps) {
				add(dep, {
					uri: entry.file.uri ?? `${CATALOG_PREFIX}${name}`,
					name,
					fromOpenDocument: false,
					lineStarts: entry.lineStarts
				});
			}
		}
		return map;
	}

	private openDocumentNames(): Set<string> {
		const names = new Set<string>();
		for (const document of this.documents.values()) {
			names.add(sceneFileNameOf(document.uri).toLowerCase());
		}
		return names;
	}

	private collectReadVariableNames(): Set<string> {
		if (this.readNamesCache) {
			return this.readNamesCache;
		}
		const names = new Set<string>();
		const collect = (index: ScriptIndex) => {
			for (const reference of index.references) {
				if (reference.kind === "variable") {
					names.add(reference.name);
				}
			}
		};
		for (const document of this.documents.values()) {
			collect(document.index);
		}
		for (const entry of this.catalog.values()) {
			collect(entry.index);
		}
		this.readNamesCache = names;
		return names;
	}

	setSceneCatalog(files: Iterable<SceneCatalogFile>): void {
		this.catalog.clear();
		for (const file of files) {
			const script = parseWebgalScript(file.text, {
				uri: file.uri ?? `${CATALOG_PREFIX}${file.name}`,
				languageId: "webgal"
			});
			this.catalog.set(file.name, {
				file,
				index: buildScriptIndex(script),
				lineStarts: script.lineStarts
			});
		}
		this.catalogReady = true;
		this.dependentsCache = undefined;
		this.readNamesCache = undefined;
	}

	clearSceneCatalog(): void {
		this.catalog.clear();
		this.catalogReady = false;
		this.dependentsCache = undefined;
		this.readNamesCache = undefined;
	}

	isCatalogReady(): boolean {
		return this.catalogReady;
	}

	hasSceneFile(name: string): boolean {
		if (this.catalog.has(name)) {
			return true;
		}
		return this.findBySceneFile(name) !== undefined;
	}

	getVariableScope(): ProjectVariableScope {
		const names = new Set(this.builtin);
		for (const document of this.documents.values()) {
			for (const name of document.index.variables.keys()) {
				names.add(name);
			}
		}
		for (const entry of this.catalog.values()) {
			for (const name of entry.index.variables.keys()) {
				names.add(name);
			}
		}
		return { names, complete: this.catalogReady };
	}

	getFileDiagnostics(uri: string): SemanticDiagnostic[] {
		return this.documents.get(uri)?.index.diagnostics ?? [];
	}

	getProjectDiagnostics(uri: string): SemanticDiagnostic[] {
		const document = this.documents.get(uri);
		if (!document) {
			return [];
		}
		const diagnostics: SemanticDiagnostic[] = [];
		const references = document.index.references;

		if (this.catalogReady) {
			for (const reference of references) {
				if (reference.kind !== "scene") {
					continue;
				}
				if (this.hasSceneFile(reference.name)) {
					continue;
				}
				diagnostics.push({
					code: "unknown-scene-file",
					severity: "warning",
					message: `未找到场景文件 "${reference.name}"`,
					span: reference.span,
					line: reference.line
				});
			}
		}

		const scope = this.getVariableScope();
		if (scope.complete) {
			for (const reference of references) {
				if (reference.kind !== "variable") {
					continue;
				}
				const name = reference.name;
				if (
					name.length === 0 ||
					name.startsWith("$") ||
					name.includes(".") ||
					EXPRESSION_KEYWORDS.has(name) ||
					scope.names.has(name)
				) {
					continue;
				}
				diagnostics.push({
					code: "undefined-variable",
					severity: "hint",
					message: `变量 "${name}" 未在任何场景中被赋值`,
					span: reference.span,
					line: reference.line
				});
			}

			diagnostics.push(
				...findUnusedVariables({
					variables: document.index.variables,
					readNames: this.collectReadVariableNames()
				})
			);
		}

		return diagnostics.sort((a, b) =>
			a.span.start === b.span.start
				? a.span.end - b.span.end
				: a.span.start - b.span.start
		);
	}
}
