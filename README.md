# React Native Wheel Picker

`@lemonlet/react-native-wheel-picker` 是独立的 React Native 单列滚轮组件。
使用 FlatList 原生滚动、惯性和整项吸附，支持循环、动态数据、自定义内容及选中/非选中样式。
组件本身没有 Android/iOS 原生模块，使用 Reanimated 在 UI 线程跟踪位置和选中态。

## 安装

本项目通过 Git URL 使用，不发布到 npm；`package.json` 设置了 `private: true`。

```sh
yarn add '@lemonlet/react-native-wheel-picker@git+https://github.com/307499815/react-native-wheel-picker.git#main'
```

项目中的依赖声明为：

```json
{
  "dependencies": {
    "@lemonlet/react-native-wheel-picker": "git+https://github.com/307499815/react-native-wheel-picker.git#main"
  }
}
```

安装时 `prepare` 自动生成 ES module、CommonJS 和类型声明，无需手动复制构建产物。
建议在应用依赖中固定 Git commit，并提交应用锁文件，以便复现安装结果。

运行时需要 React ≥16.13.1、React Native ≥0.63.5，以及与宿主 RN 版本匹配的 Reanimated 2.17.x 或 Reanimated 3（≥3.6 且 <4）。
Reanimated 使用 peer dependency，宿主需显式安装匹配版本并共用一份：RN 0.63.5 用 2.17.0，RN 0.72 用 3.6.0，RN 0.79 用 3.17.5。
当前不支持 Reanimated 4。Android 开启 Gradle 配置缓存时还需按接入指南配置宿主 app/build.gradle 中的 RN 路径。
Babel、原生重建、Harmony 适配及 Gradle 配置缓存的完整步骤见 [接入指南](docs/integration.md)。
旧接口转换、布局优先级和跨版本迁移步骤见 [迁移方案](docs/migration.md)。

## 基本用法

```tsx
import React, {useState} from 'react';
import WheelPicker from '@lemonlet/react-native-wheel-picker';

const hours = Array.from({length: 24}, (_, value) => ({
  value,
  label: String(value).padStart(2, '0'),
}));

export default function HourPicker() {
  const [hour, setHour] = useState(8);

  return (
    <WheelPicker
      data={hours}
      value={hour}
      onValueChange={setHour}
      loop
      accessibilityLabel="小时"
    />
  );
}
```

## Props

以下是全部公开属性。`T` 为 `string | number`，`WheelItem<T>` 为 `{value: T; label: string}`。

### 数据与事件

| 属性              | 类型                                | 默认值         | 说明                                                                      |
| ----------------- | ----------------------------------- | -------------- | ------------------------------------------------------------------------- |
| `data`            | `readonly WheelItem<T>[]`           | 必填           | 原始数据。value 为字符串或有限数字，允许重复，支持 0、负数和空字符串        |
| `value`           | `T`                                 | 未设置         | 受控值，优先于 defaultValue；支持初始化后主动改值，回调后的值回传不打断惯性 |
| `defaultValue`    | `T`                                 | 第一项的 value | 非受控模式初始值，仅初始化时读取；value 已传入时不控制选择                |
| `onValueChanging` | `(value: T, index: number) => void` | 未设置         | 拖动、惯性或内部选择滚动时，最近项变化即通知；index 始终是原始数组下标    |
| `onValueChange`   | `(value: T, index: number) => void` | 未设置         | 松手后选项相对稳定即可通知，最终滚动结束按需纠正；相同 value 去重，外部改值和数据更新不触发 |
| `loop`            | `boolean`                           | `false`        | 循环滚动；空数据和单项数据不循环                                          |
| `enabled`         | `boolean`                           | `true`         | 是否允许滚动、点击和无障碍选择；空数据或单项数据不交互                    |

### 布局

| 属性               | 类型                    | 默认值                             | 说明                                                                           |
| ------------------ | ----------------------- | ---------------------------------- | ------------------------------------------------------------------------------ |
| `width`            | `number` 或百分比字符串 | `120`                              | 根容器宽度，可被 style.width 覆盖                                              |
| `height`           | `number`                | 实际 itemHeight × visibleItemCount | 可视高度，必须至少容纳一行；优先于 style.height 和 visibleItemCount 的高度计算 |
| `itemHeight`       | `number`                | `40`                               | 请求行高，必须为正的有限数值；默认文字模式会按字体和系统缩放增加到足够高度     |
| `visibleItemCount` | `number`                | `5`                                | 正奇数；仅在未设置 height 时参与计算可视高度                                   |
| `style`            | `StyleProp<ViewStyle>`  | 未设置                             | 根容器样式。样式数组按 RN 规则后项覆盖前项；height 最终由组件计算后写入        |

