/**
 * 引擎状态树的类型。
 *
 * 定义放在本包内（而不是 `@webgal/language-core`），是因为
 * `state.ts` / `state.generated.ts` 需要它们，而本包**不依赖 core** ——
 * 依赖方向只能是 core → schema。core 的 `types.ts` 会 type-only 再导出一次，
 * 保证老的 `import type { StateMap } from "@webgal/language-core"` 仍然可用。
 */

export interface StateMap {
	key: string;
	description: string;
	type?: {
		key: string;
		description: string;
	};
	value?: StateMap | Record<string, StateMap> | string;
	__WG$key?: string;
	__WG$description?: string;
}

export type StateTreeMember = StateMap | string;

export type StateTree = Record<string, Record<string, StateTreeMember>>;
