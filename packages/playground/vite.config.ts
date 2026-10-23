import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

const devServerUrl = (): Plugin => ({
	name: "webgal-dev-server-url",
	apply: "serve",
	configureServer(server) {
		server.httpServer?.once("listening", () => {
			const address = server.httpServer?.address();
			const port =
				typeof address === "object" && address
					? address.port
					: (server.config.server.port ?? 5173);
			console.log(
				`\n  WebGAL Playground ready: http://localhost:${port}${server.config.base}\n`
			);
		});
	}
});

export default defineConfig({
	plugins: [react(), devServerUrl()],
	base: "/webgal-language-tools/",
	ssr: {
		external: ["fs", "fs/promises", "path", "url"]
	},
	build: {
		rolldownOptions: {
			external: ["fs", "fs/promises", "path", "url"]
		}
	},
	logLevel: "error"
});
