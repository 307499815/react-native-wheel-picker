# WheelPicker 迁移方案

目标是让各平台共用 `@lemonlet/react-native-wheel-picker` 的数据、滚动、选中与回调实现。
库负责单列滚轮；日期、时间、范围限制和业务提交仍归组合组件负责。

## 先核实宿主，再改调用

逐项记录 RN、React、Reanimated 的实际安装版本、Paper/Fabric、JS 引擎、Babel、包管理器和锁文件。
检查所有旧滚轮入口，包括日期/时间组合、列表选择、底部弹窗和页面内的独立滚轮，不能只搜统一包装组件。
同时检查原生手工注册、自动链接、旧依赖和为原生 Picker 添加的布局补偿。

不要为迁移滚轮顺带升级 RN、React、路由、Hermes 或架构。先选择与宿主兼容的动画依赖：

| 宿主示例 | 动画依赖 | 接入重点 |
| --- | --- | --- |
| RN 0.63.5 / React 16.13.1 / Paper | Reanimated 2.17.0 | 保留旧 Babel preset；插件放最后；重新安装 Pods 并重建原生 App |
| RN 0.72 / React 18 | Reanimated 3.6.x | 沿用宿主架构和安装流程 |
| RN 0.79 / React 19 | Reanimated 3.17.5 | 检查 Gradle 配置缓存，沿用现有 Fabric 配置 |

