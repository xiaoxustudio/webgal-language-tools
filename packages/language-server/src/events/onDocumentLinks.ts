import type { DocumentLink } from "@volar/language-server";
import { Position, Range } from "@volar/language-server";
import type { DocumentLinkCandidate } from "@webgal/language-core";
import {
	resolveDocumentLinks,
	type WebGalHost
} from "@webgal/language-service";
import { URI } from "vscode-uri";

const toFileTarget = (path: string): string =>
	path.startsWith("file://")
		? URI.parse(path).toString()
		: URI.file(path).toString();

export default function (host: WebGalHost) {
	return async function provideDocumentLinks(
		document: { uri: string },
		candidates: DocumentLinkCandidate[]
	): Promise<DocumentLink[]> {
		const links = await resolveDocumentLinks({
			uri: document.uri,
			candidates,
			host
		});
		return links.map(
			(link) =>
				({
					target: toFileTarget(link.path),
					range: Range.create(
						Position.create(link.line, link.start),
						Position.create(link.line, link.end)
					),
					tooltip: link.tooltip
				}) as DocumentLink
		);
	};
}
