import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { WebGALKeywords } from "@webgal/language-core";

const clientFile = (name: string) =>
	new URL(`../syntaxes/${name}`, import.meta.url);
const extensionFile = (name: string) =>
	new URL(
		`../../../extension/vscode-extension/syntaxes/${name}`,
		import.meta.url
	);
const read = (url: URL) => readFileSync(fileURLToPath(url), "utf8");

const grammar = read(clientFile("webgal.tmLanguage.json"));

describe("TextMate grammar 与命令表一致", () => {
	it("每个 WebGAL 命令都出现在语法命令列表里", () => {
		for (const command of Object.keys(WebGALKeywords)) {
			expect(grammar, `${command} 未出现在语法命令列表`).toMatch(
				new RegExp(`[|(]${command}[|)]`)
			);
		}
	});
});

describe("语言客户端与 VSCode 扩展的语法资源一致", () => {
	for (const name of [
		"webgal.tmLanguage.json",
		"webgal-config.tmLanguage.json",
		"language-configuration.json"
	]) {
		it(name, () => {
			expect(JSON.parse(read(clientFile(name)))).toEqual(
				JSON.parse(read(extensionFile(name)))
			);
		});
	}
});
