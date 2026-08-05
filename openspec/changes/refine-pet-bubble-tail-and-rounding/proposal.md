## Why

小舟的回复气泡已避开本体，但尾巴仍像短粗的菱形，外框圆润度不足。它削弱了“从小舟耳侧轻声说话”的自然感，需要在不扩大气泡主体的前提下细化形状。

## What Changes

- 将右侧回复气泡的尾巴从旋转正方形改为细长的耳侧指向形状。
- 提升共享气泡的圆角，使其更柔和圆润，同时保留现有边框、阴影、滚动文字和收起按钮。
- 增加静态回归测试，冻结尾巴尺寸、位置和圆角边界。

## Capabilities

### New Capabilities

- `pet-speech-bubble-shape`: 规定小舟回复气泡的圆润外框与细长耳侧尾巴的视觉边界。

### Modified Capabilities

- 无。

## Impact

- 修改共享组件 `miniprogram/components/pet-speech-bubble/pet-speech-bubble.wxss` 及其静态测试。
- 不修改气泡宽度、场景定位、对话内容、交互事件、动画、数据或任何医疗相关逻辑。
