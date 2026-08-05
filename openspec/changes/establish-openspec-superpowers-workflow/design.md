## Context

该小程序已使用 Superpowers 设计文档和计划，但尚未有机器可验证的规格变更入口，也没有仓库级指令要求每次迭代使用这些流程。OpenSpec 1.4.1 已安装在本机，可直接为 Codex 生成工作技能和创建变更工件。

## Goals / Non-Goals

**Goals:**

- 将 OpenSpec 的变更、规格和任务结构保留在版本控制中。
- 为 Codex 提供可发现的 OpenSpec propose、apply、archive、sync 和 explore 技能。
- 以 `AGENTS.md` 把 OpenSpec 与 Superpowers 的调用顺序写成可执行约束。
- 让每次开发迭代的规格、任务、测试和提交能够相互追溯。

**Non-Goals:**

- 不改变小程序功能、运行时依赖、云端服务或用户数据。
- 不自动合并、推送或归档未来的业务分支。
- 不要求纯阅读、问答或无文件改动创建 OpenSpec 变更。

## Decisions

- 使用 OpenSpec 默认的 repo-local `spec-driven` 模式。它将变更工件存储在 `openspec/changes/`，适合当前单仓库小程序；不采用外部规划空间，避免规格与代码分离。
- 通过 `openspec init --tools codex` 安装生成的 `.codex/skills/openspec-*`，而不是手写命令模板。这样未来使用的命令与本机 CLI 版本一致。
- 使用根目录 `AGENTS.md` 作为持久化流程入口。它覆盖新功能、交互改动、缺陷修复和影响发布的文档改动，并把 Superpowers 的情境化技能映射到对应工作阶段。
- 保留空的 `openspec/specs/` 与 `openspec/changes/archive/` 目录占位文件，确保新克隆工作树也具有完整 OpenSpec 结构。

## Risks / Trade-offs

- [规划工件增加迭代前置工作] → 仅对开发迭代强制执行；纯阅读和无写入问答不创建变更。
- [OpenSpec 与 Superpowers 步骤重复] → 分工为 OpenSpec 管理“要做什么、任务和规格”，Superpowers 管理“如何设计、实现、测试和收尾”。
- [生成技能随 CLI 版本变化] → 将生成的技能随仓库提交；升级 OpenSpec 后需要运行 `openspec update --tools codex` 并单独验证差异。
