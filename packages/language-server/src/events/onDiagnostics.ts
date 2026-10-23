import type { Diagnostic } from "@volar/language-server";
import { DiagnosticSeverity, Range } from "@volar/language-server";
import type { WebGalProject } from "@webgal/language-core";
import {
	computeDiagnostics,
	type DiagnosticDescriptor
} from "@webgal/language-service";
import type { TextDocument } from "vscode-languageserver-textdocument";
import type { ClientCapabilities, WebGalSettings } from "@/types";

const SEVERITY: Record<DiagnosticDescriptor["severity"], DiagnosticSeverity> = {
	error: DiagnosticSeverity.Error,
	warning: DiagnosticSeverity.Warning,
	info: DiagnosticSeverity.Information,
	hint: DiagnosticSeverity.Hint
};

export default function (capabilities: ClientCapabilities) {
	return async function provideDiagnostics(
		document: TextDocument,
		text: string,
		uri: string,
		project: WebGalProject,
		config: Readonly<WebGalSettings>
	): Promise<Diagnostic[]> {
		return computeDiagnostics({ text, uri, project, config }).map(
			(item) => {
				const range = Range.create(
					document.positionAt(item.span.start),
					document.positionAt(item.span.end)
				);
				const diagnostic: Diagnostic = {
					severity: SEVERITY[item.severity],
					range,
					message: item.message,
					source: item.source
				};
				if (item.code) {
					diagnostic.code = item.code;
				}
				if (
					item.related &&
					capabilities.hasDiagnosticRelatedInformationCapability
				) {
					diagnostic.relatedInformation = [
						{
							location: {
								uri: document.uri,
								range: { ...range }
							},
							message: item.related
						}
					];
				}
				return diagnostic;
			}
		);
	};
}
