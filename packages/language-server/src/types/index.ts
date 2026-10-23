import type {
	Connection,
	Event,
	TextDocumentChangeEvent,
	VirtualCode
} from "@volar/language-server";
import type { DocumentLinkCandidate } from "@webgal/language-core";
import type { WebGalSettings } from "@webgal/language-service";
import type { TextDocument } from "vscode-languageserver-textdocument";
import type { URI } from "vscode-uri";

export type { WebGalSettings };

export interface ClientCapabilities {
	readonly hasConfigurationCapability: boolean;
	readonly hasWorkspaceFolderCapability: boolean;
	readonly hasDiagnosticRelatedInformationCapability: boolean;
}

export type LspFeatureOptions = {
	completion: boolean;
	hover: boolean;
	documentLink: boolean;
	resourceCompletion: boolean;
	diagnostics: boolean;
	foldingRange: boolean;
	definition: boolean;
	formatting: boolean;
	inlayHint: boolean;
	references: boolean;
	rename: boolean;
	semanticTokens: boolean;
	codeAction: boolean;
};

export type StartServerOptions = {
	features?: Partial<LspFeatureOptions>;
};

export type ConnectionDocumentsType = {
	onDidClose: Event<TextDocumentChangeEvent<TextDocument>>;
	get(uri: URI): TextDocument | undefined;
};

export type ConnectionHandler = (
	documents: ConnectionDocumentsType,
	connection: Connection
) => void;

export type WebgalDocumentLinkCandidate = DocumentLinkCandidate;

export type WebgalVirtualCode = VirtualCode & {
	webgalOriginalId?: string;
};
