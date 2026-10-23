import { afterEach, describe, expect, it, vi } from "vitest";
import {
	createUnboundFileAccessor,
	fsAccessor,
	getLineFromOffset,
	buildLineStarts,
	setFsAccessor,
	WebGalProject,
	type ProjectDocument
} from "@webgal/language-core";
import type { LanguageServiceContext } from "@volar/language-service";
import type { IScriptSnapshot } from "@volar/language-core";
import { FoldingRangeKind } from "vscode-languageserver";
import { TextDocument } from "vscode-languageserver-textdocument";
import { URI } from "vscode-uri";
import {
	bindCoreFileAccessorToClientVfs,
	commandTypeAtOffset,
	commandTypeOfLine,
	documentLinkCandidatesOfDocument,
	foldingRangesOfDocument,
	getCommandTypeAtPosition,
	getSnapshotText,
	getWebgalDocumentLinkCandidates,
	getWebgalFoldingRanges,
	getWebgalIndex,
	getWebgalScript,
	getWebgalSourceUriString,
	getWebgalVirtualCodeText,
	indexOfDocument,
	scriptOfDocument
} from "../src/utils";
import { createWebgalVirtualCode } from "../src/server/virtualCode";

const SCENE_URI = URI.file("/game/scene/test.txt");
const SCENE_URI_STRING = SCENE_URI.toString();

const snapshotOf = (text: string): IScriptSnapshot => ({
	getLength: () => text.length,
	getText: (start: number, end: number) => text.slice(start, end),
	getChangeRange: () => undefined
});

const setup = (
	text: string,
	languageId: "webgal" | "webgal-config" = "webgal"
) => {
	const project = new WebGalProject();
	const code = createWebgalVirtualCode(
		project,
		SCENE_URI,
		languageId,
		snapshotOf(text)
	);
	return { project, code, document: project.get(SCENE_URI_STRING) };
};

const contextOf = (
	text: string,
	options: {
		uri?: URI;
		withSnapshot?: boolean;
		decode?: (uri: URI) => [URI, unknown] | undefined;
	} = {}
): LanguageServiceContext => {
	const uri = options.uri ?? SCENE_URI;
	const scripts = new Map<string, unknown>();
	scripts.set(uri.toString(), {
		snapshot: options.withSnapshot === false ? undefined : snapshotOf(text)
	});
	return {
		language: {
			scripts: {
				get: (key: { toString(): string }) =>
					scripts.get(key.toString())
			}
		},
		decodeEmbeddedDocumentUri: options.decode
	} as unknown as LanguageServiceContext;
};

describe("纯函数：从 ProjectDocument 取派生数据", () => {
	it("document 为空时返回空值 / 空数组", () => {
		expect(scriptOfDocument(undefined)).toBeUndefined();
		expect(indexOfDocument(undefined)).toBeUndefined();
		expect(documentLinkCandidatesOfDocument(undefined)).toEqual([]);
		expect(foldingRangesOfDocument(undefined)).toEqual([]);
	});

	it("有 document 时取同一份 AST / 索引（不复制）", () => {
		const { document } = setup("changeBg:bg.webp;");
		expect(scriptOfDocument(document)).toBe(document!.script);
		expect(indexOfDocument(document)).toBe(document!.index);
	});

	it("文档链接按请求派生，语义与 AST 一致", () => {
		const { document } = setup("changeBg:bg.webp;");
		expect(documentLinkCandidatesOfDocument(document)).toEqual([
			{ line: 0, start: 9, end: 16, text: "bg.webp", command: "changeBg" }
		]);
	});

	it("折叠区间按请求派生，并补上 Region kind", () => {
		const { document } = setup("label:start;\nchangeBg:bg.webp;\nend;");
		expect(foldingRangesOfDocument(document)).toEqual([
			{
				startLine: 0,
				endLine: 1,
				collapsedText: "start",
				kind: FoldingRangeKind.Region
			}
		]);
	});

	it("config 文档不在 Project 里，派生结果为空", () => {
		const { project } = setup("changeBg:bg.webp;", "webgal-config");
		const document: ProjectDocument | undefined =
			project.get(SCENE_URI_STRING);
		expect(scriptOfDocument(document)).toBeUndefined();
		expect(documentLinkCandidatesOfDocument(document)).toEqual([]);
	});
});

describe("commandTypeAtOffset", () => {
	const text = "setVar:a=1;\n;注释行\nchangeBg:bg.webp;\n";

	it("AST 优先：返回光标所在语句的命令名", () => {
		const { document } = setup(text);
		const script = scriptOfDocument(document);
		expect(commandTypeAtOffset(script, text, 0)).toBe("setVar");
		expect(commandTypeAtOffset(script, text, 20)).toBe("changeBg");
	});

	it("AST 优先：注释行没有语句，返回空串", () => {
		const { document } = setup(text);
		const script = scriptOfDocument(document);
		const lineStarts = buildLineStarts(text);
		const commentOffset = lineStarts[1]! + 3;
		expect(commandTypeAtOffset(script, text, commentOffset)).toBe("");
	});

	it("没有 AST 时退回整行文本判定", () => {
		expect(commandTypeAtOffset(undefined, text, 0)).toBe("setVar");
		const lineStarts = buildLineStarts(text);
		expect(commandTypeAtOffset(undefined, text, lineStarts[2]! + 2)).toBe(
			"changeBg"
		);
	});

	it("没有 AST 时的边界：空文本 / 无分隔符", () => {
		expect(commandTypeAtOffset(undefined, "", 0)).toBe("");
		expect(commandTypeAtOffset(undefined, "hello world", 3)).toBe("");
	});

	it("commandTypeOfLine 取冒号或分号之前的部分", () => {
		expect(commandTypeOfLine("changeBg:a.png;")).toBe("changeBg");
		expect(commandTypeOfLine("plain")).toBe("");
		expect(commandTypeOfLine("")).toBe("");
	});
});

