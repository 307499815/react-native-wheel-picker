# 宿主项目接入

当前组件库为纯 JS/TypeScript 实现：FlatList 负责原生滚动，Reanimated 3 负责 UI 线程位置跟踪和选中态。
本库没有独立 Android 工程；在本库新增 build.gradle 不会自动改变宿主或 Reanimated 的构建配置。

## 1. 依赖与版本选择（必需）

本库通过 peerDependencies 声明 React ≥18.2、React Native ≥0.72、Reanimated ≥3.6 且 <4。
Reanimated 含原生模块，应与宿主共用同一份、匹配 RN 的版本。库的 devDependencies 中固定 3.6.0
仅用于 RN 0.72 基线开发，不表示所有宿主都应安装 3.6.0。使用 Yarn 1 的宿主需显式安装 peer dependency。
已有兼容的 Reanimated 时复用它，避免另外嵌套安装一份。

| 宿主 | Reanimated 选择 | 验证情况 |
| --- | --- | --- |
| LittleMonthCode：RN 0.79.6、新架构、Gradle 8.13 | 3.17.5 | 已完成 Android GeneralDebug 原生构建及配置缓存复用验证 |
| RN 0.72.5 基线 | 3.6.0 | 库类型检查、构建和先前的原生 JS 打包基线；不等于真机验收 |
| Harmony：RN 0.72 / RNOH 0.72 分支 | 3.6.0 与对应 Harmony 适配包 | 按平台适配文档完成原生接入，尚未完成本库 Harmony 真机验证 |

