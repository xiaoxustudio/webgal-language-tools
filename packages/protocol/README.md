# @webgal/protocol

[English](./README.en.md) | 中文

WebGAL 语言工具链的**自定义 LSP 协议契约**：server → client 的请求方法名、
请求/响应类型，以及 client → server 的通知名。

本包**零依赖**（不 import `@volar/*`、不 import `node:*`、不 import 其他 workspace
包），因此语言服务器、VS Code 扩展、Monaco 宿主与 playground 都能安全依赖它。
它的存在只为一件事：**同一份契约只有一个来源**。

## 内容

```ts
import { ClientMethod, ServerNotification } from "@webgal/protocol";

// server → client 的自定义请求（值就是线上的方法名）
ClientMethod.readFile; // "client/vfs/readFile"
ClientMethod.getAllTextWithScene; // "client/getAllTextWithScene"

// client → server 的通知
ServerNotification.updateConfiguration; // "webgal/updateConfiguration"
```

`WebGalClientProtocol` 用 `ClientMethod.*` 作计算属性名声明每个请求的签名；
client 侧实现这个接口，server 侧按它取参数与返回类型。新增一个请求时只需改
本包一处，另一端由 TypeScript 报错驱动。

## 命名约定

- 自定义 **请求**（server → client）保留历史 `client/` 前缀
  （如 `client/FJoin` / `client/FStat`）—— 改值会破坏已发布的客户端，
  因此只把方法名收口到 `ClientMethod`，前缀暂不统一。
- 自定义 **通知**（client → server）使用 `webgal/` 前缀。
- 标准 LSP 方法名由规范定义，见 `StandardClientRequest`。

## 安装

```bash
npm i @webgal/protocol
```

## 仓库

https://github.com/xiaoxustudio/webgal-language-tools/tree/main/packages/protocol
