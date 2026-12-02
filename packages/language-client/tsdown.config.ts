import { defineConfig } from "tsdown";

export default defineConfig({
	entry: [
		"src/index.ts",
		"src/node.ts",
		"src/monaco/index.ts",
		"src/syntaxes.ts",
		"src/themes.ts"
	],
	format: ["esm", "cjs"],
	dts: { sourcemap: true },
	outDir: "build",
	fixedExtension: true,
	deps: {
		neverBundle: ["monaco-editor", "vscode"]
	}
});