这些是版本选择基线，不代表所有设备组合都已验证。
参考 [Reanimated 2 兼容表](https://docs.swmansion.com/react-native-reanimated/docs/2.x/guide/compatibility/)
和 [Reanimated 3 兼容表](https://docs.swmansion.com/react-native-reanimated/docs/3.x/guides/compatibility/)。
Reanimated 2.17 保留 1.x API，适合仍有旧动画调用的项目；升级到 3.x 前需要另外检查这些调用。

RN 0.63 的 React 16.13 没有 `react/jsx-runtime`。库的构建产物使用经典 JSX 转换，
宿主源码入口仍由自己的 Babel preset 处理。仅修改 peerDependencies 并不能证明兼容。
旧 RN 的 Dimensions 监听需要使用 `removeEventListener` 解绑，不能直接照搬新 RN 的订阅对象 `.remove()`。

## 两种迁移方式

### 保留兼容包装层

保留原来的 Android 下标接口与 iOS 值接口作为存量项目迁移入口，两者内部调用同一个库。
包装层只负责接口转换和项目展示，不实现惯性、循环列表、吸附或逐帧业务更新。

| 旧属性/事件 | 库接口 | 注意事项 |
| --- | --- | --- |
| 字符串 `data` | `{value, label}[]` | 重复标签和 value 均允许；value 为字符串或有限数字，同值切换的回调仍去重 |
| `initPosition` | `value={data[index]?.value}` | 后续外部修改也应更新受控 value |
| `selectedValue` | `value` | 不要把 `0`、空字符串或负数当成未选择 |
| `onItemSelected(index)` | `onValueChange(value, index)` | 包装层转换下标即可 |
| `isCyclic` / `isLoop` | `loop` | 不再由业务复制数组模拟循环 |
| `itemStyle` / 选中文字属性 | `selectedItemTextStyle` | 通用样式先应用，状态专属样式后覆盖 |
| 普通文字属性 | `unselectedItemTextStyle` | 默认文字也可通过 textProps 配置 |
| 隐藏分割线 | `showIndicator={false}` | 颜色、粗细、区域样式分别配置 |

### 当前组件直接接入

组合组件和新增业务直接导入库，使用真实值，不继续依赖兼容包装层。
不需要再区分 Android 的下标回调和 iOS 的值回调。

```jsx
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
      width={60}
      height={125}
      itemHeight={40}
      unselectedItemTextStyle={{fontSize: 16, color: '#8D9499'}}
      selectedItemTextStyle={{fontSize: 18, color: '#56626A'}}
    />
  );
}
```

宿主使用自定义文字组件时，通过 `renderItem` 接入，不让库依赖宿主。
同时提供 `renderSelectedItem` 可使用两个静态文字层，减少选中变化引起的 JS 渲染。
自定义渲染器需要根据文字行高和系统字体缩放提供合适的 itemHeight。
不要把其他项目的字体名、主题函数、路径别名或状态服务复制进来。

## 布局转换规则

旧 iOS 原生 Picker 的内部留白、宽列、负 margin 和偏移不再适用。
以原 Android 的实际可见列宽为基线；不要扩大弹窗或用裁切掩盖超宽。

日期列常用宽度为年 60、月 40、日 40；时间列常用宽度为 60。
如果组合组件提供 `pickerWidths`，按列覆盖优先于这些默认值；通用 `pickerStyle.width`
不能再次把日期三列都覆盖为同一个宽度。列表选择器仍可由自身 pickerStyle 指定宽度。
分隔符宽度、内边距、外层 padding/margin 也必须计入总宽度。

viewport 高度应与实际容器一致，不能沿用旧原生组件为对齐而设置的不同平台高度。
注意库的 height 是数值属性，最终布局高度以它为准，不能只在 style 中传高度。
已有样式中的百分比宽度或 flex 布局需要检查父容器是否有确定的可用宽度。

移除只比较 date 的过时 shouldComponentUpdate，否则列宽、样式、显隐或约束更新可能不重绘。
日期范围、分钟步长、星期显示、秒/毫秒处理、语言和日期先后限制属于业务规则，需要单独核对，
不能把另一个项目的范围或默认值作为布局迁移的一部分带入。

## 回调和日期联动

业务只订阅 `onValueChange`。不要默认将 `onValueChanging` 转发成同一个业务回调，
否则高速经过月份时会反复改日列表并触发大量重渲染。

松手后接近行中心、低速且短时间位移较小时，库可提前通知；原生惯性继续运行。
最终结束事件只在最终值不同时补发。外部主动改值会接管滚动，自身回调的值回传保留惯性。
不要延迟回写较早的选择覆盖更新的值，也不要要求业务通过 ref 查询最新选择。
这不是对“任意高速滚动瞬间点击确认”作绝对同步保证；跨线程通知仍然是异步的。

日期组件在首次渲染前生成正确的年/月/日数组。先确定合法年月，再夹住日期并一次设置年月日，
避免 31 日或闰日溢出。多个列连续回调应基于即时维护的最新日期，避免 React 尚未提交的旧 state。
外部传入的日期应与列表一致；若只是默认展示窗口而非业务边界，应确保窗口包含该日期。
滚动中不应因每次改变选中日而收缩、重建展示窗口。

库的数据更新会保留列表实例；非循环模式下，有效值的下标与行高未变时保持位置。
循环模式在数据长度变化时仍可能无动画重定位，不能宣称已经保证原生窗口逐帧稳定。
不需要循环的日期列应关闭 loop；循环锚点重映射是后续独立优化。

## 依赖切换与验证

正式接入使用 [HTTPS Git URL](integration.md)：`git+https://github.com/307499815/react-native-wheel-picker.git#<commit>`，
其中 `<commit>` 替换为已推送的完整提交 SHA。公共仓库安装无需 SSH 密钥。验证未提交的库改动时可以临时使用本地 tarball，
文件名应能区分不同内容，并保留包名、锁文件与实际安装内容的一致性。
不要把本地包方式误写成 npm 发布流程。

先完成全部调用替换，再移除旧滚轮依赖与原生接入；其他用途仍在使用的 Picker、
日期弹窗或动画依赖不能一并删除。已有脏工作区应记录基线，保留不相关修改与补丁。

检查源码与 JSX 语法、宿主 Babel worklet 转换、依赖解析、自动链接和锁文件差异。
升级 Reanimated 后必须安装 Pods 并重新构建原生 App；刷新 JS 无法更新原生动画模块。
没有进行原生构建或设备验证时要明确记录，不能将静态检查当成实机兼容证明。

设备验收覆盖轻拖、快速惯性、提前通知及最终纠正、外部改值、大小月和闰年、空/单项、
循环边界、多列连续操作、取消重开，以及窄屏、大字体和不同语言的布局。
