import type { InlayHint, InlayHintKind } from "@volar/language-server";
import type { WebGalSettings } from "@/types";
import {
	offsetToPosition,
	type ScriptIndex,
	type WebGalScript
} from "@webgal/language-core";
import { computeInlayHints } from "@webgal/language-service";

export default function () {
	return async function provideInlayHints(
		index: ScriptIndex | undefined,
		script: WebGalScript | undefined,
		config: Readonly<WebGalSettings>
	): Promise<InlayHint[]> {
		if (!index || !script) {
			return [];
		}
		return computeInlayHints({
			script,
			index,
			showHint: config.isShowHint
		}).map(
			(hint) =>
				({
					position: offsetToPosition(script.lineStarts, hint.offset),
					label: hint.label,
					kind: hint.kind as InlayHintKind,
					paddingLeft: hint.paddingLeft,
					paddingRight: hint.paddingRight
				}) satisfies InlayHint
		);
	};
}
