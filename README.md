# React Native WheelPicker

跨平台单列滚轮。FlatList 原生滚动负责拖动、惯性与整项吸附，Reanimated 在 UI 线程跟踪位置和选中态，
不自行模拟手势加速度，不使用平台原生 Picker。日期、时间及业务组合放在上层。

## 接入

完整步骤见 [宿主接入指南](docs/integration.md)，包括依赖版本、Babel、原生重建及 Gradle 配置缓存兼容配置。

运行时依赖 React Native ≥ 0.72、Reanimated 3.x（≥ 3.6）。
需要在宿主中完成 Reanimated 的原生接入，并使用与 RN 版本兼容的版本。
Reanimated 4 尚未列入支持范围。

```js
// babel.config.js：Reanimated 3 插件放在 plugins 最后。
module.exports = {
  presets: ['module:metro-react-native-babel-preset'], // 使用宿主原有 preset
  plugins: ['react-native-reanimated/plugin'],
};
```

滚轮不再依赖 Gesture Handler。原生列表启用 nestedScrollEnabled，
放入同方向父 ScrollView 时仍需在设备上验证手势归属。

```tsx
import React, {useState} from 'react';
import WheelPicker from '@lemon/react-native-wheel-picker';

const hours = Array.from({length: 24}, (_, value) => ({
  value, label: String(value).padStart(2, '0'),
}));

function HourPicker() {
  const [hour, setHour] = useState(8);
  return <WheelPicker data={hours} value={hour}
    onValueChange={setHour} loop accessibilityLabel="小时" />;
}
```

`lib` 提供 ES module、CommonJS 和类型声明，React Native 入口直接指向 `src`。
宿主的 Babel 必须转换本库的 worklet，不能把它排除在编译之外。

## 选择与确认的契约

- `data` 为 `{value, label}[]`，value 是唯一的有限数字或字符串；支持 `0`、负数和字符串值。
- 传 `value` 为受控模式；普通用户选择结束后，父组件在 `onValueChange` 中回传新值。
  不传 `value` 为非受控模式，可传 `defaultValue`。不要在同一实例切换两种模式。
- `onValueChanging(value, index)` 在滚动中通知最近项，可用于实时预览、触觉反馈或兼容旧组件的实时 change 契约。
  `onValueChange(value, index)` 在用户操作完成吸附后通知，重复值去重。
- 外部改值、数据更新不触发 `onValueChange`。父组件回传当前最近项，不会打断惯性。
- 所有选择值通过 `onValueChange(value, index)` 回调传递，确认按钮使用业务已有状态。
- 底层提供 `settle(): Promise<void>` 命令：在 UI 线程停止惯性/拖动、吸附并派发最后一次
  `onValueChange`，Promise 只确认事件已送达，不返回选择值，也不是查询接口。
- settle 是可选的主动停止命令，不是兼容迁移的必需步骤；既有业务和公共弹窗继续使用包装层传递的 change 状态。
- 重复 settle 合并为一个进行中的命令；空数据直接完成，卸载/数据被替换会拒绝命令。
  中断时应保持弹窗，不回退提交旧值。

## 动态数据与循环

`loop` 默认为 false。循环使用可重复取模的虚拟索引，不复制业务项对象；
FlatList 只挂载窗口内的行。初始位置处于虚拟区间中间，接近边缘并停稳后才无动画重定位，
不会在原生惯性途中修改 offset。返回的 index 始终是原始数组下标。空列表不交互，单项列表不循环。

数据成员、顺序、循环模式或行高改变时，新运动表面直接初始化到合法选中项，
不复用旧循环位置，也不执行过渡滚动。仅修改 label/文字样式不会重置运动。
上层应将新 data 和修正后的 value 在同一次更新中传入。
未找到 value 时保留此前下标并夹到有效范围；初次未找到时取第一项。
底层不理解月份、闰年或日期范围。

使用 FlatList 固定行高的 getItemLayout 和窗口虚拟化，行通过 memo 跳过无关渲染。
不自行移动/缩放每一行；文字始终以实际字号渲染，避免纹理缩放造成模糊。
默认文字和双层自定义内容的选中态在 UI 线程切换，只在选中索引变化时更新可见层。
实时回调仍在最近项改变时派发，外部对预览值的回传不会重启动画或让此前排队的预览失效。
与其他依赖 JS 渲染内容的虚拟列表一样，不应让 JS 长时间阻塞。

## 布局与字体

| 属性 | 默认值 | 说明 |
| --- | --- | --- |
| `width` | 120 | 数字或百分比；也可以用 style 的 width/flex 适配布局 |
| `itemHeight` | 40 | 行高；默认 Text 模式会按字体与系统缩放自动增加以避免裁切 |
| `visibleItemCount` | 5 | 正奇数；未传 height 时决定总高度 |
| `height` | 行高 × 可见项数 | 指定可视高度，至少容纳一行；选中区始终处于几何中心 |
| `itemTextStyle` | — | 两种状态共用的文字样式，如 fontFamily、textAlign |
| `unselectedItemTextStyle` | 18 号灰色 | 非选中文字的独立覆盖样式 |
| `selectedItemTextStyle` | 20 号深色 | 选中文字的独立覆盖样式 |
| `textProps` | — | 默认 Text 的属性，如 allowFontScaling、maxFontSizeMultiplier |
| `showIndicator` | true | 是否显示选中区上下线 |
| `indicatorColor` | #DDE4E9 | 两条分隔线的颜色 |
| `indicatorThickness` | hairlineWidth | 分隔线粗细，允许 0 |
| `indicatorStyle` | 灰色细线 | 修改线宽、颜色、背景与左右边距；中心位置和高度由组件控制 |
| `deceleration` | Android: 0.992；其他: 0.9985 | 直接传给 FlatList.decelerationRate，默认延长脱手后的原生滑行；支持 'normal'、'fast' 或 (0, 1) 内数字 |
| `disableIntervalMomentum` | false | FlatList 原生配置；默认允许一次甩动跨越多项 |
| `initialNumToRender` | 可视行数 + 4 | FlatList 首批渲染数量 |
| `maxToRenderPerBatch` | 可视行数 × 2 | FlatList 每批渲染数量 |
| `windowSize` | 5 | FlatList 窗口大小，单位为视口高度 |
| `updateCellsBatchingPeriod` | 16 | FlatList 补充行的批次间隔，毫秒 |
| `enabled` | true | 是否允许操作 |

