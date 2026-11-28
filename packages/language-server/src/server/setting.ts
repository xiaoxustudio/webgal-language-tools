import type {
	ClientCapabilities,
	LspFeatureOptions,
	WebGalSettings
} from "../types";
import type {
	InitializeParams,
	InitializeResult
} from "@volar/language-server";
import { TextDocumentSyncKind } from "@volar/language-server";
import { DEFAULT_WEBGAL_SETTINGS } from "@webgal/language-service";

/**
 * 服务端默认值 = 全仓库唯一来源（`@webgal/language-service`）。
 * 不在这里另写一份数值，否则会和服务端/扩展的默认值漂移。
 */
export const defaultSettings: WebGalSettings = { ...DEFAULT_WEBGAL_SETTINGS };

export const defaultFeatureOptions: LspFeatureOptions = {
	completion: true,
	hover: true,
	documentLink: true,
	resourceCompletion: true,
	diagnostics: true,
	foldingRange: true,
	definition: true,
	formatting: true,
	inlayHint: true,
	references: true,
	rename: true,
	semanticTokens: true,
	codeAction: true
};

export function mergeSettingsWithDefaults(
	settings: Partial<WebGalSettings>
): WebGalSettings {
	const result: WebGalSettings = { ...defaultSettings };
	for (const key of Object.keys(settings) as (keyof WebGalSettings)[]) {
		const value = settings[key];
		if (value !== undefined) {
			(result as unknown as Record<string, unknown>)[key] = value;
		}
	}
	return result;
}

const NO_CAPABILITIES: ClientCapabilities = Object.freeze({
	hasConfigurationCapability: false,
	hasWorkspaceFolderCapability: false,
	hasDiagnosticRelatedInformationCapability: false
});

export class LanguageServerSettings {
	private snapshotValue: Readonly<WebGalSettings>;
	private featureOptions: Readonly<LspFeatureOptions>;
	private capabilities: ClientCapabilities;

	constructor() {
		this.snapshotValue = Object.freeze({ ...defaultSettings });
		this.featureOptions = Object.freeze({ ...defaultFeatureOptions });
		this.capabilities = NO_CAPABILITIES;
	}

	updateSettings(settings: Partial<WebGalSettings>): void {
		this.snapshotValue = Object.freeze(mergeSettingsWithDefaults(settings));
	}

	get snapshot(): Readonly<WebGalSettings> {
		return this.snapshotValue;
	}

	setFeatureOptions(options: Partial<LspFeatureOptions>) {
		this.featureOptions = Object.freeze({
			...this.featureOptions,
			...options
		});
	}

	getFeatureOptions(): Readonly<LspFeatureOptions> {
		return this.featureOptions;
	}

	get clientCapabilities(): ClientCapabilities {
		return this.capabilities;
	}

	applyClientCapabilities(params: InitializeParams) {
		const capabilities = params.capabilities;

		this.capabilities = Object.freeze({
			hasConfigurationCapability: !!(
				capabilities.workspace && !!capabilities.workspace.configuration
			),
			hasWorkspaceFolderCapability: !!(
				capabilities.workspace &&
				!!capabilities.workspace.workspaceFolders
			),
			hasDiagnosticRelatedInformationCapability: !!(
				capabilities.textDocument &&
				capabilities.textDocument.publishDiagnostics &&
				capabilities.textDocument.publishDiagnostics.relatedInformation
			)
		});
	}

	applyServerCapabilities(result: InitializeResult) {
		result.capabilities.textDocumentSync = TextDocumentSyncKind.Incremental;
		const featureOptions = this.featureOptions;
		if (featureOptions.completion) {
			result.capabilities.completionProvider = {
				triggerCharacters: [".", ":", "-", "/"]
			};
		}
		if (featureOptions.hover) {
			result.capabilities.hoverProvider = true;
		}
		if (featureOptions.diagnostics) {
			result.capabilities.diagnosticProvider = {
				interFileDependencies: false,
				workspaceDiagnostics: false
			};
		}
		if (featureOptions.documentLink) {
			result.capabilities.documentLinkProvider = {
				resolveProvider: true
			};
		}
		if (featureOptions.foldingRange) {
			result.capabilities.foldingRangeProvider = true;
		}
		if (featureOptions.definition) {
			result.capabilities.definitionProvider = true;
		}
		if (featureOptions.references) {
			result.capabilities.referencesProvider = true;
		}
		if (featureOptions.formatting) {
			result.capabilities.documentFormattingProvider = true;
		}
		if (featureOptions.rename) {
			result.capabilities.renameProvider = {
				prepareProvider: true
			};
		}
		if (featureOptions.codeAction) {
			result.capabilities.codeActionProvider = {
				codeActionKinds: ["quickfix"]
			};
		}

		if (this.capabilities.hasWorkspaceFolderCapability) {
			result.capabilities.workspace = {
				workspaceFolders: {
					supported: true
				}
			};
		}
	}
}
