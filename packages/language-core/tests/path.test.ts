import { describe, expect, it } from "vitest";
import {
	getUriPathSegments,
	isGameConfigUri,
	isWindowsDrivePath,
	joinPaths,
	normalizePath,
	pathToUri,
	stripWindowsDrivePrefix,
	toVfsPath,
	uriToPath
} from "../src/path";

/**
 * 这些用例同时是 Phase 0 重构的验收点：
 * `isGameConfigUri` 必须等价替换原先散落在 onHover / onDocumentLinks 里的
 * `pathArray[length - 3]` 魔法下标写法。
 */
describe("path / uri 工具", () => {
	describe("normalizePath", () => {
		it("反斜杠转正斜杠并折叠重复斜杠", () => {
			expect(normalizePath("a\\\\b//c")).toBe("/a/b/c");
		});

		it("空串归一化成根", () => {
			expect(normalizePath("")).toBe("/");
		});

		it("去掉结尾斜杠但保留根", () => {
			expect(normalizePath("/a/b/")).toBe("/a/b");
			expect(normalizePath("/")).toBe("/");
		});
	});

	describe("joinPaths", () => {
		it("忽略空段与单独的根", () => {
			expect(joinPaths("/a", "", "b", "/")).toBe("/a/b");
		});
	});

	describe("uriToPath", () => {
		it("Windows 盘符 URI 去掉多余前导斜杠", () => {
			expect(uriToPath("file:///C:/proj/game/scene/a.txt")).toBe(
				"C:/proj/game/scene/a.txt"
			);
		});

		it("POSIX 路径保留前导斜杠", () => {
			expect(uriToPath("file:///proj/game/scene/a.txt")).toBe(
				"/proj/game/scene/a.txt"
			);
		});

		it("接受 URI 对象", () => {
			expect(uriToPath(pathToUri("/proj/game/scene/a.txt"))).toBe(
				"/proj/game/scene/a.txt"
			);
		});
	});

	describe("isWindowsDrivePath / stripWindowsDrivePrefix", () => {
		it("识别 Windows 盘符路径", () => {
			expect(isWindowsDrivePath("C:/a")).toBe(true);
			expect(isWindowsDrivePath("C:\\a")).toBe(true);
			expect(isWindowsDrivePath("/a")).toBe(false);
		});

		it("只在存在盘符时剥离前导斜杠", () => {
			expect(stripWindowsDrivePrefix("/C:/a")).toBe("C:/a");
			expect(stripWindowsDrivePrefix("/home/a")).toBe("/home/a");
		});
	});

	describe("getUriPathSegments", () => {
		it("忽略 scheme、authority 与空段", () => {
			expect(
				getUriPathSegments("file:///F:/proj/game/scene/start.txt")
			).toEqual(["F:", "proj", "game", "scene", "start.txt"]);
		});

		it("忽略查询串与 hash", () => {
			expect(
				getUriPathSegments("file:///proj/game/config.txt?v=1#x")
			).toEqual(["proj", "game", "config.txt"]);
		});
	});

	describe("isGameConfigUri", () => {
		it("识别 game/config.txt", () => {
			expect(isGameConfigUri("file:///F:/proj/game/config.txt")).toBe(
				true
			);
			expect(isGameConfigUri("file:///proj/game/config.txt")).toBe(true);
		});

		it("场景文件不是配置", () => {
			expect(
				isGameConfigUri("file:///F:/proj/game/scene/start.txt")
			).toBe(false);
			expect(isGameConfigUri("file:///F:/proj/game/scene/a.txt")).toBe(
				false
			);
		});

		it("仅文件名相同但不在 game 目录下时不算配置", () => {
			expect(isGameConfigUri("file:///F:/proj/other/config.txt")).toBe(
				false
			);
		});

		it("路径段不足时安全返回 false", () => {
			expect(isGameConfigUri("file:///config.txt")).toBe(false);
			expect(isGameConfigUri("config.txt")).toBe(false);
		});
	});

	describe("toVfsPath", () => {
		it("URI 转为路径，纯路径原样返回", () => {
			expect(toVfsPath("file:///proj/a.txt")).toBe("/proj/a.txt");
			expect(toVfsPath("/proj/a.txt")).toBe("/proj/a.txt");
		});
	});
});
