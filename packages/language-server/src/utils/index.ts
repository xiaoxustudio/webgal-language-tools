import { setFsAccessor } from "@webgal/language-core";
import {
	buildLineStarts,
	getLineFromOffset,
	locateStatementAtOffset,
	scriptToDocumentLinks,
	scriptToFoldingRanges,
	type ProjectDocument,
	type ScriptIndex,
	type WebGalProject,
	type WebGalScript
} from "@webgal/language-core";
import { ClientMethod } from "@webgal/protocol";
import type {
	Connection,
	FoldingRange,
	Position
} from "@volar/language-server";
import type { LanguageServiceContext } from "@volar/language-service";
import type { CodeInformation, IScriptSnapshot } from "@volar/language-core";
import type { TextDocument } from "vscode-languageserver-textdocument";
import { FoldingRangeKind } from "vscode-languageserver";
import { URI } from "vscode-uri";
import type { WebgalDocumentLinkCandidate } from "@/types";

export function bindCoreFileAccessorToClientVfs(connection: Connection) {
	const isWindows =
		typeof process !== "undefined" &&
		!!process.platform &&
		process.platform === "win32";
	const encoder = new TextEncoder();
	const decoder = new TextDecoder();

	setFsAccessor({
		isWindows,
		readFile: async (path: string): Promise<Uint8Array> => {
			const content = (await connection.sendRequest(
				ClientMethod.vfsReadFile,
				path
			)) as string | null;
			if (content === null) {
				throw new Error("File not found");
			}
			return encoder.encode(content);
		},
		writeFile: async (
			path: string,
			contents: Uint8Array
		): Promise<void> => {
			const content = decoder.decode(contents);
			await connection.sendRequest(ClientMethod.vfsWriteFile, {
				path,
				content
			});
		}
	});
}

export const fullCodeInformation: CodeInformation = {
	completion: true,
	semantic: true,
	navigation: true,
	structure: true,
	format: true,
	verification: true
};

export const getSnapshotText = (snapshot: IScriptSnapshot) =>
	snapshot.getText(0, snapshot.getLength());

export const scriptOfDocument = (
	document: ProjectDocument | undefined
): WebGalScript | undefined => document?.script;

export const indexOfDocument = (
	document: ProjectDocument | undefined
): ScriptIndex | undefined => document?.index;

export const documentLinkCandidatesOfDocument = (
	document: ProjectDocument | undefined
): WebgalDocumentLinkCandidate[] =>
	document ? scriptToDocumentLinks(document.script) : [];

export const foldingRangesOfDocument = (
	document: ProjectDocument | undefined
): FoldingRange[] =>
	document
		? scriptToFoldingRanges(document.script).map((range) => ({
				...range,
				kind: FoldingRangeKind.Region
			}))
		: [];

export const commandTypeOfLine = (line: string) => {
	const colon = line.indexOf(":");
	return line.substring(0, colon !== -1 ? colon : line.indexOf(";"));
};

export const commandTypeAtOffset = (
	script: WebGalScript | undefined,
	text: string,
	offset: number
): string => {
	if (!script) {
		const line = getLineFromOffset(buildLineStarts(text), offset);
		return commandTypeOfLine(text.split(/\r?\n/)[line] ?? "");
	}
	return locateStatementAtOffset(script, offset)?.command ?? "";
};

const getSourceUri = (
	context: LanguageServiceContext,
	document: TextDocument
): URI => {
	const uri = URI.parse(document.uri);
	const decoded = context.decodeEmbeddedDocumentUri?.(uri);
	return decoded ? decoded[0] : uri;
};

const getSourceDocument = (
	context: LanguageServiceContext,
	document: TextDocument,
	project: WebGalProject
): ProjectDocument | undefined =>
	project.get(getSourceUri(context, document).toString());

export const getWebgalDocumentLinkCandidates = (
	context: LanguageServiceContext,
	document: TextDocument,
	project: WebGalProject
): WebgalDocumentLinkCandidate[] =>
	documentLinkCandidatesOfDocument(
		getSourceDocument(context, document, project)
	);

export const getWebgalFoldingRanges = (
	context: LanguageServiceContext,
	document: TextDocument,
	project: WebGalProject
): FoldingRange[] =>
	foldingRangesOfDocument(getSourceDocument(context, document, project));

export const getWebgalScript = (
	context: LanguageServiceContext,
	document: TextDocument,
	project: WebGalProject
): WebGalScript | undefined =>
	scriptOfDocument(getSourceDocument(context, document, project));

export const getWebgalIndex = (
	context: LanguageServiceContext,
	document: TextDocument,
	project: WebGalProject
): ScriptIndex | undefined =>
	indexOfDocument(getSourceDocument(context, document, project));

export const getCommandTypeAtPosition = (
	context: LanguageServiceContext,
	document: TextDocument,
	position: Position,
	project: WebGalProject
): string =>
	commandTypeAtOffset(
		getWebgalScript(context, document, project),
		document.getText(),
		document.offsetAt(position)
	);

export const getWebgalSourceUriString = (
	context: LanguageServiceContext,
	document: TextDocument
): string => {
	return getSourceUri(context, document).toString();
};

export const getWebgalVirtualCodeText = (
	context: LanguageServiceContext,
	document: TextDocument
): string => {
	const uri = URI.parse(document.uri);
	const script = context.language.scripts.get(uri);
	const snapshot = script?.snapshot;
	if (snapshot) {
		return snapshot.getText(0, snapshot.getLength());
	}
	return document.getText();
};
