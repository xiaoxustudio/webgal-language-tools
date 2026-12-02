import type { StateMap } from "./types";
import stateTree from "./state.generated";

export { stateTree };

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type StateNode = Record<string, any>;

/** `.value` 是非空对象时下钻（子接口真正装在这里） */
const descend = (node: StateNode): StateNode => {
	const value = node.value;
	return value && typeof value === "object" && Object.keys(value).length > 0
		? value
		: node;
};

/** 属性节点（有 `key`）与接口节点（只有 `__WG$*` + 子项）的区别 */
const isMemberNode = (node: StateNode): boolean => typeof node.key === "string";

/**
 * 按属性路径在引擎状态树里定位节点。
 *
 * 入参形如 `["stage", "bgm", "src"]`（对应脚本里的 `$stage.bgm.src`），
 * 数组为空或路径不存在时返回 `undefined`。
 *
 * 语义细节（改动前请先看 `tests/stateTree.test.ts`）：
 *
 * - 中途遇到「`value` 是非空对象」的节点，会先下钻到 `value` 再继续，
 *   因为 `value` 里装的才是展开后的子接口。
 * - 因此走到某个 StateMap 叶节点上再取 `.key` / `.value` 时，会取到该节点
 *   **自身的** `key` / `value` 字段而不是继续下钻 —— `$arg.key` 就是这个效果。
 *
 * ⚠️ 返回的是**共享单例**里的节点，调用方不得原地修改（旧实现走 JSON-RPC
 * 序列化天然是副本，直接调用后不再是）。需要删改元数据时先做浅拷贝。
 */
export const getState = (
	propertiesArray: string[],
	prev: StateNode = stateTree
): StateMap | undefined => {
	if (!propertiesArray || propertiesArray.length === 0) {
		return undefined;
	}

	let current: StateNode = prev;
	for (const curr of propertiesArray) {
		const result = current[curr];
		if (result) {
			current = descend(result);
		} else {
			return undefined;
		}
	}

	return current as StateMap;
};

/**
 * 定位**最后一段对应的属性节点**，并带回它的子项。
 *
 * `getState` 会在最后一段也下钻到 `.value`，这对补全是对的（要子项列表），
 * 但 hover 需要的是属性节点本身（有 `key` / `description` / `type`）。
 * 直接用 `getState` 拿分支节点（如 `$stage.bgm`）会得到「子项集合」，
 * 于是拿不到描述 —— 曾经的 hover 打印 `undefined` 就是这条。
 *
 * 返回：
 * - `node`：属性节点；顶层接口（`stage` / `userData`）没有 `key`，只有 `__WG$*`
 * - `children`：分支节点的子项（属性节点的 `value` 对象，或接口节点自身的键）
 */
export interface ResolvedState {
	node: StateMap;
	children?: Record<string, StateMap>;
}

export const resolveState = (
	propertiesArray: string[],
	prev: StateNode = stateTree
): ResolvedState | undefined => {
	if (!propertiesArray || propertiesArray.length === 0) {
		return undefined;
	}

	let current: StateNode = prev;
	for (const segment of propertiesArray.slice(0, -1)) {
		const result = current[segment];
		if (!result) {
			return undefined;
		}
		current = descend(result);
	}

	const node = current[propertiesArray[propertiesArray.length - 1]!];
	if (!node) {
		return undefined;
	}

	const value = node.value;
	if (value && typeof value === "object" && Object.keys(value).length > 0) {
		return {
			node: node as StateMap,
			children: value as Record<string, StateMap>
		};
	}
	if (isMemberNode(node)) {
		return { node: node as StateMap };
	}

	// 顶层接口节点（stage / userData）：自身就是子项集合
	const children: Record<string, StateMap> = {};
	for (const [key, child] of Object.entries(node)) {
		if (!key.startsWith("__WG$")) {
			children[key] = child as StateMap;
		}
	}
	return {
		node: node as StateMap,
		children: Object.keys(children).length > 0 ? children : undefined
	};
};

/**
 * 浅拷贝一个状态树节点并去掉 `__WG$*` 元数据。
 *
 * `__WG$key` / `__WG$description` 是接口级节点的元信息，补全列表里不该出现，
 * 而 hover 还需要它们 —— 于是由调用方决定剥不剥。这里返回新对象，避免
 * 落到上面那条「不得原地修改」的红线。
 */
export const stripStateMeta = <T extends object>(node: T): T => {
	const copy = { ...node } as Record<string, unknown>;
	delete copy.__WG$key;
	delete copy.__WG$description;
	return copy as T;
};
