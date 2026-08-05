# 开发迭代工作流

所有用户请求的功能、缺陷修复、交互调整和会影响发布产物的文档改动，都必须同时遵循 OpenSpec 与 Superpowers 流程。没有完成其中任一流程，不得开始实现或声称完成。

## 1. OpenSpec（先于实现）

1. 在仓库根目录运行 `openspec list`，确认是否已有对应的活动变更。
2. 没有对应变更时，使用 `openspec new change <kebab-case-name>` 建立变更；按 CLI 的 `openspec status` 与 `openspec instructions` 生成并完成 proposal、design、specs、tasks 等实现前置工件。
3. 只在变更达到 apply-ready 状态后，才可开始改动产品代码；实现时按任务清单逐项勾选。
4. 实现完成后运行 `openspec validate <change-name> --strict`。需要同步主规格或归档时，使用 OpenSpec 相应流程，不凭记忆手工替代。

## 2. Superpowers（贯穿迭代）

1. 新功能或交互设计：先使用 `superpowers:brainstorming`，在得到确认后使用 `superpowers:writing-plans` 和 `superpowers:executing-plans`。
2. 缺陷或异常：先使用 `superpowers:systematic-debugging` 定位，再实施修复。
3. 任何代码或行为改动：使用 `superpowers:test-driven-development`，先建立会失败的回归测试，再实现最小修复。
4. 准备提交、宣称完成或发起合并前：使用 `superpowers:verification-before-completion`，运行与改动范围匹配的完整验证。
5. 已完成分支：使用 `superpowers:finishing-a-development-branch`，由用户决定合并、创建 PR 或保留分支；不得自行合并或推送。

## 3. 可追溯性

- 在每次迭代的提交中保留对应的 OpenSpec 工件与必要测试。
- 在交付说明中写明 OpenSpec 变更名、验证命令及其结果。
- 仅纯阅读、回答问题或不改变仓库内容的操作可不创建变更；一旦进入开发迭代，以上规则立即生效。