根容器样式的应用顺序为：**默认根样式 → width → style → 实际 height**。
因此 `style.width` 优先于 `width`，而 `style.height` 始终由 `height` 或计算高度覆盖。
行高至少为 `itemHeight`，默认 Text 模式下的字体适配可以进一步增大它；显式 height 不会随之自动增大。
使用自定义 renderItem 时，由调用方提供适合内容的行高。

选中区始终位于可视高度的几何中心。根 style 不建议添加 padding/border，以免改变内容坐标；
外边框或额外内边距可以放在外层 View。同高多列应传入相同的 height，单位放在同行居中的容器里。

### 文字与内容渲染

| 属性                      | 类型                                                        | 默认值           | 说明                                                                            |
| ------------------------- | ----------------------------------------------------------- | ---------------- | ------------------------------------------------------------------------------- |
| `itemTextStyle`           | `StyleProp<TextStyle>`                                      | 未设置           | 两种状态共用的文字样式，优先于组件默认文字样式                                  |
| `unselectedItemTextStyle` | `StyleProp<TextStyle>`                                      | 14 号、常规字重、`#8691A7` | 非选中文字覆盖样式，优先于 itemTextStyle                                        |
| `selectedItemTextStyle`   | `StyleProp<TextStyle>`                                      | 16 号、中等字重、`#3C485B` | 选中文字覆盖样式，优先于 itemTextStyle                                          |
| `textProps`               | `Omit<TextProps, 'children' \| 'style' \| 'numberOfLines'>` | RN Text 默认行为 | 默认 Text 的其他属性，如 allowFontScaling、maxFontSizeMultiplier、ellipsizeMode |
| `renderItem`              | `(info: WheelRenderItemInfo<T>) => ReactNode`               | 默认 Text        | 自定义普通内容；只传此项时，selected 变化会通过 React 更新内容                  |
| `renderSelectedItem`      | `(info: WheelRenderItemInfo<T>) => ReactNode`               | 未设置           | 自定义选中层，与普通层互斥显示；两种 renderer 均未设置时使用默认 Text           |

文字样式的应用顺序为：

- 非选中：**默认文字样式 → itemTextStyle → unselectedItemTextStyle**。
- 选中：**默认文字样式 → 默认选中样式 → itemTextStyle → selectedItemTextStyle**。

例如，`itemTextStyle={{fontSize: 16}}` 会覆盖两种状态的默认字号；再设置
`selectedItemTextStyle={{fontSize: 20}}` 后，非选中为 16，选中为 20。
字号、颜色、字体、字重、行高和文本对齐均按此优先级处理，样式数组内部后项优先。
默认 Text 为单行并填满内容宽度，`textProps` 不能覆盖 children、style 或 numberOfLines。

如果通过 React Native 补丁或全局默认属性关闭了 `Text` 的 `allowFontScaling`，仍需显式传入 `textProps={{allowFontScaling: false}}`。组件无法读取全局设置，否则默认文字模式仍会按系统字号缩放计算最小行高，导致文字大小与行高不一致。使用自定义 `renderItem` 时，调用方负责提供与实际文本缩放方式匹配的 `itemHeight`。

自定义 renderer 收到的 `textStyle` 已按上述规则合并，但库不会把它自动应用到自定义内容。
renderer 应自行传入该样式，并按需要接收字体缩放等配置；renderer 内追加的样式按其自身数组顺序覆盖。
默认文字和双层自定义内容均按实际字号显示，不做文字缩放或透明度交叉叠加。

### 选中区与分割线

