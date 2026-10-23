import { defaultConfig, formatText } from "@webgal/language-core";
import type { FormatConfig } from "@webgal/language-core";
import type { URI } from "vscode-uri";

async function loadFormatConfig(documentUri: URI): Promise<FormatConfig> {
	const uriPath =
		documentUri.scheme === "file" ? documentUri.fsPath : documentUri.path;

	if (!uriPath) {
		return defaultConfig;
	}

	const isNodeRuntime =
		typeof process !== "undefined" &&
		!!process.versions &&
		!!process.versions.node;

	if (!isNodeRuntime) {
		return defaultConfig;
	}

	const [path, fs] = await Promise.all([import("path"), import("fs")]);
	let currentDir = path.dirname(uriPath);
	while (currentDir) {
		const configPath = path.join(currentDir, "fmt.json");
		try {
			if (fs.existsSync(configPath)) {
				const content = fs.readFileSync(configPath, "utf-8");
				const userConfig = JSON.parse(content);
				return { ...defaultConfig, ...userConfig };
			}
		} catch {
			// 配置损坏时退回默认值即可：LSP 走 stdio，绝不能往 stdout 打日志
		}
		const parentDir = path.dirname(currentDir);
		if (parentDir === currentDir) {
			break;
		}
		currentDir = parentDir;
	}
	return defaultConfig;
}

export async function formatDocumentText(
	text: string,
	documentUri: URI
): Promise<string> {
	const config = await loadFormatConfig(documentUri);
	return formatText(text, config);
}

export { loadFormatConfig, FormatConfig, defaultConfig };
