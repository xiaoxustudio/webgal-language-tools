import { defineConfig } from "tsdown";

export default defineConfig({
	entry: {
		// 进程入口：唯一读 process.argv 的地方
		cli: "src/cli.ts",
		// 库出口：没有任何启动副作用
		node: "src/node.ts",
		browser: "src/browser.ts",
		"browser-worker": "src/browser.worker.ts",
		utils: "src/utils/index.ts"
	},
	format: ["esm", "cjs"],
	dts: { sourcemap: true },
	outDir: "build",
	fixedExtension: true,
	deps: {
		neverBundle: ["fs", "fs/promises", "path", "url"]
	}
});
