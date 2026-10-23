import type { StateMap } from "../types";
import stateTree from "./state.generated";

export { stateTree };

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type StateNode = Record<string, any>;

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
			const value = result.value;
			if (
				value &&
				typeof value === "object" &&
				Object.keys(value).length > 0
			) {
				current = value;
			} else {
				current = result;
			}
		} else {
			return undefined;
		}
	}

	return current as StateMap;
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
