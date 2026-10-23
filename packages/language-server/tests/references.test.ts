import { describe, expect, it } from "vitest";
import { Position, type Location } from "@volar/language-server";
import { TextDocument } from "vscode-languageserver-textdocument";
import { URI } from "vscode-uri";
import { WebGalProject } from "@webgal/language-core";
import onReferences from "../src/events/onReferences";

const provideReferences = onReferences();

const sceneUri = (name: string) => URI.file(`/game/scene/${name}`).toString();

interface Fixture {
	project: WebGalProject;
	documents: Map<string, TextDocument>;
}

const setup = (files: { name: string; text: string }[]): Fixture => {
	const project = new WebGalProject();
	const documents = new Map<string, TextDocument>();
	for (const file of files) {
		const uri = sceneUri(file.name);
		documents.set(
			file.name,
			TextDocument.create(uri, "webgal", 0, file.text)
		);
		project.update(uri, file.text);
	}
	return { project, documents };
};

const refsAt = (
	fixture: Fixture,
	fileName: string,
	line: number,
	character: number,
	includeDeclaration = true
): Location[] => {
	const document = fixture.documents.get(fileName)!;
	const entry = fixture.project.get(document.uri)!;
	return provideReferences(
		document,
		Position.create(line, character),
		{ includeDeclaration },
		document.uri,
		entry.index,
		entry.script,
		fixture.project
	);
};

const compact = (locations: Location[]) =>
	locations
		.map(
			(location) =>
				`${location.uri.split("/").pop()}:${location.range.start.line}:${
					location.range.start.character
				}`
		)
		.sort();

describe("标签：只在本场景文件内查找", () => {
	const fixture = setup([
		{
			name: "a.txt",
			text: ["label:start;", "jumpLabel:start;", "jumpLabel:start;"].join(
				"\n"
			)
		},
		{ name: "b.txt", text: "jumpLabel:start;\n" }
	]);

	it("includeDeclaration 时含定义点本身", () => {
		expect(compact(refsAt(fixture, "a.txt", 0, 7))).toEqual([
			"a.txt:0:6",
			"a.txt:1:10",
			"a.txt:2:10"
		]);
	});

	it("includeDeclaration=false 时只有引用点", () => {
		expect(compact(refsAt(fixture, "a.txt", 0, 7, false))).toEqual([
			"a.txt:1:10",
			"a.txt:2:10"
		]);
	});

	it("同名的标签不会跨文件串味", () => {
		const locations = refsAt(fixture, "a.txt", 0, 7);
		expect(locations.every((item) => item.uri.endsWith("a.txt"))).toBe(
			true
		);
	});
});

describe("变量：跟着存档走，全项目查找", () => {
	const fixture = setup([
		{ name: "a.txt", text: ["setVar:hp=1;", "say:{hp};"].join("\n") },
		{ name: "b.txt", text: "say:{hp};\n" }
	]);

	it("跨文件命中定义与全部引用", () => {
		expect(compact(refsAt(fixture, "a.txt", 1, 5))).toEqual([
			"a.txt:0:7",
			"a.txt:1:4",
			"b.txt:0:4"
		]);
	});

	it("includeDeclaration=false 时去掉定义点", () => {
		expect(compact(refsAt(fixture, "a.txt", 1, 5, false))).toEqual([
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
		expect(compact(refsAt(fixture, "a.txt", 0, 14))).toEqual([
			"a.txt:0:12",
			"b.txt:0:10"
		]);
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
		expect(compact(refsAt(fixture, "a.txt", 0, 14))).toEqual([
			"a.txt:0:12",
			"b.txt:0:10",
			"d.txt:0:12"
		]);
	});
});

describe("边界", () => {
	it("没有 index 时安全返回空", () => {
		const document = TextDocument.create(
			sceneUri("a.txt"),
			"webgal",
			0,
			"jumpLabel:x;"
		);
		expect(
			provideReferences(
				document,
				Position.create(0, 12),
				{ includeDeclaration: true },
				document.uri,
				undefined,
				undefined,
				new WebGalProject()
			)
		).toEqual([]);
	});

	it("落在纯文本上时返回空", () => {
		const fixture = setup([{ name: "a.txt", text: "say:你好世界;\n" }]);
		expect(refsAt(fixture, "a.txt", 0, 6)).toEqual([]);
	});
});
