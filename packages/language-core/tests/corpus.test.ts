import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
	parseWebgalScript,
	scriptToDocumentLinks,
	scriptToFoldingRanges,
	RESOURCE_FILE_EXTENSIONS
} from "../src";

const SCENE_DIR = join(__dirname, "..", "..", "..", "example", "game", "scene");

const corpus = readdirSync(SCENE_DIR)
	.filter((file) => file.endsWith(".txt"))
	.map((file) => ({
		file,
		text: readFileSync(join(SCENE_DIR, file), "utf8")
	}));

describe("语料", () => {
	it("至少覆盖了 example/game/scene", () => {
		expect(corpus.length).toBeGreaterThanOrEqual(10);
	});
});

describe("折叠区域快照", () => {
	for (const { file, text } of corpus) {
		it(file, () => {
			expect(
				scriptToFoldingRanges(parseWebgalScript(text))
			).toMatchSnapshot();
		});
	}
});

describe("文档链接快照", () => {
	for (const { file, text } of corpus) {
		it(file, () => {
			expect(
				scriptToDocumentLinks(parseWebgalScript(text))
			).toMatchSnapshot();
		});
	}
});

describe("折叠区域边界", () => {
	const foldingOf = (text: string) =>
		scriptToFoldingRanges(parseWebgalScript(text));

	it("把 label 到 end 之前的内容折叠为一个区域", () => {
		const ranges = foldingOf(
			["label:start;", "changeBg:bg.webp;", "end;"].join("\n")
		);
		expect(ranges).toHaveLength(1);
		expect(ranges[0]).toMatchObject({
			startLine: 0,
			endLine: 1,
			collapsedText: "start"
		});
	});

	it("下一个 label 会截断上一个区域", () => {
		expect(
			foldingOf(
				["label:a;", "changeBg:bg.webp;", "label:b;", "end;"].join("\n")
			).map((r) => [r.startLine, r.endLine])
		).toEqual([[0, 1]]);
	});

	it("不足两行的区域不产生折叠", () => {
		expect(foldingOf(["label:b;", "end;"].join("\n"))).toEqual([]);
	});

	it("没有 label 时没有折叠区", () => {
		expect(foldingOf("changeBg:bg.webp;\n")).toEqual([]);
	});
});

describe("文档链接边界", () => {
	const linksOf = (text: string) =>
		scriptToDocumentLinks(parseWebgalScript(text));

	it("注释行里的资源不再产生链接", () => {
		expect(linksOf(";changeFigure:stand.webp -next;\n")).toEqual([]);
	});

	it("网页 URL 不再被当成资源", () => {
		const links = linksOf("say:see https://ondoku3.com/x;");
		expect(links.some((c) => c.text.includes("ondoku3"))).toBe(false);
	});

	it("插值 {bg} 与数字参数不再产生链接", () => {
		expect(
			linksOf("changeBg:{bg};\nbgm:a.mp3 -volume=80;\n").map(
				(c) => c.text
			)
		).toEqual(["a.mp3"]);
	});

	it("模糊扫描的扩展名集合与 schema 完全一致", () => {
		const links = linksOf(
			[
				"setVar:a=voice.opus;",
				"setVar:b=legacy.gif;",
				"setVar:c=legacy.bmp;",
				"setVar:d=legacy.svg;"
			].join("\n")
		);
		expect(links.map((c) => c.text)).toEqual(["voice.opus"]);
		expect(RESOURCE_FILE_EXTENSIONS).toContain("opus");
		expect(RESOURCE_FILE_EXTENSIONS).not.toContain("gif");
	});
});
