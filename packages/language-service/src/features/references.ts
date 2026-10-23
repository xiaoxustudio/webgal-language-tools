import type {
	ProjectReference,
	WebGalProject,
	WebGalScript
} from "@webgal/language-core";
import { locateValueAtOffset } from "@webgal/language-core";

export interface ReferencesQuery {
	project: WebGalProject;
	script: WebGalScript;
	uri: string;
	offset: number;
	includeDeclaration?: boolean;
}

export const findReferencesAt = (
	query: ReferencesQuery
): ProjectReference[] => {
	const { project, script, uri, offset } = query;
	const includeDeclaration = query.includeDeclaration ?? true;

	const located = locateValueAtOffset(script, offset);
	if (!located) {
		return [];
	}

	switch (located.value.kind) {
		case "varRef":
		case "varDef":
			return project.findReferences("variable", located.value.name, {
				includeDeclaration
			});
		case "labelRef":
		case "labelDef":
			return project.findReferences("label", located.value.name, {
				sameFileUri: uri,
				includeDeclaration
			});
		case "scene":
			return project.getDependents(located.value.file);
		default:
			return [];
	}
};
