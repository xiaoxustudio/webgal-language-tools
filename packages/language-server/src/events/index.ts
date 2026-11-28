import type {
	Connection,
	CompletionList,
	DefinitionLink,
	Diagnostic,
	DocumentLink,
	FoldingRange,
	Hover,
	InlayHint,
	Location,
	Position,
	Range,
	ReferenceContext,
	SemanticTokensLegend,
	WorkspaceEdit,
	LanguageServicePlugin
} from "@volar/language-server";
import type { ConnectionDocumentsType } from "@/types";
import type { TextDocument } from "vscode-languageserver-textdocument";
import { WebGalProject } from "@webgal/language-core";
import {
	SEMANTIC_TOKEN_MODIFIERS,
	SEMANTIC_TOKEN_TYPES
} from "@webgal/language-service";
import {
	getCommandTypeAtPosition,
	getWebgalDocumentLinkCandidates,
	getWebgalFoldingRanges,
	getWebgalIndex,
	getWebgalScript,
	getWebgalSourceUriString,
	getWebgalVirtualCodeText
} from "@/utils";

import onDid from "./onDid";
import onInitialized from "./onInitialized";
import onDocumentFormattingConnection from "./onDocumentFormattingConnection";
import onCompletion from "./onCompletion";
import onDefinition from "./onDefinition";
import onDocumentLinks from "./onDocumentLinks";
import onHover from "./onHover";
import onInlayHint from "./onInlayHint";
import onCodeActions from "./onCodeAction";
import onDiagnostics from "./onDiagnostics";
import onReferences from "./onReferences";
import onSemanticTokens from "./onSemanticTokens";
import { prepareRenameAt, renameAt } from "./onRename";
import { createConnectionHost } from "@/server/host";
import { refreshSceneCatalog } from "@/server/sceneCatalog";
import type { LanguageServerSettings } from "../server/setting";

export interface WebgalSession {
	project: WebGalProject;
	/**
	 * 客户端语言（LSP `InitializeParams.locale`，如 `zh-cn` / `en`）。
	 * 在 `initialize` 时写入，供 InlayHint 之类**用户可见文案**做本地化。
	 */
	locale?: string;
	invalidateSceneCatalog(): void;
	ensureSceneCatalog(): Promise<void>;
}

export function createWebgalSession(connection: Connection): WebgalSession {
	const project = new WebGalProject();
	let pending: Promise<void> | undefined;
	return {
		project,
		locale: undefined,
		invalidateSceneCatalog() {
			pending = undefined;
			project.clearSceneCatalog();
		},
		ensureSceneCatalog() {
			pending ??= refreshSceneCatalog(project, connection);
			return pending;
		}
	};
}

export function registerConnectionHandlers(
	documents: ConnectionDocumentsType,
	connection: Connection,
	settings: LanguageServerSettings,
	session: WebgalSession
) {
	const onDidHandler = onDid(settings, session);
	const onInitializedHandler = onInitialized(settings);

	onInitializedHandler(documents, connection);
	onDidHandler(documents, connection);
	onDocumentFormattingConnection(documents, connection);
}

