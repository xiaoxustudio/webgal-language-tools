import * as Net from "net";
import { fsAccessor, setFsAccessor } from "@webgal/language-core";
import { DebugSession } from "./debugSession";

let port = 0;

const args = process.argv.slice(2);
args.forEach(function (val) {
	const portMatch = /^--server=(\d{4,5})$/.exec(val);
	if (portMatch) {
		port = parseInt(portMatch[1], 10);
	}
});

const start = async () => {
	const { createNodeFileAccessor } =
		await import("@webgal/language-client/node");
	setFsAccessor(createNodeFileAccessor());

	if (port > 0) {
		console.error(`waiting for debug protocol on port ${port}`);
		Net.createServer((socket) => {
			console.error(">> accepted connection from client");
			socket.on("end", () => {
				console.error(">> client connection closed\n");
			});
			const session = new DebugSession(fsAccessor);
			session.setRunAsServer(true);
			session.start(socket, socket);
		}).listen(port);
	} else {
		const session = new DebugSession(fsAccessor);
		process.on("SIGTERM", () => {
			session.shutdown();
		});
		session.start(process.stdin, process.stdout);
	}
};

void start();
