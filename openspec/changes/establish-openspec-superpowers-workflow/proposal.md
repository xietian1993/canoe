## Why

开发迭代缺少一个可检查、可追溯的统一流程，规格、任务、测试与交付之间容易失去关联。现在将 OpenSpec 和 Superpowers 固化到仓库，确保每次有代码或发布影响的迭代都有明确规格与验证证据。

## What Changes

- 初始化 OpenSpec 仓库结构，并安装适用于 Codex 的 OpenSpec 工作技能。
- 新增仓库级 `AGENTS.md`，要求开发迭代先创建或选择 OpenSpec 变更，完成规格与任务后才开始实现。
- 将 Superpowers 的设计、排障、TDD、验证和分支收尾步骤纳入同一规则。
- 规定提交和交付说明必须保留 OpenSpec 变更名与验证证据。

## Capabilities

### New Capabilities

- `spec-driven-iteration-governance`: 为所有开发迭代提供 OpenSpec 与 Superpowers 的可执行工作流和可追溯性要求。

### Modified Capabilities

- 无。

## Impact

- 新增 `.codex/skills/openspec-*` 工作技能、`openspec/` 规划目录和 `AGENTS.md`。
- 不改变小程序运行时逻辑、接口或用户数据。
