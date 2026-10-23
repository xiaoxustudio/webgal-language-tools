import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join, relative } from "node:path";
import {
	CLIENT_METHOD_COUNT,
	ClientMethod,
	ServerNotification,
	StandardClientRequest,
	type ClientMethodName
} from "../src";

const REPO_ROOT = fileURLToPath(new URL("../../..", import.meta.url));

type AssertEqual<A, B> = [A] extends [B]
	? [B] extends [A]
		? true
		: false
	: false;

const collectSourceFiles = (): string[] => {
	const roots = [join(REPO_ROOT, "packages"), join(REPO_ROOT, "extension")];
	const files: string[] = [];
	for (const root of roots) {
		let pkgs: string[];
		try {
			pkgs = readdirSync(root);
		} catch {
			continue;
		}
		for (const pkg of pkgs) {
			const srcDir = join(root, pkg, "src");
			let entries: string[];
			try {
				entries = readdirSync(srcDir, { recursive: true }).map(String);
			} catch {
				continue;
			}
			for (const entry of entries) {
				if (entry.endsWith(".ts")) {
					files.push(join(srcDir, entry));
				}
			}
		}
	}
	return files;
};

describe("@webgal/protocol 方法表", () => {
	it("契约 `WebGalClientProtocol` 的键与 `ClientMethod` 的值完全相等", () => {
		const contractMatchesTable: AssertEqual<
			ClientMethodName,
			(typeof ClientMethod)[keyof typeof ClientMethod]
		> = true;
		expect(contractMatchesTable).toBe(true);

		expect(Object.values(ClientMethod)).toHaveLength(CLIENT_METHOD_COUNT);
	});

	it("三张表各自前缀正确、表内值互不重复", () => {
		const tables = {
			ClientMethod: {
				values: Object.values(ClientMethod),
				prefix: "client/"
			},
			StandardClientRequest: {
				values: Object.values(StandardClientRequest),
				prefix: "workspace/"
			},
			ServerNotification: {
				values: Object.values(ServerNotification),
				prefix: "webgal/"
			}
		} as const;

		for (const [name, { values, prefix }] of Object.entries(tables)) {
			expect(values.length, `${name} 一项都没有`).toBeGreaterThan(0);
			for (const value of values) {
				expect(value, `${name} 里的 ${value} 前缀不对`).toContain(
					prefix
				);
			}
			expect(new Set(values).size, `${name} 里有重复的方法名`).toBe(
				values.length
			);
		}
	});

	it("三张表之间没有任何重名（同一线上名字不能同时属于两个契约）", () => {
		const all = [
			...Object.values(ClientMethod),
			...Object.values(StandardClientRequest),
			...Object.values(ServerNotification)
		];
		const duplicates = all.filter(
			(value, index) => all.indexOf(value) !== index
		);
		expect(duplicates).toEqual([]);
	});

	it("src 里不再有手写的 `client/` 或 `webgal/` 方法名字符串", () => {
		const TABLE_FILE = join(
			REPO_ROOT,
			"packages",
			"protocol",
			"src",
			"methods.ts"
		);
		const LITERAL = /(["'])(?:client|webgal)\/[A-Za-z/]+\1/g;
		const offenders: string[] = [];

		for (const file of collectSourceFiles()) {
			if (file === TABLE_FILE) {
				continue;
			}
			const text = readFileSync(file, "utf8");
			for (const match of text.matchAll(LITERAL)) {
				offenders.push(
					`${relative(REPO_ROOT, file).replace(/\\/g, "/")}: ${match[0]}`
				);
			}
		}

		expect(offenders).toEqual([]);
		expect(collectSourceFiles().length).toBeGreaterThan(20);
	});
});
