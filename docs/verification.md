# 验证说明

## 开发检查

```sh
npm ci
npm run typecheck
npm run build
npm run example:build
```

Git 消费端应验证安装阶段 prepare 成功执行，包名为 `@lemonlet/react-native-wheel-picker`，
且 package.json 中 main、module、types 和 react-native 对应的入口文件均存在。
同时检查包中没有第二份 React、React Native 或 Reanimated 原生依赖。

更新 UI 线程代码时，除检查打包外，还应使用宿主 Babel 配置检查 worklet 是否生成
`__workletHash` 和 `__closure`。网页的同线程运行不能发现全部原生 worklet 错误。

## 设备验收

将 [示例](../example/App.tsx) 接入 iOS、Android 或 Harmony 宿主后操作。
以下是验收步骤，不表示已通过所有平台的设备验证。

1. 轻拖半行以下/以上，松手均吸附到最近行；快速甩动可跨多项，并顺着松手速度继续滑行。
2. 惯性途中反向拖动，位置连续；轻点上下可见行，可选择对应项。
3. 放入纵向父 ScrollView 后，滚轮内外的手势归属正确；检查原生嵌套滚动行为。
4. 循环跨越首尾仍连续，回调 index 始终对应原始数组。
5. 从 2024-01-31 切换到 2 月成为 29 日，再切换到 2023 年成为 28 日。
6. 日期为 15 日时切换大小月，日期列保持原位，没有往返过渡。
7. 滚动中更新受控值、数据成员/顺序、行高或 loop，正确同步，旧运动不再派发结果。
8. 使用 onValueChanging 实时回传受控值，惯性不被回传打断；停稳后显示与回调一致。
9. 若使用 settle，滚动中调用后通过 onValueChange 收到最近项，迟到事件不再改写结果。
10. settle 等待期间卸载或替换数据，请求拒绝；连续调用合并，不悬挂 Promise。
11. 默认文字与自定义 renderer 覆盖中英文、数字、图标、指定字体及系统字体缩放，不裁切。
12. 选中与非选中文字没有模糊或轮廓叠加，字体不做缩放插值。
13. 检查 width/style、height/style、共用/状态文字样式、分割线属性/indicatorStyle 的覆盖顺序。
14. 非循环首尾停靠正常；空数据、单项、两项循环均可正常展示。
15. 1,000 项长列表快速滚动时，检查空白、帧率和实际挂载行数。
16. VoiceOver/TalkBack 的递增、递减可选择；禁用后不响应手势。
17. Android Modal 内拖动和确认正常，无需为滚轮增加 GestureHandlerRootView。
18. 接近循环虚拟区间的边缘停稳后重定位，显示值不变，检查重定位是否闪空白。
19. 在渐显弹窗中首次挂载滚轮，选中项及上下可见行一起显示，没有后补行或选中文字样式跳变；
    覆盖循环、非循环、长列表及自定义 renderer。弹窗动画应使用宿主支持的原生驱动。

每项记录设备、系统、RN/RNOH、Reanimated/适配包版本及操作录像。
网页示例只用于功能预览；原生惯性、文字清晰度、嵌套手势与 Harmony 行为需在设备上验证。
本项目不包含单元测试。
