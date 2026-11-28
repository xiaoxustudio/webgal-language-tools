#!/bin/sh
# 清掉所有 workspace 的构建产物（build / dist）。
# 用 glob 覆盖 packages/*，新增包时不用改这里。
pnpm dlx rimraf "packages/*/build" "packages/*/dist"