其他 RN 版本按 [Reanimated 3 官方兼容表](https://docs.swmansion.com/react-native-reanimated/docs/3.x/guides/compatibility/)
选择具体补丁版本，不能只依据本库 peerDependencies 的宽泛范围判断原生兼容性。

安装已发布的组件包，或将组件库根目录执行 `npm pack` 生成的 tgz 复制到宿主的 vendor 目录。
以下是当前 RN 0.79.6 宿主使用本地 0.1.8 包的示例；其他 RN 版本需要替换 Reanimated 版本：

```sh
# 在宿主项目根目录执行
# tgz 已从组件库复制到 vendor/
yarn add ./vendor/lemon-react-native-wheel-picker-0.1.8.tgz react-native-reanimated@3.17.5
```

## 2. Babel 插件（必需）

在宿主现有 babel.config.js 的 plugins 最后加入 Reanimated 3 插件，保留已有 preset、别名和插件：

```js
module.exports = {
  presets: ['module:@react-native/babel-preset'], // RN 0.79 示例；沿用宿主已有 preset
  plugins: [
    // 宿主其他插件放在这里
    'react-native-reanimated/plugin',
  ],
};
```

RN 0.72 基线通常使用 `module:metro-react-native-babel-preset`，无需为滚轮替换 preset。
本库的 react-native 入口指向 src，宿主 Babel 必须转换其中的 worklet，不能将本库排除在转换之外。
新增或调整 Babel 插件后重启 Metro；此时可执行 `yarn start --reset-cache` 清理旧的转换缓存。

`useFrameCallback` 等 UI 回调若嵌套在 useCallback 中，需要显式的 `'worklet'` 声明。
当前组件库已包含该声明；这是库内部的实现要求，不需要宿主额外修改业务代码。

## 3. 原生依赖安装与重建（必需）

Android 使用宿主原有的 RN 自动链接和构建流程，无需为 WheelPicker 注册 ReactPackage。
首次安装或升级 Reanimated 后应重新构建原生 App，仅刷新 JS 不会安装或升级原生模块。

```sh
cd android
./gradlew :app:assembleDebug
```

上面使用普通模板的任务名；LittleMonthCode 对应 `:app:assembleGeneralDebug`。

iOS 在安装依赖后执行宿主原有的 Pod 安装命令，再通过 Xcode 或 RN CLI 重建 App：

```sh
cd ios
pod install
```

使用 Bundler 的项目沿用 `bundle exec pod install`。LittleMonthCode 已开启新架构，
其既有命令为 `RCT_NEW_ARCH_ENABLED=1 pod install`；不要仅为接入滚轮切换宿主架构。
本库自身不依赖 Gesture Handler，无需为了滚轮新增 GestureHandlerRootView 包装。

## 4. Reanimated 3 与 Gradle 配置缓存（按需）

适用条件：宿主开启 `org.gradle.configuration-cache=true`，并出现以下错误：

```text
react-native-reanimated/android/build.gradle
Starting an external process 'node --print require.resolve(...)' during configuration time is unsupported.
```

Reanimated 3.17.5 的路径解析在配置阶段使用 Groovy `.execute()` 启动 Node；已核对的 3.19.5
仍保留该调用。这违反 [Gradle 配置缓存对外部进程的要求](https://docs.gradle.org/current/userguide/configuration_cache_requirements.html#config_cache:requirements:external_processes)。
这是构建脚本兼容性问题，清理缓存后重新配置仍会触发，不是 Node 或 SDK 安装损坏。

### 保留配置缓存

在宿主 android/app/build.gradle 中，应用 React 插件并完成现有 react 配置块后，添加：

```groovy
// 复用 RN 插件的目录解析，避免 Reanimated 在配置阶段启动 Node。
ext.REACT_NATIVE_NODE_MODULES_DIR = extensions.getByName("react").reactNativeDir.get().asFile
```

这是 Reanimated 3 已有的路径覆盖接口，无需修改 node_modules 或另加 patch-package 补丁。
显式读取扩展对象，避免宿主同名 react 属性遮蔽插件扩展。该配置不包含机器绝对路径。
没有启用配置缓存、也没有此类错误的宿主无需添加。

在 LittleMonthCode 中使用同一构建命令验证保存与复用：

```sh
cd android
./gradlew :app:assembleGeneralDebug --configuration-cache
# 第一次保存缓存后，再执行相同命令
./gradlew :app:assembleGeneralDebug --configuration-cache
```

成功标志为 `BUILD SUCCESSFUL`，并在后续构建中看到 `Configuration cache entry reused`。
首次原生编译新增 CMake 配置文件时可能导致下一次缓存重建，生成物稳定后再确认复用。

### 暂时不修改 Gradle 文件

只对本次构建关闭配置缓存：

```sh
cd android
./gradlew :app:assembleGeneralDebug --no-configuration-cache
```

任务名按宿主构建变体替换。此选项不关闭普通任务构建缓存；它是临时绕过，不是修复 Reanimated 3 的脚本。
清理 Metro 缓存用于 Babel 转换问题，不能修复这里的 Gradle 外部进程调用。

## 5. 既有 Picker 的兼容包装

宿主继续通过原有 WheelPicker / WheelPickerIOS 入口使用组件，包装层负责旧参数到基础库参数的转换。
LittleMonthCode 的接入保留以下契约：

- Android 的 data 字符串数组、initPosition、onItemSelected(index)。
- iOS 的 value/label 数据、selectedValue、onValueChange(value, index)。
- LemonText 由包装层通过 renderItem / renderSelectedItem 提供，基础库不直接依赖项目组件。
- 包装层将滚动中最近项的 onValueChanging 转发到原有 change 回调，并去重停稳通知；业务确认流程继续使用已有状态。

包内 onValueChange 仅在停稳后派发；需要实时值的包装应订阅 onValueChanging，
不能只等待停稳通知来更新已有状态。业务调用处无需增加 finishSelection 查询或弹窗协调器。
两个迁移入口可以共享同一实现，仅保留旧参数/回调的差异转换。

## 6. Harmony 分支（按平台）

按 [Harmony Reanimated 适配说明](https://gitee.com/react-native-oh-library/usage-docs/blob/master/zh-cn/react-native-reanimated.md)
选择匹配 RNOH 的适配版本，完成 Babel 插件、HAR/CMake/Package 注册和 harmony.alias。
这些是 Harmony 原生宿主步骤，不能用 Android 的路径覆盖配置替代。不要在 RN 0.72 分支直接安装 Reanimated 4。

## 7. Reanimated 4 升级评估（当前尚未支持）

官方兼容声明中，Reanimated 4.1.7 与 Worklets 0.5.2 支持 RN 0.79；两者的路径解析都已使用 providers.exec，
修复了上述外部进程调用触发点。Reanimated 4 要求新架构，并需要 react-native-worklets 和相应 Babel 插件。

但本库当前 peerDependencies 仍限制为 Reanimated 3，尚未完成 4.x 适配及原生验证。
这组版本是后续升级候选，不是本版可直接替换的依赖。应在库增加支持并完成宿主构建验证后，
再升级依赖、调整 Babel / Pods，并删除上述 Reanimated 3 的临时路径配置。

参考：[Reanimated 兼容声明](https://github.com/software-mansion/react-native-reanimated/blob/4.1.7/packages/react-native-reanimated/compatibility.json)、
[Worklets 兼容声明](https://github.com/software-mansion/react-native-reanimated/blob/worklets-0.5.2/packages/react-native-worklets/compatibility.json)、
[Reanimated 4 安装说明](https://docs.swmansion.com/react-native-reanimated/docs/fundamentals/getting-started/)。
