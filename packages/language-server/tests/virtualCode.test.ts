import { describe, expect, it } from "vitest";
import {
	analyzeWebgalDocumentLinks,
	analyzeWebgalFoldingRanges
} from "../src/server/virtualCode";
import { listScenes, readScene } from "./fixtures";

/**
 * 基线测试：这两个函数目前是纯正则实现，
 * Phase 1 改由 AST 驱动后必须产出相同结果。
 */
describe("analyzeWebgalDocumentLinks", () => {
	it("识别资源引用并带出所属指令", () => {
		const links = analyzeWebgalDocumentLinks(["changeBg:bg.webp -next;"]);
		expect(links).toEqual([
			{
				line: 0,
				start: 9,
				end: 16,
				text: "bg.webp",
				command: "changeBg"
			}
		]);
	});

	it("跳过 $ 开头的模板变量", () => {
		const links = analyzeWebgalDocumentLinks(["changeBg:{$bg}.webp;"]);
		expect(links.every((link) => !link.text.startsWith("$"))).toBe(true);
	});

	it("对空行安全", () => {
		expect(analyzeWebgalDocumentLinks(["", ""])).toEqual([]);
	});
});

/**
 * 已知行为（Phase 1 修 AST 化时可一并修正，此处先锁住现状）：
 * 折叠区域**不包含** `end;` 那一行——末端偏移落在 `end` 行首时会被回退一行。
 */
describe("analyzeWebgalFoldingRanges", () => {
	it("把 label 到 end 之前的内容折叠为一个区域", () => {
		const ranges = analyzeWebgalFoldingRanges(
			["label:start;", "changeBg:bg.webp;", "end;"].join("\n")
		);
		expect(ranges).toHaveLength(1);
		expect(ranges[0].startLine).toBe(0);
		expect(ranges[0].endLine).toBe(1);
		expect(ranges[0].collapsedText).toBe("start");
	});

	it("下一个 label 会截断上一个区域", () => {
		const ranges = analyzeWebgalFoldingRanges(
			["label:a;", "changeBg:bg.webp;", "label:b;", "end;"].join("\n")
		);
		expect(ranges.map((r) => [r.startLine, r.endLine])).toEqual([[0, 1]]);
	});

	it("不足两行的区域不产生折叠", () => {
		const ranges = analyzeWebgalFoldingRanges(
			["label:b;", "end;"].join("\n")
		);
		expect(ranges).toEqual([]);
	});

	it("没有 label 时没有折叠区", () => {
		expect(analyzeWebgalFoldingRanges("changeBg:bg.webp;\n")).toEqual([]);
	});
});

describe("真实语料快照（example/game/scene）", () => {
	for (const name of listScenes()) {
		const text = readScene(name);
		const lines = text.split(/\r?\n/);

		it(`documentLinks: ${name}`, () => {
			expect(analyzeWebgalDocumentLinks(lines)).toMatchSnapshot();
		});

		it(`foldingRanges: ${name}`, () => {
			expect(analyzeWebgalFoldingRanges(text)).toMatchSnapshot();
		});
	}
});
