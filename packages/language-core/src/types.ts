export class RuntimeVariable {
	public reference?: number;
	public desc?: "Array" | "Object" | string;
	public get value() {
		return this._value;
	}

	public set value(value: IRuntimeVariableType) {
		this._value = value;
	}

	constructor(
		public readonly name: string,
		private _value: IRuntimeVariableType
	) {}
}

export type IRuntimeVariableType =
	number | boolean | string | RuntimeVariable[];

export type StageSyncMessage = Record<string, unknown> & {
	GameVar?: Record<string, IRuntimeVariableType>;
};

export enum DebugCommand {
	JUMP,
	SYNCFC,
	SYNCFE,
	EXE_COMMAND,
	REFETCH_TEMPLATE_FILES
}

export interface IDebugMessage {
	event: string;
	data: {
		command: DebugCommand;
		sceneMsg: {
			sentence: number;
			scene: string;
		};
		message: string;
		stageSyncMsg: StageSyncMessage;
	};
}

export interface IVToken {
	word: string;
	position?: { line: number; character: number };
	input?: string;
	value?: string;
	desc?: string;
	isGlobal?: boolean;
	isGetUserInput?: boolean;
}

export interface IVChooseToken {
	options: {
		text: string;
		value: string;
	}[];
	line: number;
}

type IMapValue = Record<string, IVToken[]>;

type IChooseMapValue = Record<number, IVChooseToken>;

export interface IDepItem {
	fileName: string;
	command: string;
	position: { line: number; character: number };
	line: number;
}

export interface IDefinetionMap {
	label: IMapValue;
	setVar: IMapValue;
	choose: IChooseMapValue;
	deps: IDepItem[];
}

export interface FileAccessor {
	isWindows: boolean;
	readFile(path: string): Promise<Uint8Array>;
	writeFile(path: string, contents: Uint8Array): Promise<void>;
}

export type DirectoryEntry = {
	name: string;
	isDirectory: boolean;
};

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
