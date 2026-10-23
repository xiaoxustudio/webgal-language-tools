import { describe, expect, it } from "vitest";
import type { WebGalHost } from "@webgal/language-service";
import { URI } from "vscode-uri";
import onDocumentLinks from "../src/events/onDocumentLinks";

const SCENE_URI = URI.file("/game/scene/start.txt").toString();

const normalizePath = (path: string): string => {
	const match = /^(file:\/\/)(.*)$/.exec(path);
	const scheme = match ? match[1] : "";
	const rest = (match ? match[2] : path)
		.replace(/\/{2,}/g, "/")
		.replace(/\/$/, "");
	return scheme + rest;
};

const toRelative = (path: string): string =>
	normalizePath(path)
		.replace(/^file:\/\//, "")
		.replace(/^\/?game\//, "");

const createHost = (
	files: Record<string, string[]>
): { host: WebGalHost; seen: { currentDirectory: number } } => {
	const seen = { currentDirectory: 0 };
	const host: WebGalHost = {
		fs: {
			async currentDirectory() {
				seen.currentDirectory++;
				return "/game";
			},
			async join(path) {
				return normalizePath(path);
			},
			async stat(path) {
				const relative = toRelative(path);
				const hit = Object.entries(files).some(([dir, names]) =>
					names.some((name) => `${dir}/${name}` === relative)
				);
				return hit ? { isFile: true, isDirectory: false } : undefined;
			},
			async findFile() {
				return undefined;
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
	return { host, seen };
};

const provide = (host: WebGalHost) => onDocumentLinks(host);

describe("provideDocumentLinks（适配层）", () => {
	it("把解析出的路径变成 file URI，并包出正确的 Range", async () => {
		const { host } = createHost({ background: ["bg.webp"] });
		const links = await provide(host)({ uri: SCENE_URI }, [
			{
				line: 2,
				start: 8,
				end: 15,
				text: "bg.webp",
				command: "changeBg"
			}
		]);
		expect(links).toHaveLength(1);
		expect(links[0]!.target).toBe(
			URI.file("/game/background/bg.webp").toString()
		);
		expect(links[0]!.range).toEqual({
			start: { line: 2, character: 8 },
			end: { line: 2, character: 15 }
		});
		expect(links[0]!.tooltip).toBe("/game/background/bg.webp");
	});

	it("宿主已经给出 file:// 形式时原样透传，不二次编码", async () => {
		const { host } = createHost({ background: ["bg.webp"] });
		const provide2 = provide({
			...host,
			fs: {
				...host.fs,
				async currentDirectory() {
					return "file:///game";
				}
			}
		});
		const links = await provide2({ uri: SCENE_URI }, [
			{
				line: 0,
				start: 0,
				end: 7,
				text: "bg.webp",
				command: "changeBg"
			}
		]);
		expect(links[0]!.target).toBe("file:///game/background/bg.webp");
	});

	it("没有候选时不请求宿主，返回空数组", async () => {
		const { host, seen } = createHost({});
		expect(await provide(host)({ uri: SCENE_URI }, [])).toEqual([]);
		expect(seen.currentDirectory).toBe(0);
	});
});
