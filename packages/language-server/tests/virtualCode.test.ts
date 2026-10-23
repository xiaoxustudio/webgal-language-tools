import { describe, expect, it } from "vitest";
import { WebGalProject } from "@webgal/language-core";
import {
	createWebgalVirtualCode,
	updateWebgalVirtualCode
} from "../src/server/virtualCode";
import { URI } from "vscode-uri";
import type { IScriptSnapshot } from "@volar/language-core";

const snapshotOf = (text: string): IScriptSnapshot => ({
	getLength: () => text.length,
	getText: (start: number, end: number) => text.slice(start, end),
	getChangeRange: () => undefined
});

const SCENE_URI = URI.file("/game/scene/test.txt");
const SCENE_URI_STRING = SCENE_URI.toString();

const create = (text: string, langId = "webgal") => {
	const project = new WebGalProject();
	return {
		project,
		code: createWebgalVirtualCode(
			project,
			SCENE_URI,
			langId,
			snapshotOf(text)
		)
	};
};

describe("createWebgalVirtualCode（Project 持有语言数据）", () => {
	it("一次解析产出 index，并登记进 Project", () => {
		const text = ["label:start;", "changeScene:a.txt;", "end;"].join("\n");
		const { code, project } = create(text);
		const document = project.get(SCENE_URI_STRING);
		expect(document).toBeTruthy();
		expect(document!.text).toBe(text);
		expect(document!.script.statements).toHaveLength(3);
		expect(document!.index.labels.has("start")).toBe(true);
		expect(document!.index.deps.map((dep) => dep.fileName)).toEqual([
			"a.txt"
		]);
		expect(code).not.toHaveProperty("webgalScript");
		expect(code).not.toHaveProperty("webgalIndex");
		expect(code).not.toHaveProperty("webgalDocumentLinkCandidates");
		expect(code).not.toHaveProperty("webgalFoldingRanges");
	});

	it("languageId=webgal-config 时不进 Project", () => {
		const { code, project } = create(
			"label:start;\nchangeScene:a.txt;\n",
			"webgal-config"
		);
		expect(project.get(SCENE_URI_STRING)).toBeUndefined();
		expect(code.languageId).toBe("webgal-config");
	});

	it("从场景切成 config 时把旧 Project 记录摘掉", () => {
		const project = new WebGalProject();
		const code = createWebgalVirtualCode(
			project,
			SCENE_URI,
			"webgal",
			snapshotOf("changeScene:a.txt;")
		);
		expect(project.get(SCENE_URI_STRING)).toBeTruthy();

		const next = updateWebgalVirtualCode(
			project,
			{ ...code, languageId: "webgal-config" },
			snapshotOf("x;")
		);
		expect(next.languageId).toBe("webgal-config");
		expect(project.get(SCENE_URI_STRING)).toBeUndefined();
	});

	it("update 返回新对象（Volar 的不可变契约）", () => {
		const { project, code } = create("setVar:a=1;\n");
		const next = updateWebgalVirtualCode(
			project,
			code,
			snapshotOf("setVar:b=2;\n")
		);
		expect(next).not.toBe(code);
		expect([
			...project.get(SCENE_URI_STRING)!.index.variables.keys()
		]).toEqual(["b"]);
		expect(next.webgalOriginalId).toBe(code.webgalOriginalId);
	});

	it("update 后 Project 里是同一条新记录", () => {
		const { project, code } = create("setVar:a=1;\n");
		const before = project.get(SCENE_URI_STRING)!;
		updateWebgalVirtualCode(project, code, snapshotOf("setVar:b=2;\n"));
		const after = project.get(SCENE_URI_STRING)!;
		expect(after).not.toBe(before);
		expect([...after.index.variables.keys()]).toEqual(["b"]);
	});

	it("languageId 被原样保留（config 不被当场景）", () => {
		const { project, code } = create("x;\n", "webgal-config");
		const next = updateWebgalVirtualCode(project, code, snapshotOf("y;\n"));
		expect(next.languageId).toBe("webgal-config");
		expect(project.get(SCENE_URI_STRING)).toBeUndefined();
	});
});
