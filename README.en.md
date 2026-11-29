# webgal-language-tools

English | [中文](./README.md)

> ⚡ Provides language support for WebGAL scripts, based on [Volar.js](https://volarjs.dev/)

## Packages

| packages                                                | Version                                                                   | Description                                                    |
| :------------------------------------------------------ | :------------------------------------------------------------------------ | :------------------------------------------------------------- |
| [@webgal/language-core](./packages/language-core)       | ![NPM Version](https://img.shields.io/npm/v/%40webgal%2Flanguage-core)    | Language kernel: Lexer / Parser / Binder / Project / Formatter |
| [@webgal/language-schema](./packages/language-schema)   | ![NPM Version](https://img.shields.io/npm/v/%40webgal%2Flanguage-schema)  | Command & engine state tables (dependency-free)                |
| [@webgal/protocol](./packages/protocol)                 | ![NPM Version](https://img.shields.io/npm/v/%40webgal%2Fprotocol)         | Custom LSP protocol contract (method names and types)          |
| [@webgal/language-service](./packages/language-service) | ![NPM Version](https://img.shields.io/npm/v/%40webgal%2Flanguage-service) | Pure language service (no LSP / I/O)                           |
| [@webgal/language-client](./packages/language-client)   | ![NPM Version](https://img.shields.io/npm/v/%40webgal%2Flanguage-client)  | Client integration: VFS / Monaco / syntax and themes           |
| [@webgal/language-server](./packages/language-server)   | ![NPM Version](https://img.shields.io/npm/v/%40webgal%2Flanguage-server)  | LSP language server                                            |
| [playground](./packages/playground)                     |                                                                           | Demo                                                           |

| extension                                        | Description      |
| :----------------------------------------------- | :--------------- |
| [vscode-extension](./extension/vscode-extension) | VSCode extension |

## Quick Start

### VSCode Users

Install the [webgal-for-vscode](https://marketplace.visualstudio.com/items?itemName=Xuran1783558957.webgal-for-vscode) extension.

### Monaco Users

We provide two ways to use WebGAL language services in `Monaco`.

The examples are based on monaco-editor and @monaco-editor/react.

##### WebSocket Mode

> [!WARNING]
> Note: you need to pin the `monaco-editor` version: `npm i monaco-editor@npm:@codingame/monaco-vscode-editor-api@26.1.1`
>
> - If you hit monaco version mismatch type errors during build, ensure all monaco-vscode packages are locked to 26.1.1 and use pnpm.overrides at the workspace root to enforce it.

- Connect to a local language server via WebSocket, suitable for separated frontend and backend projects.

Start the language server:

If you are using this repo source:

```bash
pnpm dev:nlsp-ws
```

If you are using the package directly:

```bash
npm i @webgal/language-server
```

```bash
npx webgal-lsp --ws --wsPort=5882 --wsPath=/webgal-lsp
```

Frontend example (with @monaco-editor/react):

Create a `vite` project and install dependencies:

```bash
npm i @webgal/language-client
```

> Browser/Monaco integration (Monaco bootstrap, VFS, grammars and themes) lives in
> `@webgal/language-client`. `@webgal/language-service` is the pure language layer
> used inside the language server; a frontend does not need it directly.

Then put the following in `App.tsx` (install other dependencies yourself):

```ts
import { useEffect, useRef } from "react";
import Editor from "@monaco-editor/react";
import * as monaco from "monaco-editor";
import {
	createMemoryFileSystem,
	initWebgalMonaco,
	createWebgalMonacoLanguageClient
} from "@webgal/language-client/monaco";

await initWebgalMonaco();

export function WebgalEditor() {
  const clientRef = useRef<{ webSocket: WebSocket } | null>(null);
  const vfsRef = useRef(
    createMemoryFileSystem({
      root: "file:///project",
    })
  );

  useEffect(() => {
    void vfsRef.current.applyChanges([
      { type: "mkdir", path: "file:///project/game" },
      { type: "mkdir", path: "file:///project/game/scene" },
      { type: "writeFile", path: "file:///project/game/config.txt", content: "Game_name:Demo\n" },
      { type: "writeFile", path: "file:///project/game/scene/start.txt", content: "setVar:heroine=WebGAL;\n" },
    ]);
    return () => {
      clientRef.current?.webSocket?.close();
    };
  }, []);

  return (
    <Editor
      height="70vh"
      defaultLanguage="webgal"
      path="file:///project/game/scene/start.txt"
      defaultValue={"setVar:heroine=WebGAL;\n"}
      onMount={async (editor: monaco.editor.IStandaloneCodeEditor) => {
        if (clientRef.current) return;
        clientRef.current = createWebgalMonacoLanguageClient({
          languageServerUrl: "ws://localhost:5882/webgal-lsp",
          editor,
          virtualFileSystem: vfsRef.current,
        });
      }}
    />
  );
}
```

##### Basic Usage: VFS File Operations

```ts
import { createMemoryFileSystem } from "@webgal/language-client/monaco";

const vfs = createMemoryFileSystem({ root: "file:///game" });

await vfs.mkdir("file:///game/scene");
await vfs.writeFile("file:///game/config.txt", "Game_name:Demo\n");
await vfs.writeFile("file:///game/scene/start.txt", "setVar:heroine=WebGAL;\n");
await vfs.rename(
	"file:///game/scene/start.txt",
	"file:///game/scene/intro.txt"
);
await vfs.deletePath("file:///game/scene/intro.txt");
```

##### Advanced Usage: Managing Files and Active States with Workspace

```ts
import * as monaco from "monaco-editor";
import {
	createMemoryFileSystem,
	createWebgalMonacoWorkspace
} from "@webgal/language-client/monaco";

const editor = monaco.editor.create(document.getElementById("editor")!);
const vfs = createMemoryFileSystem({ root: "file:///game" });
const workspace = createWebgalMonacoWorkspace({
	editor,
	vfs,
	rootPath: "file:///game"
});

await vfs.writeFile("file:///game/scene/start.txt", "setVar:heroine=WebGAL;\n");
await workspace.openFile("file:///game/scene/start.txt");
workspace.setActivePath("file:///game/scene/start.txt");
const displayPath = workspace.getDisplayPath("file:///game/scene/start.txt");
```

##### Advanced Usage: Backend with Real File System and Feature Toggle

The server supports passing feature toggle configuration via `StartServerOptions`
(all features are enabled when omitted).

```ts
import {
	createConnection,
	createServer,
	createSimpleProject
} from "@volar/language-server/node";
import { startServer } from "@webgal/language-server/node";
import type { StartServerOptions } from "@webgal/language-server";

const options: StartServerOptions = {
	features: {
		completion: true,
		hover: true,
		documentLink: true,
		diagnostics: true,
		formatting: false
	}
};

// useClientVfs=true: file access is delegated to the client (see the VFS below)
startServer(
	createConnection(),
	true,
	createServer,
	createSimpleProject,
	options
);
```

The client side owns the real file system: with `useClientVfs` the server asks the
client for files through `client/vfs/*` style requests.

```ts
import path from "path";
import { createNodeFileSystem } from "@webgal/language-client/node";
import {
	createWebgalClientHandlers,
	registerWebgalClientHandlers
} from "@webgal/language-client";

const vfs = createNodeFileSystem({
	root: path.resolve(process.cwd(), "game")
});

registerWebgalClientHandlers(
	connection, // your LSP client connection
	createWebgalClientHandlers({ vfs })
);
```

> Importing `@webgal/language-server/node` never starts a server; the `webgal-lsp`
> command goes through `@webgal/language-server/cli`. The library API is also
> available directly: `startWebSocketServer(getWsOptions(["--wsPort=5882"]))`.

##### Browser Mode

- Start the language server in the browser via `Web Worker`, and communicate with the frontend language client without a backend.

Create a local Worker entry file (e.g. `src/webgal-lsp.worker.ts`)

```ts
import { startServer } from "@webgal/language-server/browser";

startServer();
```

The logic is roughly the same as the `websocket` mode:

```ts
import { useEffect, useRef } from "react";
import Editor from "@monaco-editor/react";
import * as monaco from "monaco-editor";
import {
  initWebgalMonaco,
  createWebgalMonacoLanguageClientWithWorker,
  createMemoryFileSystem
} from "@webgal/language-client/monaco";

export function WebgalEditor() {
  const clientRef = useRef<{ worker: Worker } | null>(null);
  const vfsRef = useRef(
    createMemoryFileSystem({
      root: "file:///game",
    })
  );

  useEffect(() => {
    void vfsRef.current.applyChanges([
      { type: "mkdir", path: "file:///game/scene" },
      { type: "writeFile", path: "file:///game/config.txt", content: "Game_name:Demo\n" },
      { type: "writeFile", path: "file:///game/scene/start.txt", content: "setVar:heroine=WebGAL;\n" },
    ]);
    return () => {
      clientRef.current?.worker?.terminate();
    };
  }, []);

  return (
    <Editor
      height="70vh"
      defaultLanguage="webgal"
      path="file:///game/scene/start.txt"
      defaultValue={"setVar:heroine=WebGAL;\n"}
      onMount={async (editor: monaco.editor.IStandaloneCodeEditor) => {
        await initWebgalMonaco();
        if (clientRef.current) return;
        const worker = new Worker(
          new URL("./webgal-lsp.worker.ts", import.meta.url),
          { type: "module" }
        );
        clientRef.current = createWebgalMonacoLanguageClientWithWorker({
          worker,
          editor,
          virtualFileSystem: vfsRef.current,
        });
      }}
    />
  );
}
```

For more information, please refer to [Playground](https://github.com/xiaoxustudio/webgal-language-tools/tree/master/packages/playground).

## Releasing

### npm packages (`@webgal/*`)

Prerequisites: `npm whoami` returns your username after `npm login`; the working
tree is clean (`git status` shows nothing).

```bash
pnpm install
pnpm build
pnpm test

# 1) Bump versions. --no-private is required: without it the VS Code extension (2.x)
#    and the playground are bumped to the same version number too
npx lerna version <version> --no-private --no-push

# 2) Review, then push (lerna already created local tags)
git log -1 --stat
git push --follow-tags

# 3) Publish (add --otp=<code> when 2FA is enabled)
npx lerna publish from-git --yes
```

- All six packages declare `prepublishOnly: pnpm run build`, so publishing without a
  prior build cannot ship an empty tarball (`files` is only `build/**`).
- `from-git` publishes only packages tagged at HEAD; `from-package` publishes any
  version missing from the registry and **skips** ones that already exist locally —
  do not use it for a first release.
- Do **not** name root scripts `publish` / `release` / `pack`: the first two collide
  with npm lifecycle hooks (they run when `lerna publish` finishes). Extension
  scripts therefore carry the `:vsc` suffix.
- Publish order follows the dependency graph: `language-schema` / `protocol` →
  `language-core` → `language-service` / `language-server` / `language-client`.

> The first release of a new package hits CDN warm-up: `npm view` may 404 briefly,
> while `/<pkg>/<version>` and the tarball already resolve. It settles in minutes.

### VS Code extension

The extension is not published to npm; `release-vscode.yml` packages and publishes it
to the Marketplace:

```bash
# first set extension/vscode-extension/package.json version to the target version
git tag vscode-v<version>
git push origin vscode-v<version>
```

- The tag **must be pushed with git**: creating it from the Releases page only fires
  `create`/`release`, never this workflow.
- If publishing fails midway, use **Run workflow** (`workflow_dispatch`) on the
  Actions page and pass that tag — no need to delete and re-push it.

## License

[MPL 2.0](./LICENSE) License
