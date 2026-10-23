import { RESOURCE_TYPES, type ResourceType } from "../ast/types";

export const languageId = "webgal";
export const languageConfigId = "webgal-config";

export const RESOURCE_EXTENSIONS: Record<ResourceType, readonly string[]> = {
	animation: ["json"],
	background: ["png", "jpg", "jpeg", "webp", "mp4", "webm", "mkv"],
	bgm: ["mp3", "ogg", "opus", "wav"],
	figure: ["png", "jpg", "jpeg", "webp", "json"],
	scene: ["txt"],
	tex: ["png", "webp"],
	video: ["mp4", "webm", "mkv"],
	vocal: ["mp3", "ogg", "opus", "wav"]
};

export const EXT_RESOURCE_TYPE: Record<string, ResourceType> = {
	json: "animation",
	png: "background",
	jpg: "background",
	jpeg: "background",
	webp: "background",
	mp4: "video",
	webm: "video",
	mkv: "video",
	mp3: "bgm",
	ogg: "bgm",
	opus: "bgm",
	wav: "bgm",
	txt: "scene"
};

/** 按扩展名猜资源类型 */
export const guessResourceType = (path: string): ResourceType =>
	EXT_RESOURCE_TYPE[path.split(".").pop()?.toLowerCase() ?? ""] ??
	"background";

const collectFileExtensions = (): string[] => {
	const extensions = new Set<string>();
	for (const type of RESOURCE_TYPES) {
		for (const extension of RESOURCE_EXTENSIONS[type]) {
			extensions.add(extension);
		}
	}
	return [...extensions];
};

export const RESOURCE_FILE_EXTENSIONS: readonly string[] =
	collectFileExtensions();

export const COMMAND_RESOURCE_TYPE: Record<string, ResourceType> = {
	changeBg: "background",
	changeFigure: "figure",
	changeFigureDiff: "figure",
	bgm: "bgm",
	playVideo: "video",
	video: "video",
	miniAvatar: "figure",
	unlockCg: "background",
	unlockBgm: "bgm",
	playEffect: "vocal",
	changeScene: "scene",
	callScene: "scene",
	choose: "scene"
};

export const POSITIONAL_RESOURCE_TYPE: Record<string, ResourceType> =
	Object.fromEntries(
		Object.entries(COMMAND_RESOURCE_TYPE).filter(
			([, type]) => type !== "scene"
		)
	);

export function getTypeDirectory(command: string, fileName: string) {
	const ext = fileName.split(".").pop()!;
	for (const [name, type] of Object.entries(COMMAND_RESOURCE_TYPE)) {
		if (command === name && RESOURCE_EXTENSIONS[type].includes(ext)) {
			return type;
		}
	}
	for (const type of Object.values(COMMAND_RESOURCE_TYPE)) {
		if (RESOURCE_EXTENSIONS[type].includes(ext)) {
			return type;
		}
	}
	return "scene";
}