外层 `style` 用于宽度、外边距、背景等；高度通过 `height` 设置。
根容器不要添加 padding/border，这会破坏内容坐标系；装饰应加在外层包装 View。
行高与文字行高是不同概念。不同列需要同一中心线时，为各列传相同的 `height`，
单位/冒号放在 `alignItems: 'center'` 的同行容器中，无需平台偏移。

样式优先级为：组件默认值 → `itemTextStyle` → 对应状态的独立样式。
选中与非选中分别支持字号、颜色、字体、字重、行高和文本对齐；默认 Text 填满行的内容宽度，
因此 `textAlign: 'left'/'center'/'right'` 实际生效。单行显示，超长内容可用 `textProps.ellipsizeMode` 配置。
`indicatorStyle` 可以进一步覆盖上下线各自的颜色/粗细、左右缩进、背景色及圆角，
优先级高于 `indicatorColor` / `indicatorThickness`，但不能改变选中区的中心和行高。

```tsx
<WheelPicker data={items} value={value} onValueChange={onChange}
  indicatorColor="#DDE4E9" indicatorThickness={1}
  itemTextStyle={{fontFamily: 'BT2-Regular', textAlign: 'center'}}
  unselectedItemTextStyle={{fontSize: 16, color: '#8D9499', lineHeight: 24}}
  selectedItemTextStyle={{fontSize: 18, color: '#56626A', lineHeight: 27}} />
```

### 自定义渲染 / LemonText

不传 `renderItem` 使用默认 Text；库不导入 LemonText。

```tsx
function renderItem({item, selected, itemHeight, textStyle}) {
  return <LemonText numberOfLines={1} style={textStyle}>{item.label}</LemonText>;
}

<WheelPicker data={items} value={value} onValueChange={onChange}
  renderItem={renderItem} renderSelectedItem={renderItem} itemHeight={44} height={220}
  itemTextStyle={{fontFamily: 'BT2-Regular', fontSize: 16}}
  selectedItemTextStyle={{fontSize: 20}} />
```

参数包括 `item`、原始 `index`、`selected`、实际 `itemHeight` 和合并后的 `textStyle`。
同时传入 `renderSelectedItem` 时，`renderItem` 绘制非选中层（selected=false），
`renderSelectedItem` 绘制选中层（selected=true），两层在 UI 线程互斥显示，避免不同字号叠加产生重影。
字号、颜色、字体、字重直接使用各状态的配置，不做字号插值、缩放或透明度交叉叠加。
同一个渲染函数可以用于两层；不要在函数内执行副作用，两层都会挂载。
只传 `renderItem` 保留原有单层行为，selected 变化时通过 React 更新；适合需要单份内容的自定义组件。
组件负责外层动画和居中；自定义内容负责自己的字体适配，行高需要由上层根据适配结果提供。
内容不要超过行高，不要在 renderItem 内执行副作用。图标/锁标记可以一起渲染，
权限判断仍由业务处理。

## Harmony 0.72 分支

已检查的 LittleMonthCode-Harmony 使用 RN 0.72.5 / RNOH 0.72.108，尚未接入 Reanimated。
官方文档为 RNOH 0.72 提供上游 Reanimated 3.6.0 + Harmony 适配包 ~3.6.5 的组合。
本库只采用该代 API；实际集成还需要宿主的 Babel 插件、HAR/CMake/Package 注册，
以及适配包的 harmony.alias 配置。已有 Gesture Handler 不能替代 Reanimated 原生接入。

按 [Harmony 官方适配文档](https://gitee.com/react-native-oh-library/usage-docs/blob/master/zh-cn/react-native-reanimated.md)
选择匹配的补丁版本并完成接入，不能直接安装 latest。
Harmony 原生注册由宿主按适配说明完成，真机兼容仍需验收。

## 开发与验证

### 实现参考

已检查 [@quidone/react-native-wheel-picker](https://github.com/quidone/react-native-wheel-picker/tree/254447c44a5447c38bfa322826d8cb695a206371) 的实现：
普通版本使用原生 ScrollView，虚拟化版本使用 FlatList；滚动事件由 native driver 驱动动画，
固定行高通过 getItemLayout 跳过逐项测量，行组件使用 memo，业务通知只在索引变化时发出。
本库借鉴原生滚动与虚拟化的职责划分，使用 Reanimated 3 跟踪位置；不依赖该包，
也不采用其逐项 rotateX/translateY 视觉变换，避免当前需求中的文字模糊。

```sh
npm install
npm run typecheck
npm run build
npm run example        # 浏览器中的 React Native Web 交互预览
npm run example:build
```

`example/App.tsx` 也可作为已接入依赖的原生宿主入口；网页预览不能替代原生手感验收。
不包含单元测试。设备验收步骤见 [docs/verification.md](docs/verification.md)。
该文件同时记录本次已完成的构建/网页检查及尚未执行的原生验收。
