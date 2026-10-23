# playground

WebGAL 语言服务的演示应用，基于 Vite + React + Monaco Editor

## 本地运行

在仓库根目录执行（同时启动 Vite 与 WebSocket 语言服务器）：

```bash
pnpm install
pnpm dev
```

只启动前端、不启动语言服务器：

```bash
pnpm dev:web
```

或在本包目录执行：

```bash
pnpm install
pnpm dev:ws
```

单独启动前端（自动回退到 Worker 内语言服务）：

```bash
pnpm dev
```

## 构建

```bash
pnpm build
```

## 仓库

https://github.com/xiaoxustudio/webgal-language-tools/tree/main/packages/playground
