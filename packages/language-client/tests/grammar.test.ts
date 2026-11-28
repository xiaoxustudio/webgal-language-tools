import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { WebGALKeywords } from "@webgal/language-core";

/**
 * TextMate 语法的一致性守卫。
 *
 * `syntaxes/` 是本包（`@webgal/language-client`）的**唯一来源**：
 * 扩展目录里的同名文件由 `extension/vscode-extension/scripts/sync-syntaxes.mjs`
 * 在构建期生成，不再入库、也不再需要跨包比对。
 *
 * 这里只钉住「语法不能落后于命令表」——语法里漏一个命令，高亮就会静默失效。
 */

const grammar = readFileSync(
	fileURLToPath(new URL("../syntaxes/webgal.tmLanguage.json", import.meta.url)),
	"utf8"
);

describe("TextMate grammar 与命令表一致", () => {
	it("每个 WebGAL 命令都出现在语法命令列表里", () => {
		for (const command of Object.keys(WebGALKeywords)) {
			expect(grammar, `${command} 未出现在语法命令列表`).toMatch(
				new RegExp(`[|(]${command}[|)]`)
			);
		}
	});
});