| 属性                 | 类型                   | 默认值                     | 说明                                                         |
| -------------------- | ---------------------- | -------------------------- | ------------------------------------------------------------ |
| `showIndicator`      | `boolean`              | `true`                     | 是否显示选中区装饰；false 时整个装饰不渲染，不影响文字选中态 |
| `indicatorColor`     | `ColorValue`           | `#EAEFF5`                  | 上下分割线颜色，可被 indicatorStyle 的边框颜色覆盖           |
| `indicatorThickness` | `number`               | `1` | 上下分割线粗细，允许 0，可被 indicatorStyle 的边框粗细覆盖   |
| `indicatorStyle`     | `StyleProp<ViewStyle>` | 未设置                     | 选中区装饰样式，可设置背景、边框、左右缩进和圆角             |

装饰样式的应用顺序为：**默认装饰样式 → indicatorColor / indicatorThickness → indicatorStyle → 选中区 top / height**。
所以 `indicatorStyle.borderTopColor`、`borderBottomColor` 等优先于 `indicatorColor`，
`borderTopWidth`、`borderBottomWidth` 优先于 `indicatorThickness`；装饰的 `top` 和 `height` 始终由组件控制。
`showIndicator={false}` 优先于所有装饰样式。

### 滚动与虚拟化

| 属性                        | 类型                           | 默认值                                    | 说明                                                                   |
| --------------------------- | ------------------------------ | ----------------------------------------- | ---------------------------------------------------------------------- |
| `deceleration`              | `'normal' \| 'fast' \| number` | Android `0.992`；其他 `0.9985`            | 直接传给 FlatList.decelerationRate；数字范围 (0, 1)，越接近 1 滑行越远 |
| `disableIntervalMomentum`   | `boolean`                      | `false`                                   | FlatList 原生选项；false 允许一次甩动跨越多项                          |
| `initialNumToRender`        | `number`                       | `ceil(实际 height / 实际 itemHeight) + 4` | FlatList 首批渲染数量，至少覆盖完整可见区域                                                  |
| `maxToRenderPerBatch`       | `number`                       | `ceil(实际 height / 实际 itemHeight) × 2` | FlatList 每批补充的行数                                                |
| `windowSize`                | `number`                       | `5`                                       | FlatList 渲染窗口大小，单位为视口高度                                  |
| `updateCellsBatchingPeriod` | `number`                       | `16`                                      | FlatList 补充行的批次间隔，单位为毫秒                                  |

原生列表处理拖动、惯性和整项吸附。组件不自行计算滑行曲线，也不在正常原生惯性中强行重定位。
循环使用虚拟索引映射原始数据，只挂载窗口内的行；接近虚拟区间边缘并停稳后才无动画重定位。
首次渲染从选中项上方的可见行开始，并预设居中的滚动偏移；可见的上下行在首批一起挂载，
避免渐显弹窗中先出现选中项、再补出上方选项。未通过渲染全部循环数据来换取首屏完整性。

松手后，UI 线程联合检查接近行中心、低速和短时间内的累计位移，选项相对稳定即可派发
`onValueChange`，不必等待最终动画结束。提前通知不停止惯性；`onMomentumScrollEnd`
会校验最终位置，仅在值不同的时候补发通知，没有结束事件时仍有空闲检测兜底。
停止后先按既有去重规则派发选中值，再检查实际偏移；偏离目标行中心超过 **2dp** 才启动
一次动画回正（先等待至少 150ms 无滚动事件，给系统吸附收尾）。动画停止后仍超过 2dp，或 800ms 内未结束，最多补一次无动画定位。
修正不重新选择目标，也不触发 `onValueChange` 或 `onValueChanging`；相同受控值回传
不会重新启动修正。重新触摸、主动改值、数据变化或调用 settle 会取消旧修正。
该兜底保留原生多项惯性，不需要开启 `disableIntervalMomentum`。vivo / OriginOS 的
实际回正效果需由消费端真机验证，不能据此保证消除系统内部的停顿。

重新触摸会重新开始稳定判定。业务通常只需订阅 `onValueChange`；`onValueChanging`
供确实需要逐项预览的场景使用，未订阅时不会为这些预览跨线程派发 JS 回调。

### 无障碍与定位

| 属性                 | 类型     | 默认值 | 说明                                                        |
| -------------------- | -------- | ------ | ----------------------------------------------------------- |
| `accessibilityLabel` | `string` | 未设置 | 滚轮的无障碍名称；组件提供递增/递减操作，网页支持上下方向键 |
| `testID`             | `string` | 未设置 | 传给根容器的测试定位标识                                    |

## Ref 方法