export function createWebgalService(
	connection: Connection,
	settings: LanguageServerSettings,
	session: WebgalSession
): LanguageServicePlugin {
	const featureOptions = settings.getFeatureOptions();
	const host = createConnectionHost(connection);
	const onCompletionHandler = onCompletion(host);
	const onHoverHandler = onHover(host);
	const onDefinitionHandler = onDefinition();
	const onDocumentLinksHandler = onDocumentLinks(host);
	const onDiagnosticsHandler = onDiagnostics();
	const onInlayHintHandler = onInlayHint(() => session.locale);
	const onReferencesHandler = onReferences();
	const onSemanticTokensHandler = onSemanticTokens();
	const onCodeActionHandler = onCodeActions();
	const services: LanguageServicePlugin = {
		name: "webgal-service",
		capabilities: {
			...(featureOptions.completion
				? {
						completionProvider: {
							triggerCharacters: [".", ":", "-", "/"]
						}
					}
				: {}),
			...(featureOptions.hover ? { hoverProvider: true } : {}),
			...(featureOptions.diagnostics
				? {
						diagnosticProvider: {
							interFileDependencies: false,
							workspaceDiagnostics: false
						}
					}
				: {}),
			...(featureOptions.documentLink
				? {
						documentLinkProvider: {
							resolveProvider: true
						}
					}
				: {}),
			...(featureOptions.foldingRange
				? { foldingRangeProvider: true }
				: {}),
			...(featureOptions.definition ? { definitionProvider: true } : {}),
			...(featureOptions.references ? { referencesProvider: true } : {}),
			...(featureOptions.codeAction
				? {
						codeActionProvider: {
							codeActionKinds: ["quickfix"]
						}
					}
				: {}),
			...(featureOptions.inlayHint ? { inlayHintProvider: {} } : {}),
			...(featureOptions.semanticTokens
				? {
						semanticTokensProvider: {
							legend: {
								tokenTypes: [...SEMANTIC_TOKEN_TYPES],
								tokenModifiers: [...SEMANTIC_TOKEN_MODIFIERS]
							}
						}
					}
				: {})
		},
		create(context) {
			const getVirtualCodeText = (document: TextDocument) =>
				getWebgalVirtualCodeText(context, document);
			const getScript = (document: TextDocument) =>
				getWebgalScript(context, document, session.project);
			const getIndex = (document: TextDocument) =>
				getWebgalIndex(context, document, session.project);
			const getCommandTypeAt = (
				document: TextDocument,
				position: Position
			) =>
				getCommandTypeAtPosition(
					context,
					document,
					position,
					session.project
				);
			const getSourceUriString = (document: TextDocument) =>
				getWebgalSourceUriString(context, document);
			const getDocumentLinkCandidates = (document: TextDocument) =>
				getWebgalDocumentLinkCandidates(
					context,
					document,
					session.project
				);
			const getFoldingRanges = (document: TextDocument) =>
				getWebgalFoldingRanges(context, document, session.project);
			return {
				...(featureOptions.completion
					? {
							async provideCompletionItems(
								document: TextDocument,
								position: Position
							): Promise<CompletionList> {
								return {
									isIncomplete: true,
									items: await onCompletionHandler(
										document,
										position,
										getIndex(document),
										getScript(document),
										getSourceUriString(document),
										featureOptions.resourceCompletion
									)
								};
							}
						}
					: {}),
				...(featureOptions.hover
					? {
							async provideHover(
								document: TextDocument,
								position: Position
							): Promise<Hover> {
								return onHoverHandler(
									document,
									position,
									getIndex(document),
									getScript(document),
									getCommandTypeAt(document, position),
									getSourceUriString(document),
									getDocumentLinkCandidates(document),
									settings.snapshot
								);
							}
						}
					: {}),
				...(featureOptions.definition
					? {
							provideDefinition(
								document: TextDocument,
								position: Position
							): DefinitionLink[] {
								return onDefinitionHandler(
									document,
									position,
									getIndex(document),
									getScript(document)
								);
							}
						}
					: {}),
				...(featureOptions.references
					? {
							provideReferences(
								document: TextDocument,
								position: Position,
								referenceContext: ReferenceContext
							): Location[] {
								return onReferencesHandler(
									document,
									position,
									referenceContext,
									getSourceUriString(document),
									getIndex(document),
									getScript(document),
									session.project
								);
							}
						}
					: {}),
				...(featureOptions.rename
					? {
							prepareRename(
								document: TextDocument,
								position: Position
							) {
								return prepareRenameAt(
									document,
									position,
									getScript(document)
								);
							},
							provideRenameEdits(
								document: TextDocument,
								position: Position,
								newName: string
							): WorkspaceEdit {
								return renameAt(
									document,
									position,
									newName,
									getScript(document),
									getIndex(document),
									session.project,
									getSourceUriString(document)
								);
							}
						}
					: {}),
				...(featureOptions.codeAction
					? {
							provideCodeActions(
								document: TextDocument,
								range: Range
							) {
								return onCodeActionHandler(
									document,
									range,
									getScript(document),
									getSourceUriString(document)
								);
							}
						}
					: {}),
				...(featureOptions.documentLink
					? {
							async provideDocumentLinks(
								document: TextDocument
							): Promise<DocumentLink[]> {
								return onDocumentLinksHandler(
									document,
									getDocumentLinkCandidates(document)
								);
							}
						}
					: {}),
				...(featureOptions.foldingRange
					? {
							provideFoldingRanges(
								document: TextDocument
							): FoldingRange[] {
								return getFoldingRanges(document);
							}
						}
					: {}),
				...(featureOptions.inlayHint
					? {
							async provideInlayHints(
								document: TextDocument,
								_range: Range
							): Promise<InlayHint[]> {
								return onInlayHintHandler(
									getIndex(document),
									getScript(document),
									settings.snapshot
								);
							}
						}
					: {}),
				...(featureOptions.semanticTokens
					? {
							provideDocumentSemanticTokens(
								document: TextDocument,
								range: Range,
								legend: SemanticTokensLegend
							) {
								if (
									!settings.snapshot
										.isShowSemanticHighlighting
								) {
									return [];
								}
								return onSemanticTokensHandler(
									getScript(document),
									document,
									range,
									legend
								);
							}
						}
					: {}),
				...(featureOptions.diagnostics
					? {
							async provideDiagnostics(
								document: TextDocument
							): Promise<Diagnostic[]> {
								await session.ensureSceneCatalog();
								return onDiagnosticsHandler(
									document,
									getVirtualCodeText(document),
									getSourceUriString(document),
									session.project,
									settings.snapshot
								);
							}
						}
					: {})
			};
		}
	};
	return services;
}
