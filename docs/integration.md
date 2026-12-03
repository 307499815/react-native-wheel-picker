# Git 接入指南

组件包名为 `@lemonlet/react-native-wheel-picker`，仅通过 Git URL 使用。
`private: true` 防止误发布到 npm，不影响 Git 安装。

## 1. 安装组件与选择依赖版本

```sh
yarn add '@lemonlet/react-native-wheel-picker@git+ssh://git@github.com/307499815/react-native-wheel-picker.git#main'
```

也可以在应用 package.json 中声明依赖后执行包管理器安装：

```json
{
  "dependencies": {
    "@lemonlet/react-native-wheel-picker": "git+ssh://git@github.com/307499815/react-native-wheel-picker.git#main"
  }
}
```

`#main` 用于跟随开发分支；需要可复现安装时换成指定 commit，并提交应用锁文件。
更新分支依赖时需让包管理器重新解析 Git 引用；仅修改同一分支代码不会自动改变已有锁文件中的 commit。
安装环境需要访问该 Git 仓库的权限，并应允许依赖安装脚本执行。

本库的 prepare 脚本在 Git 安装阶段构建 lib，生成 CommonJS、ES module 和类型声明。
构建产物不提交到 Git。安装时需要构建工具使用的开发依赖，因此首次安装可能比普通预构建包耗时更长。

Reanimated 通过 peerDependencies 声明，宿主与组件库应共用同一份兼容版本。
使用 Yarn 1 时需在宿主显式安装 Reanimated。当前支持范围为：

| 依赖         | 范围       | 说明                       |
| ------------ | ---------- | -------------------------- |
| React        | ≥18.2      | 由宿主提供                 |
| React Native | ≥0.72      | 由宿主提供                 |
| Reanimated   | ≥3.6 且 <4 | 具体版本必须与宿主 RN 匹配 |

例如 RN 0.79 的宿主可使用已经验证过的 3.17.5：

```sh
yarn add react-native-reanimated@3.17.5
```

RN 0.72 开发基线使用 3.6.0。其他 RN 版本按 [Reanimated 3 官方兼容表](https://docs.swmansion.com/react-native-reanimated/docs/3.x/guides/compatibility/)
选择补丁版本，不能仅依据本库 peerDependencies 的宽泛范围判断原生兼容性。
本库 devDependencies 中的 3.6.0 仅用于基线开发，不会替宿主决定 Reanimated 版本。

## 2. Babel 插件

在宿主现有 babel.config.js 的 plugins 最后加入 Reanimated 3 插件，保留已有 preset、别名和插件：

```js
module.exports = {
  presets: ['module:@react-native/babel-preset'],
  plugins: [
    // 保留宿主其他插件
    'react-native-reanimated/plugin',
  ],
};
```

上面使用 RN 0.79 的 preset。RN 0.72 通常沿用 `module:metro-react-native-babel-preset`，
无需仅为滚轮替换 preset。新增或调整 Babel 配置后重启 Metro，必要时运行：

```sh
yarn start --reset-cache
```

本库 react-native 入口指向 src，宿主 Babel 必须处理其中的 worklet。
组件库已为嵌套的 UI 帧回调声明 `'worklet'`；宿主不需要修改该实现。

## 3. 原生重建

本库没有独立 Android/iOS 原生模块。Reanimated 使用宿主原有的自动链接流程，
首次安装或升级它后需重新构建原生 App，仅刷新 JS 不会更新原生模块。

Android：

```sh
cd android
./gradlew :app:assembleDebug
```

任务名按宿主的构建变体替换。

iOS：

```sh
cd ios
pod install
```

使用 Bundler 的项目沿用 `bundle exec pod install`。已启用新架构的项目沿用自身的 Pod 安装方式，
不需要仅为接入滚轮切换架构。本库不依赖 Gesture Handler，无需新增 GestureHandlerRootView。

## 4. Gradle 配置缓存兼容

本节仅适用于开启 `org.gradle.configuration-cache=true` 且出现以下错误的 Reanimated 3 宿主：

```text
react-native-reanimated/android/build.gradle
Starting an external process 'node --print require.resolve(...)' during configuration time is unsupported.
```

3.17.5 的路径解析在配置阶段使用 Groovy `.execute()` 启动 Node；已核对的 3.19.5 仍保留该调用，
不符合 [Gradle 配置缓存对外部进程的要求](https://docs.gradle.org/current/userguide/configuration_cache_requirements.html#config_cache:requirements:external_processes)。
清理缓存后重新配置仍会触发此错误。

### 保留配置缓存

在宿主 android/app/build.gradle 中，应用 React 插件并完成现有 react 配置块后，添加：

```groovy
// 复用 RN 插件的目录解析，避免 Reanimated 在配置阶段启动 Node。
ext.REACT_NATIVE_NODE_MODULES_DIR = extensions.getByName("react").reactNativeDir.get().asFile
```

此配置使用 Reanimated 3 已有的路径覆盖接口，不需要修改 node_modules。
显式读取扩展对象可以避开同名 react 属性，且不包含机器绝对路径。
本库是纯 JS/TypeScript 项目，单独在本库新增 build.gradle 不会自动执行上述配置。

重复运行同一个构建命令，验证配置缓存保存与复用：

```sh
cd android
./gradlew :app:assembleDebug --configuration-cache
./gradlew :app:assembleDebug --configuration-cache
```

检查 `BUILD SUCCESSFUL` 和后续构建的 `Configuration cache entry reused`。
首次原生编译新增 CMake 配置文件时可能导致下一次缓存重建，生成物稳定后再检查复用。

### 临时绕过

只对本次构建关闭配置缓存：

```sh
cd android
./gradlew :app:assembleDebug --no-configuration-cache
```

此选项不关闭普通任务构建缓存，也没有修复依赖脚本。
Metro 缓存用于 JS 转换，与这里的 Gradle 配置缓存是两回事。

## 5. Harmony

按 [Harmony Reanimated 适配说明](https://gitee.com/react-native-oh-library/usage-docs/blob/master/zh-cn/react-native-reanimated.md)
选择与 RNOH 对应的适配包，完成 Babel 插件、HAR/CMake/Package 注册和 harmony.alias。
Android 的 Gradle 路径配置不能替代 Harmony 原生接入；设备支持仍需按 [验证说明](verification.md) 验收。

## 6. Reanimated 4

当前包的 peerDependencies 限制为 Reanimated 3，尚未完成 4.x 适配及原生验证。
Reanimated 4 要求新架构、react-native-worklets 和对应 Babel 插件；不能只更改安装版本替换本库的 3.x 依赖。
后续增加 4.x 支持时，应同时验证类型、worklet 转换、原生构建、配置缓存和设备行为。