`WheelPickerRef<T>` 提供可选的 `settle(): Promise<void>`：停止当前运动，停到最近行，并通过
onValueChange 派发该项。Promise 仅表示通知已送达，不返回选择值；显式调用可再次通知相同的 value。
并发调用合并为同一个请求，空数据直接完成；等待期间卸载或替换数据会拒绝请求。
普通使用通过回调维护选择值，无需读取 ref。应用若使用该命令，应处理请求被数据更新中断的情况。

## 动态数据

数据成员、顺序、循环模式或实际行高改变时，保留列表实例，无动画定位到合法选中项，
并丢弃旧数据或旧定位指令尚未送达的选择回调。非循环模式下，有效选中项的下标和行高
不变时保持原位；循环模式按新数据重新映射虚拟位置。
只改变 label 或文字样式不会重置位置，除非字体适配改变了实际行高。
应在同一次更新中传入新 data 和对应 value；未找到 value 时保留此前下标并夹到有效范围。
重复 value 不会报错，所有选项按原顺序保留。初始化默认匹配第一项；之后优先保留实际选中下标，
前提是该位置仍匹配当前 value，否则查找第一个匹配项。value 仍是业务选择值，回调继续按 value
去重，切换到另一条同值项不会再次触发 onValueChange（显式 settle 除外）。相同 value 的选项
在数据重排后没有稳定身份，无法保证保留原来那一条；只改变 label 不影响位置。
底层只处理单列数据，不理解日期、闰年、时区或业务权限。

初始化后修改选择应更新 `value`，例如表单重置、日期联动或异步加载后的赋值。
外部主动改值会接管当前运动，无动画定位到目标项；回调后回传已通知的值则视为确认，
保留原生惯性。`defaultValue` 后续变化不会触发定位。不要将较早回调的值延迟回写，
覆盖已经更新的受控值。

## 样式示例

```tsx
<WheelPicker
  data={items}
  value={value}
  onValueChange={setValue}
  height={220}
  itemHeight={44}
  itemTextStyle={{fontSize: 16, textAlign: 'center'}}
  selectedItemTextStyle={{fontSize: 20, color: '#245A4A'}}
  unselectedItemTextStyle={{color: '#8D9499'}}
  indicatorColor="#DDE4E9"
  indicatorThickness={1}
  indicatorStyle={{
    backgroundColor: '#F2F8F5',
    borderTopColor: '#8FC7B0',
    borderBottomColor: '#8FC7B0',
    marginHorizontal: 4,
    borderRadius: 6,
  }}
/>
```

此例中字体为非选中 16、选中 20；分割线颜色由 indicatorStyle 覆盖 indicatorColor，粗细仍为 1。

## 自定义渲染示例

```tsx
import React, {useState} from 'react';
import {StyleSheet, Text} from 'react-native';
import WheelPicker, {
  type WheelRenderItemInfo,
} from '@lemonlet/react-native-wheel-picker';

const items = [
  {value: 'before', label: '提前'},
  {value: 'after', label: '之后'},
];

function renderLabel({item, textStyle}: WheelRenderItemInfo<string>) {
  return (
    <Text numberOfLines={1} style={[styles.label, textStyle]}>
      {item.label}
    </Text>
  );
}

export default function RelationPicker() {
  const [value, setValue] = useState('before');

  return (
    <WheelPicker
      data={items}
      value={value}
      onValueChange={setValue}
      renderItem={renderLabel}
      renderSelectedItem={renderLabel}
      itemHeight={44}
      itemTextStyle={{fontSize: 16}}
      selectedItemTextStyle={{fontSize: 20}}
    />
  );
}

const styles = StyleSheet.create({
  label: {width: '100%'},
});
```

`WheelRenderItemInfo<T>` 包括 item、原始 index、selected、实际 itemHeight 和合并后的 textStyle。
双层模式下，renderItem 收到 selected=false，renderSelectedItem 收到 selected=true；同一个函数可用于两层。
两层都会挂载，renderer 不应执行副作用。只传 renderItem 时仅渲染一份内容，并接收当前 selected 状态。

## 开发

```sh
npm ci
npm run typecheck
npm run build
npm run example
npm run example:build
```

网页示例用于功能预览，不能代替 iOS、Android 和 Harmony 的设备手感验证。
完整示例见 [example/App.tsx](example/App.tsx)，验收步骤见 [验证说明](docs/verification.md)。
