import type { InlayHint, InlayHintKind } from "@volar/language-server";
import type { WebGalSettings } from "@/types";
import {
	offsetToPosition,
	type ScriptIndex,
	type WebGalScript
} from "@webgal/language-core";
import { computeInlayHints } from "@webgal/language-service";

/**
 * InlayHint 适配层。
 *
 * `getLocale` 每次请求取一次客户端语言（来自 `initialize` 的 `locale`），
 * 这样标签可以跟随编辑器语言（`: 数字` / `: number`），
 * 而不是在服务端启动时冻结。
 */
export default function (getLocale: () => string | undefined) {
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
			showHint: config.isShowHint,
			locale: getLocale()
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
