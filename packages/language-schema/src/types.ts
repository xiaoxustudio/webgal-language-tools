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
