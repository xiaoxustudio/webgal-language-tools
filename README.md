# webgal-language-tools

[English](./README.en.md) | 中文

> ⚡提供 WebGAL 脚本的语言支持，基于 [Volar.js](https://volarjs.dev/)

## Packages

| packages                                                | 版本                                                                      | 描述                                                    |
| :------------------------------------------------------ | :------------------------------------------------------------------------ | :------------------------------------------------------ |
| [@webgal/language-core](./packages/language-core)       | ![NPM Version](https://img.shields.io/npm/v/%40webgal%2Flanguage-core)    | 语言内核：Lexer / Parser / Binder / Project / Formatter |
| [@webgal/language-schema](./packages/language-schema)   | ![NPM Version](https://img.shields.io/npm/v/%40webgal%2Flanguage-schema)  | 命令表与引擎状态表（零依赖，可单独使用）                |
| [@webgal/protocol](./packages/protocol)                 | ![NPM Version](https://img.shields.io/npm/v/%40webgal%2Fprotocol)         | 自定义 LSP 协议契约（方法名与类型）                     |
| [@webgal/language-service](./packages/language-service) | ![NPM Version](https://img.shields.io/npm/v/%40webgal%2Flanguage-service) | 纯语言服务（无 LSP / I/O）                              |
| [@webgal/language-client](./packages/language-client)   | ![NPM Version](https://img.shields.io/npm/v/%40webgal%2Flanguage-client)  | 客户端集成：VFS / Monaco / 语法与主题                   |
| [@webgal/language-server](./packages/language-server)   | ![NPM Version](https://img.shields.io/npm/v/%40webgal%2Flanguage-server)  | LSP 语言服务器                                          |
| [playground](./packages/playground)                     |                                                                           | 演示                                                    |

| extension                                        | 描述        |
| :----------------------------------------------- | :---------- |
| [vscode-extension](./extension/vscode-extension) | VSCode 扩展 |

## 快速开始

### VSCode 用户

安装 [webgal-for-vscode](https://marketplace.visualstudio.com/items?itemName=Xuran1783558957.webgal-for-vscode) 扩展。

### Monaco 用户

> [!WARNING]
> 注意：我们需要指定`monaco-editor`的版本 ：`npm i monaco-editor@npm:@codingame/monaco-vscode-editor-api@26.1.1`
>
> - 如果构建出现 monaco 版本不一致的类型报错，请确保 monaco-vscode 相关依赖版本统一为 26.1.1，并在仓库根目录使用 pnpm.overrides 进行锁定。

我们提供在 `Monaco` 中使用 WebGAL 语言服务的两种启动方式。

示例基于 monaco-editor 与 @monaco-editor/react

##### WebSocket 模式

- 通过 WebSocket 连接到本地语言服务器，适用于前后端分离的项目。

启动语言服务器：

如果你是基于本项目源码（仅启动语言服务器）

```bash
pnpm dev:nlsp-ws
```

如果你是独立项目，直接使用语言服务器包：

```bash
npm i @webgal/language-server
```

```bash
npx webgal-lsp --ws --wsPort=5882 --wsPath=/webgal-lsp
```

前端示例（使用 @monaco-editor/react）：

新建一个 `vite` 前端项目后，安装依赖：

```bash
npm i @webgal/language-client
```

> 浏览器/Monaco 侧的集成能力（Monaco 初始化、VFS、语法与主题资源）都在
> `@webgal/language-client`；`@webgal/language-service` 是纯语言逻辑，
> 由语言服务器在内部使用，前端不需要直接装它。

然后在主界面`App.tsx`写入以下内容（其他依赖自行安装）：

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

###### 基础用法：VFS 文件操作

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

###### 进阶用法：使用 Workspace 管理文件与激活状态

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

###### 进阶用法：后端接入真实文件系统并控制功能开关

服务端支持通过 `StartServerOptions` 传递功能开关配置（不传则全部启用）。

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

// 第二个参数 useClientVfs=true ：文件读写交给客户端（见下面的 VFS）
startServer(
	createConnection(),
	true,
	createServer,
	createSimpleProject,
	options
);
```

客户端一侧提供真实文件系统：`useClientVfs` 打开后，服务端会通过
`client/vfs/*` 等请求向客户端要文件，所以 VFS 由客户端持有。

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
	connection, // 你的 LSP 客户端连接
	createWebgalClientHandlers({ vfs })
);
```

> 导入 `@webgal/language-server/node` **不会启动服务器**；`webgal-lsp` 命令行走的是
> `@webgal/language-server/cli`。也可以直接用库接口：
> `startWebSocketServer(getWsOptions(["--wsPort=5882"]))`。

##### 浏览器模式

- 通过 `Web Worker` 在浏览器中启动语言服务器，并与前端语言客户端通信，无需后端。

创建本地 Worker 入口文件（例如 `src/webgal-lsp.worker.ts`）

```ts
import { startServer } from "@webgal/language-server/browser";

startServer();
```

大概逻辑和`websocket`模式差不多：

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

更多信息请参考 [Playground](https://github.com/xiaoxustudio/webgal-language-tools/tree/master/packages/playground)

## 发版

### npm 包（`@webgal/*`）

前置条件：`npm login` 后 `npm whoami` 能返回用户名；工作区干净（`git status` 无改动）。

```bash
pnpm install
pnpm build
pnpm test

# 1) 升版本。--no-private 必须带：否则 VS Code 扩展（2.x）与 playground
#    会被一起改成同一个版本号
npx lerna version <版本号> --no-private --no-push

# 2) 确认改动后推送（lerna 已生成本地 tag）
git log -1 --stat
git push --follow-tags

# 3) 发布（开启 2FA 时追加 --otp=<六位码>）
npx lerna publish from-git --yes
```

- 六个包都配置了 `prepublishOnly: pnpm run build`，即使忘记构建也不会发出空包
  （包的 `files` 只有 `build/**`）。
- `from-git` 只发布「当前 HEAD 上有 tag」的包；`from-package` 只发布 registry 上
  缺失的版本，会**跳过**本地版本已存在的包 —— 新包首发时别用它。
- 根目录**不要**放名为 `publish` / `release` / `pack` 的脚本：前两个会和 npm 的
  生命周期撞名（`lerna publish` 结束时会顺带执行），扩展相关脚本因此统一带
  `:vsc` 后缀。
- 发布顺序由依赖拓扑决定：`language-schema` / `protocol` → `language-core`
  → `language-service` / `language-server` / `language-client`。

> 首次发布会遇到 CDN 预热：新包名的 `npm view` 可能短暂 404，但版本级接口
> `/<pkg>/<version>` 与 tarball 已可下载，几分钟后恢复正常。

### VS Code 扩展

扩展不走 npm，由 `release-vscode.yml` 负责打包并发布到 Marketplace：

```bash
# 先把 extension/vscode-extension/package.json 的 version 改成目标版本
git tag vscode-v<版本>
git push origin vscode-v<版本>
```

- **必须用 `git push` 推 tag**：在 Releases 页面创建 tag 只会触发 `create`/`release`
  事件，不会触发这个 workflow。
- 发布中途失败时，可在 Actions 页面 **Run workflow**（`workflow_dispatch`）并填入该
  tag 补发，不必删 tag 重推。

## 许可证

[MPL 2.0](./LICENSE) 许可证
