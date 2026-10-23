import { describe, expect, it } from "vitest";
import type { DocumentLinkCandidate } from "@webgal/language-core";
import type { WebGalHost } from "../src/host";
import {
	buildImagePreviewMarkdown,
	isImageFile,
	resolveDocumentLinks
} from "../src/features/documentLinks";

interface FakeTree {
	root: string;
	files: string[];
	dirs: string[];
}

const createFakeHost = (tree: FakeTree) => {
	const calls = { currentDirectory: 0, join: 0, stat: 0, findFile: 0 };
	const files = new Set(tree.files);
	const dirs = new Set(tree.dirs);

	const normalize = (path: string) =>
		path.replace(/\/{2,}/g, "/").replace(/\/$/, "") || "/";

	const host: WebGalHost = {
		fs: {
			async currentDirectory() {
				calls.currentDirectory++;
				return tree.root;
			},
			async join(path) {
				calls.join++;
				return normalize(path);
			},
			async stat(path) {
				calls.stat++;
				const relative = normalize(path).slice(tree.root.length + 1);
				if (files.has(relative)) {
					return { isFile: true, isDirectory: false };
				}
				if (dirs.has(relative) || relative === "") {
					return { isFile: false, isDirectory: true };
				}
				return undefined;
			},
			async findFile(fromDirectory, name) {
				calls.findFile++;
				const found = tree.files.find(
					(file) => file.split("/").pop() === name
				);
				return found ? `${fromDirectory}/${found}` : undefined;
			},
			async readDirectory() {
				return undefined;
			}
		},
		resources: {
			async list() {
				return [];
			}
		},
		scenes: {
			async list() {
				return {};
			}
		}
	};
	return { host, calls };
};

const TREE: FakeTree = {
	root: "/game",
	files: [
		"background/bg.webp",
		"figure/1/open_eyes.png",
		"bgm/song.mp3",
		"bg.webp"
	],
	dirs: ["background", "figure", "figure/1", "bgm"]
};

const candidate = (
	overrides: Partial<DocumentLinkCandidate> = {}
): DocumentLinkCandidate => ({
	line: 0,
	start: 8,
	end: 15,
	text: "bg.webp",
	command: "changeBg",
	...overrides
});

const SCENE_URI = "file:///game/scene/start.txt";
const CONFIG_URI = "file:///game/config.txt";

describe("resolveDocumentLinks", () => {
	it("按命令的资源类型目录解析（changeBg → background）", async () => {
		const { host } = createFakeHost(TREE);
		const links = await resolveDocumentLinks({
			uri: SCENE_URI,
			candidates: [candidate()],
			host
		});
		expect(links).toEqual([
			{
				line: 0,
				start: 8,
				end: 15,
				path: "/game/background/bg.webp",
				tooltip: "/game/background/bg.webp"
			}
		]);
	});

	it("类型目录里没有时按文件名递归回退（立绘常在子目录）", async () => {
		const { host } = createFakeHost(TREE);
		const links = await resolveDocumentLinks({
			uri: SCENE_URI,
			candidates: [
				candidate({
					text: "open_eyes.png",
					command: "changeFigure"
				})
			],
			host
		});
		expect(links.map((link) => link.path)).toEqual([
			"/game/figure/1/open_eyes.png"
		]);
	});

	it("宿主里确实没有这个文件时不生成链接", async () => {
		const { host } = createFakeHost(TREE);
		const links = await resolveDocumentLinks({
			uri: SCENE_URI,
			candidates: [candidate({ text: "missing.webp" })],
			host
		});
		expect(links).toEqual([]);
	});

	it("config.txt 的候选不带资源类型目录", async () => {
		const { host } = createFakeHost(TREE);
		const links = await resolveDocumentLinks({
			uri: CONFIG_URI,
			candidates: [candidate({ text: "bg.webp", command: "Title_img" })],
			host
		});
		expect(links.map((link) => link.path)).toEqual(["/game/bg.webp"]);
	});

	it("currentDirectory 只取一次（不随候选数量增长）", async () => {
		const { host, calls } = createFakeHost(TREE);
		await resolveDocumentLinks({
			uri: SCENE_URI,
			candidates: [
				candidate(),
				candidate({ text: "song.mp3", command: "bgm" }),
				candidate({ text: "bg.webp" })
			],
			host
		});
		expect(calls.currentDirectory).toBe(1);
	});

	it("没有候选时完全不碰宿主", async () => {
		const { host, calls } = createFakeHost(TREE);
		expect(
			await resolveDocumentLinks({
				uri: SCENE_URI,
				candidates: [],
				host
			})
		).toEqual([]);
		expect(calls).toEqual({
			currentDirectory: 0,
			join: 0,
			stat: 0,
			findFile: 0
		});
	});
});

describe("图片判定与预览", () => {
	it("按扩展名判定图片", () => {
		for (const path of ["a.png", "a.JPG", "b.jpeg", "c.webp", "d.gif"]) {
			expect(isImageFile(path)).toBe(true);
		}
		for (const path of ["a.mp3", "a.mp4", "a.txt", "a.png.bak"]) {
			expect(isImageFile(path)).toBe(false);
		}
	});

	it("预览 Markdown 同时给出 URI 与真实路径", () => {
		expect(buildImagePreviewMarkdown("file:///g/bg.png", "/g/bg.png")).toBe(
			"![Preview](file:///g/bg.png|height=200)\n\n/g/bg.png"
		);
	});
});