describe("context 适配层（无需启动 LSP）", () => {
	const text = "setVar:a=1;\nchangeBg:bg.webp;\n";
	const documentAt = () =>
		TextDocument.create(SCENE_URI_STRING, "webgal", 1, text);

	it("取 AST / 索引 / 链接 / 折叠", () => {
		const { project, document: projectDocument } = setup(text);
		const context = contextOf(text);
		const document = documentAt();

		expect(getWebgalScript(context, document, project)).toBe(
			projectDocument!.script
		);
		expect(getWebgalIndex(context, document, project)).toBe(
			projectDocument!.index
		);
		expect(
			getWebgalDocumentLinkCandidates(context, document, project)
		).toEqual(documentLinkCandidatesOfDocument(projectDocument));
		expect(getWebgalFoldingRanges(context, document, project)).toEqual(
			foldingRangesOfDocument(projectDocument)
		);
		expect(getWebgalSourceUriString(context, document)).toBe(
			SCENE_URI_STRING
		);
	});

	it("getCommandTypeAtPosition 把 Position 换成 offset", () => {
		const { project } = setup(text);
		const context = contextOf(text);
		const document = documentAt();

		expect(
			getCommandTypeAtPosition(
				context,
				document,
				{ line: 1, character: 2 },
				project
			)
		).toBe("changeBg");
	});

	it("解码嵌入文档 URI 后仍找到源文档", () => {
		const { project } = setup(text);
		const context = contextOf(text, {
			uri: URI.parse("webgal-virtual-doc://embedded.txt"),
			decode: () => [SCENE_URI, undefined]
		});
		const document = TextDocument.create(
			"webgal-virtual-doc://embedded.txt",
			"webgal",
			1,
			text
		);

		expect(getWebgalScript(context, document, project)).toBeTruthy();
		expect(getWebgalSourceUriString(context, document)).toBe(
			SCENE_URI_STRING
		);
	});

	it("Project 里没有该文档时全部返回空值", () => {
		const project = new WebGalProject();
		const context = contextOf(text);
		const document = documentAt();

		expect(getWebgalScript(context, document, project)).toBeUndefined();
		expect(getWebgalIndex(context, document, project)).toBeUndefined();
		expect(
			getWebgalDocumentLinkCandidates(context, document, project)
		).toEqual([]);
		expect(getWebgalFoldingRanges(context, document, project)).toEqual([]);
	});
});

describe("getWebgalVirtualCodeText", () => {
	const text = "changeBg:bg.webp;";

	it("优先返回 virtual code 的 snapshot 文本", () => {
		const context = contextOf(text);
		const document = TextDocument.create(
			SCENE_URI_STRING,
			"webgal",
			1,
			"document text"
		);
		expect(getWebgalVirtualCodeText(context, document)).toBe(text);
	});

	it("没有 snapshot 时退回 document 文本", () => {
		const context = contextOf(text, { withSnapshot: false });
		const document = TextDocument.create(
			SCENE_URI_STRING,
			"webgal",
			1,
			"document text"
		);
		expect(getWebgalVirtualCodeText(context, document)).toBe(
			"document text"
		);
	});

	it("getSnapshotText 读取完整快照", () => {
		expect(getSnapshotText(snapshotOf("abc"))).toBe("abc");
	});
});

describe("bindCoreFileAccessorToClientVfs", () => {
	afterEach(() => {
		setFsAccessor(createUnboundFileAccessor());
	});

	it("把 core 的读写转发成 client 请求", async () => {
		const sendRequest = vi.fn(async (method: string) => {
			if (method === "client/vfs/readFile") {
				return "内容";
			}
			return null;
		});
		bindCoreFileAccessorToClientVfs({
			sendRequest
		} as unknown as Parameters<typeof bindCoreFileAccessorToClientVfs>[0]);

		const bytes = await fsAccessor.readFile("scene/a.txt");
		expect(new TextDecoder().decode(bytes)).toBe("内容");
		expect(sendRequest).toHaveBeenCalledWith(
			"client/vfs/readFile",
			"scene/a.txt"
		);

		await fsAccessor.writeFile(
			"scene/a.txt",
			new TextEncoder().encode("新内容")
		);
		expect(sendRequest).toHaveBeenCalledWith("client/vfs/writeFile", {
			path: "scene/a.txt",
			content: "新内容"
		});
	});

	it("客户端返回 null 时抛 File not found", async () => {
		const sendRequest = vi.fn(async () => null);
		bindCoreFileAccessorToClientVfs({
			sendRequest
		} as unknown as Parameters<typeof bindCoreFileAccessorToClientVfs>[0]);

		await expect(fsAccessor.readFile("missing.txt")).rejects.toThrow(
			"File not found"
		);
	});

	it("未注入访问器时读写都会报错", async () => {
		await expect(fsAccessor.readFile("a.txt")).rejects.toThrow("尚未注入");
	});
});

describe("getLineFromOffset（供兜底路径使用）", () => {
	it("按行首表定位 offset", () => {
		const starts = buildLineStarts("a\nbb\nccc");
		expect(getLineFromOffset(starts, 0)).toBe(0);
		expect(getLineFromOffset(starts, 2)).toBe(1);
		expect(getLineFromOffset(starts, 5)).toBe(2);
	});
});
