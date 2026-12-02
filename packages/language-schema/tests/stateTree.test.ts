import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { generateStateTree } from "../scripts/gen";
import {
	getState,
	resolveState,
	stateTree,
	stripStateMeta
} from "../src/state";
import stateTreeGenerated from "../src/state.generated";

describe("getState 路径语义", () => {
	const tiny = {
		a: {
			key: "a",
			description: "A",
			value: {
				b: {
					key: "b",
					description: "B",
					value: {
						c: { key: "c", description: "C", value: "string" }
					}
				}
			}
		},
		leafHolder: {
			x: { key: "x", description: "X", value: "string" }
		}
	};

	it("空路径与不存在的路径都返回 undefined", () => {
		expect(getState([], tiny)).toBeUndefined();
		expect(getState(["nope"], tiny)).toBeUndefined();
		expect(getState(["a", "nope"], tiny)).toBeUndefined();
		expect(getState(["a", "b", "c", "deeper"], tiny)).toBeUndefined();
	});

	it("节点带非空对象 value 时先下钻到 value（返回展开后的子接口）", () => {
		expect(getState(["a"], tiny)).toEqual(tiny.a.value);
		expect(getState(["a", "b"], tiny)).toEqual(tiny.a.value.b.value);
	});

	it("value 是字符串（叶子）时返回 StateMap 自身", () => {
		expect(getState(["a", "b", "c"], tiny)).toEqual(tiny.a.value.b.value.c);
		expect(getState(["leafHolder", "x"], tiny)).toEqual(tiny.leafHolder.x);
	});

	it("怪癖：走到 StateMap 上再取 key 会取到该节点自身的 key 字段", () => {
		expect(getState(["leafHolder", "x", "key"], tiny)).toBe("x");
		expect(getState(["arg", "key"])).toBe("value");
	});
});

describe("stateTree 结构不变量", () => {
	it("导入的状态树与 state.ts 暴露的是同一份数据", () => {
		expect(stateTree).toBe(stateTreeGenerated);
	});

	it("脚本里的 $stage / $userData 别名已建立，接口原名不再出现", () => {
		expect(stateTree).toHaveProperty("stage");
		expect(stateTree).toHaveProperty("userData");
		expect(stateTree).not.toHaveProperty("IStageState");
		expect(stateTree).not.toHaveProperty("IUserData");
	});

	it("接口级节点带 __WG$key 元数据，叶子节点不带", () => {
		expect(stateTree.stage.__WG$key).toBe("IStageState");
		expect(stateTree.userData.__WG$key).toBe("IUserData");
		expect(getState(["stage"])).toHaveProperty("__WG$key", "IStageState");

		const leaf = getState(["stage", "bgm", "src"]);
		expect(leaf).toMatchObject({ key: "src", type: { key: "string" } });
		expect(leaf).not.toHaveProperty("__WG$key");
	});

	it("顶层每个节点都是非空对象", () => {
		const entries = Object.entries(stateTree);
		expect(entries.length).toBeGreaterThan(20);
		for (const [name, node] of entries) {
			expect(typeof node, `stateTree.${name} 应该是对象`).toBe("object");
			expect(Object.keys(node as object).length).toBeGreaterThan(0);
		}
	});
});

describe("stripStateMeta", () => {
	it("剥掉 __WG$* 且不修改原节点", () => {
		const original = getState(["stage"])!;
		const stripped = stripStateMeta(original);

		expect(stripped).not.toBe(original);
		expect(stripped).not.toHaveProperty("__WG$key");
		expect(stripped).not.toHaveProperty("__WG$description");
		expect(original).toHaveProperty("__WG$key", "IStageState");
	});

	it("叶子 StateMap 也能安全剥（没有元数据时是纯拷贝）", () => {
		const leaf = getState(["stage", "bgm", "src"])!;
		const copy = stripStateMeta(leaf);
		expect(copy).toEqual(leaf);
		expect(copy).not.toBe(leaf);
	});
});

describe("生成物漂移守卫", () => {
	it("scripts/index.d.ts 重新生成的结果与已提交的生成物一致", () => {
		const typeDef = readFileSync(
			fileURLToPath(new URL("../scripts/index.d.ts", import.meta.url)),
			"utf8"
		);
		const parsed = new Function(
			`return (${generateStateTree("index.d.ts", typeDef)})`
		)() as typeof stateTreeGenerated;

		expect(parsed).toEqual(stateTreeGenerated);
	});

	it("生成物带「请勿手改」抬头，避免有人直接编辑生成文件", () => {
		const committed = readFileSync(
			fileURLToPath(
				new URL("../src/state.generated.ts", import.meta.url)
			),
			"utf8"
		);
		expect(committed.startsWith("/** 由 `pnpm gen`")).toBe(true);
	});

	it("CRLF 检出的 index.d.ts 与 LF 生成同一份产物（跨平台稳定）", () => {
		const typeDef = readFileSync(
			fileURLToPath(new URL("../scripts/index.d.ts", import.meta.url)),
			"utf8"
		).replace(/\r\n?/g, "\n");
		const lf = generateStateTree("index.d.ts", typeDef);
		const crlf = generateStateTree(
			"index.d.ts",
			typeDef.replace(/\n/g, "\r\n")
		);
		expect(crlf).toBe(lf);
	});
});

describe("resolveState：取属性节点（而不是子项集合）", () => {
	it("分支节点：拿到属性节点本身与子项", () => {
		const resolved = resolveState(["stage", "bgm"]);
		expect(resolved).toBeDefined();
		expect(resolved!.node.key).toBe("bgm");
		expect(Object.keys(resolved!.children ?? {})).toEqual([
			"src",
			"enter",
			"volume"
		]);
	});

	it("叶节点：只有节点、没有子项", () => {
		const resolved = resolveState(["stage", "bgm", "volume"]);
		expect(resolved!.node.key).toBe("volume");
		expect(resolved!.node.type?.key).toBe("number");
		expect(resolved!.children).toBeUndefined();
	});

	it("顶层接口：自身就是子项集合", () => {
		const resolved = resolveState(["stage"]);
		expect(resolved!.node.__WG$key).toBe("IStageState");
		expect(Object.keys(resolved!.children ?? {})).toContain("bgm");
	});

	it("路径不存在 / 空路径返回 undefined", () => {
		expect(resolveState(["stage", "nope"])).toBeUndefined();
		expect(resolveState([])).toBeUndefined();
	});

	it("与 getState 的分工：getState 下钻取子项，resolveState 保留属性节点", () => {
		const path = ["stage", "bgm"];
		// getState 会在最后一段下钻到 value —— 补全需要的是它
		expect(Object.keys(getState(path)!)).toContain("src");
		// resolveState 停在属性节点上 —— hover 需要的是它
		expect(resolveState(path)!.node.key).toBe("bgm");
	});
});
