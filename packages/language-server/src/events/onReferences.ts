import type {
	Location,
	Position,
	ReferenceContext
} from "@volar/language-server";
import { Range } from "@volar/language-server";
import type {
	ProjectReference,
	ScriptIndex,
	WebGalProject,
	WebGalScript
} from "@webgal/language-core";
import { offsetToPosition } from "@webgal/language-core";
import { findReferencesAt } from "@webgal/language-service";
import type { TextDocument } from "vscode-languageserver-textdocument";

const toLocation = (reference: ProjectReference): Location => ({
	uri: reference.uri,
	range: Range.create(
		offsetToPosition(reference.lineStarts, reference.span.start),
		offsetToPosition(reference.lineStarts, reference.span.end)
	)
});

export default function () {
	return function provideReferences(
		document: TextDocument,
		position: Position,
		context: ReferenceContext,
		uri: string,
		index: ScriptIndex | undefined,
		script: WebGalScript | undefined,
		project: WebGalProject
	): Location[] {
		if (!script || !index) {
			return [];
		}
		return findReferencesAt({
			project,
			script,
			uri,
			offset: document.offsetAt(position),
			includeDeclaration: context.includeDeclaration ?? true
		}).map(toLocation);
	};
}
