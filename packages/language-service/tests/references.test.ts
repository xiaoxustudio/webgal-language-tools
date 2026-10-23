import { describe, expect, it } from "vitest";
import {
	offsetToPosition,
	WebGalProject,
	type ProjectDocument
} from "@webgal/language-core";
import { findReferencesAt } from "../src/features/references";

const sceneUri = (name: string) => `file:///game/scene/${name}`;

interface Fixture {
	project: WebGalProject;
	documents: Map<string, ProjectDocument>;
}

const setup = (files: { name: string; text: string }[]): Fixture => {
	const project = new WebGalProject();
	const documents = new Map<string, ProjectDocument>();
	for (const file of files) {
		const uri = sceneUri(file.name);
		documents.set(file.name, project.update(uri, file.text));
	}
	return { project, documents };
};

const refsAt = (
	fixture: Fixture,
	fileName: string,
	offset: number,
	includeDeclaration = true
): string[] => {
	const entry = fixture.documents.get(fileName)!;
	return findReferencesAt({
		project: fixture.project,
		script: entry.script,
		uri: entry.uri,
		offset,
		includeDeclaration
	}).map((reference) => {
		const { line, character } = offsetToPosition(
			reference.lineStarts,
			reference.span.start
		);
		const name = reference.uri.split("/").pop();
		return `${name}:${line}:${character}`;
	});
};

describe("标签：只在本场景文件内查找", () => {
	const text = ["label:start;", "jumpLabel:start;", "jumpLabel:start;"].join(
		"\n"
	);
	const fixture = setup([
		{ name: "a.txt", text },
		{ name: "b.txt", text: "jumpLabel:start;\n" }
	]);

	it("includeDeclaration 时含定义点本身", () => {
		expect(refsAt(fixture, "a.txt", "label:".length).sort()).toEqual([
			"a.txt:0:6",
			"a.txt:1:10",
			"a.txt:2:10"
		]);
	});

	it("includeDeclaration=false 时只有引用点", () => {
		expect(refsAt(fixture, "a.txt", "label:".length, false).sort()).toEqual(
			["a.txt:1:10", "a.txt:2:10"]
		);
	});

	it("同名的标签不会跨文件串味", () => {
		const found = refsAt(fixture, "a.txt", "label:".length);
		expect(found.every((item) => item.startsWith("a.txt"))).toBe(true);
	});
});

describe("变量：跟着存档走，全项目查找", () => {
	const fixture = setup([
		{ name: "a.txt", text: ["setVar:hp=1;", "say:{hp};"].join("\n") },
		{ name: "b.txt", text: "say:{hp};\n" }
	]);

	it("跨文件命中定义与全部引用", () => {
		const offset = "setVar:hp=1;\n".length + "say:{".length;
		expect(refsAt(fixture, "a.txt", offset).sort()).toEqual([
			"a.txt:0:7",
			"a.txt:1:4",
			"b.txt:0:4"
		]);
	});

	it("includeDeclaration=false 时去掉定义点", () => {
		const offset = "setVar:hp=1;\n".length + "say:{".length;
		expect(refsAt(fixture, "a.txt", offset, false).sort()).toEqual([
			"a.txt:1:4",
			"b.txt:0:4"
		]);
	});
});

describe("场景引用：问的是「谁引用了这个场景」", () => {
	const fixture = setup([
		{ name: "a.txt", text: "changeScene:target.txt;\n" },
		{ name: "b.txt", text: "callScene:target.txt;\n" },
		{ name: "c.txt", text: "end;\n" }
	]);

	it("返回所有引用该场景文件的位置（含引用方自己）", () => {
		expect(
			refsAt(fixture, "a.txt", "changeScene:".length + 2).sort()
		).toEqual(["a.txt:0:12", "b.txt:0:10"]);
	});

	it("场景目录里的文件也算引用方", () => {
		fixture.project.setSceneCatalog([
			{ name: "a.txt", text: "changeScene:target.txt;\n" },
			{ name: "b.txt", text: "callScene:target.txt;\n" },
			{
				name: "d.txt",
				text: "changeScene:target.txt;\n",
				uri: sceneUri("d.txt")
			}
		]);
		expect(
			refsAt(fixture, "a.txt", "changeScene:".length + 2).sort()
		).toEqual(["a.txt:0:12", "b.txt:0:10", "d.txt:0:12"]);
	});
});

describe("边界", () => {
	it("落在纯文本上时返回空", () => {
		const fixture = setup([{ name: "a.txt", text: "say:你好世界;\n" }]);
		expect(refsAt(fixture, "a.txt", "say:".length + 1)).toEqual([]);
	});

	it("落在命令名上时返回空", () => {
		const fixture = setup([{ name: "a.txt", text: "jumpLabel:x;\n" }]);
		expect(refsAt(fixture, "a.txt", 2)).toEqual([]);
	});
});
