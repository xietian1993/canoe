## Why

治疗方案向导顶部的小舟引导区在窄屏上使用可换行 flex 布局，宠物与解释按钮的垂直中线和左右余白不稳定，导致按钮看起来偏向一侧。

## What Changes

- 以响应式两列 grid 对齐小舟和解释按钮。
- 让解释按钮在自适应列中水平、垂直居中，并在 360px 窄屏改为单列。
- 增加静态回归测试，防止恢复为易失衡的布局。

## Capabilities

### New Capabilities

- `treatment-plan-guide-alignment`: 规定治疗方案顶部宠物引导区的对齐与窄屏回退边界。

### Modified Capabilities

- 无。

## Impact

- 修改治疗方案编辑页 WXSS 和页面静态测试。
- 不修改治疗数据、宠物互动、气泡组件接口或医疗文案。
