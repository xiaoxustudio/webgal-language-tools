import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { WebGALKeywords } from "@webgal/language-core";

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
