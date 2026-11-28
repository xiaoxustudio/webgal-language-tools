#!/bin/sh
# 重装依赖：清掉所有 workspace 的 node_modules 与锁文件后重装。
# 用 glob 覆盖 packages/* 与 extension/*，新增包时不用改这里。
pnpm dlx rimraf \
	node_modules \
	"packages/*/node_modules" \
	"extension/*/node_modules" \
	pnpm-lock.yaml
pnpm install
