# Git 接入指南

组件包名为 `@lemonlet/react-native-wheel-picker`，仅通过 Git URL 使用。
`private: true` 防止误发布到 npm，不影响 Git 安装。仓库为 public，统一使用 HTTPS；
安装不需要 SSH 密钥或 GitHub 登录，只需能够访问 GitHub 和构建依赖的 registry。

## 1. 安装组件与选择依赖版本

```sh
yarn add '@lemonlet/react-native-wheel-picker@git+https://github.com/307499815/react-native-wheel-picker.git#main'
```

也可以在应用 package.json 中声明依赖后执行包管理器安装：

```json
{
  "dependencies": {
    "@lemonlet/react-native-wheel-picker": "git+https://github.com/307499815/react-native-wheel-picker.git#main"
  }
}
```

`#main` 用于跟随开发分支；需要可复现安装时换成指定 commit，并提交应用锁文件。
更新分支依赖时需让包管理器重新解析 Git 引用；仅修改同一分支代码不会自动改变已有锁文件中的 commit。
应允许 Git 依赖的安装脚本执行，让 prepare 生成构建产物。
两个应用需要复现同一版本时，使用相同的完整 commit SHA，而不是本地 tarball 或只修改分支名。

本库的 prepare 脚本在 Git 安装阶段构建 lib，生成 CommonJS、ES module 和类型声明。
构建产物不提交到 Git。安装时需要构建工具使用的开发依赖，因此首次安装可能比普通预构建包耗时更长。

Reanimated 通过 peerDependencies 声明，宿主与组件库应共用同一份兼容版本。
使用 Yarn 1 时需在宿主显式安装 Reanimated。当前支持范围为：

| 依赖         | 范围       | 说明                       |
| ------------ | ---------- | -------------------------- |
| React        | ≥16.13.1   | 由宿主提供                 |
| React Native | ≥0.63.5    | 由宿主提供                 |
| Reanimated   | 2.17.x 或 ≥3.6 且 <4 | 具体版本必须与宿主 RN 匹配 |

### 显式安装宿主的 Reanimated

本库不会替宿主安装或选择动画原生模块。按 RN 版本选择对应的一项；已有兼容版本时保留原版本：

| RN / React / 架构基线 | Reanimated | 安装命令 |
| --- | --- | --- |
| RN 0.63.5 / React 16.13.1 / Paper | 2.17.0 | `yarn add react-native-reanimated@2.17.0` |
| RN 0.72 / React 18 | 3.6.0 | `yarn add react-native-reanimated@3.6.0` |
| RN 0.79 / React 19 | 3.17.5 | `yarn add react-native-reanimated@3.17.5` |

RN 0.63.5 保留旧架构、现有 JS 引擎和 Babel preset；2.17 保留旧动画 API，升级 1.x 后仍需原生重建。
库产物采用经典 JSX 转换，避免 React 16.13 缺少 react/jsx-runtime 的问题。

其他组合按 [Reanimated 2 官方兼容表](https://docs.swmansion.com/react-native-reanimated/docs/2.x/guide/compatibility/)
或 [Reanimated 3 官方兼容表](https://docs.swmansion.com/react-native-reanimated/docs/3.x/guides/compatibility/)
选择补丁版本，并区分 Paper/Fabric。上述版本是接入基线，不代表所有设备组合均已验收。
本库 devDependencies 中的 3.6.0 仅用于开发，不会替宿主决定运行时版本；宿主与本库必须解析到同一份 React、RN 和 Reanimated。

## 2. Babel 插件

在宿主现有 babel.config.js 的 plugins 最后加入 Reanimated 2/3 插件，保留已有 preset、别名和插件：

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

## 3. Android / iOS 接入与原生重建

本库没有独立 Android/iOS 原生模块。Reanimated 使用宿主原有的自动链接流程，
首次安装或升级它后需重新构建原生 App，仅刷新 JS 不会更新原生模块。

### Android

1. 在宿主安装上述匹配版本的 Reanimated。
2. 保留 RN 自动链接，Babel 插件放最后；Reanimated 2.17 / 3 不需要手动注册包或添加过时的 getJSIModulePackage。
3. 使用配置缓存的工程先按下一节检查 app/build.gradle 路径覆盖配置。
4. 使用宿主现有 SDK、JDK、NDK/CMake 和构建变体重建，不要为滚轮顺带升级工具链。

```sh
cd android
./gradlew :app:assembleDebug
```

任务名按宿主的构建变体替换。

### RN 0.63.5 / Reanimated 2.17.0 启动闪退

2026-12-05 在柠檬点点 Android Debug 接入中复现。宿主为 RN 0.63.5、React 16.13.1、
Paper、Hermes、Reanimated 2.17.0，滚轮固定到 0.1.10 的提交
`15f9e2340c0b2d07bf05a1d76c7671d3c5d66165`。设备为小米 2201122C、Android 15、arm64。

#### 现象与定位

Gradle 构建和 ADB 安装均成功，`am start -W` 返回 `Status: ok` 并进入 HomeActivity，
随后在 JS 初始化时退出。崩溃日志显示 `mqt_js` 线程收到 `SIGABRT`，栈涉及 Hermes。
完整 logcat 中，信号之前的直接错误为

```text
SoLoader: couldn't find DSO to load: libturbomodulejsijni.so
libc: Fatal signal 6 (SIGABRT) ... (mqt_js)
```

使用宿主包名读取崩溃记录，并检查完整日志中信号之前的加载错误

```sh
adb logcat -b crash -d -v threadtime
adb logcat -d -v threadtime > startup-logcat.txt
rg 'turbomodulejsijni|SoLoader|Fatal signal' startup-logcat.txt
```

#### 原因与修复

RN 0.63.5 的 `CallInvokerHolderImpl` 会通过 SoLoader 加载 `turbomodulejsijni`。
Reanimated 2.17.0 的 `android/CMakeLists.txt` 已针对 RN minor < 64 构建同名兼容库，
但其 `android/build.gradle` 的 `packagingOptions.excludes` 又将该库排除，导致 APK 缺少运行时所需文件。

在宿主安装的 `node_modules/react-native-reanimated/android/build.gradle` 中，
从 `packagingOptions.excludes` 移除下面这一项

```diff
                 "**/libreactnativejni.so",
-                "**/libturbomodulejsijni.so",
                 "**/libreact_nativemodule_core.so",
```

宿主使用 patch-package 时，执行以下命令生成补丁，并将生成的
`patches/react-native-reanimated+2.17.0.patch` 一并提交到宿主仓库

```sh
yarn patch-package react-native-reanimated
```

确保宿主安装依赖后通过已有的 `postinstall` 执行 `patch-package`，使重新安装依赖后仍应用修复。
此补丁适用于上述 RN 0.63.5 / Reanimated 2.17.0 组合。其他版本应先核对 RN 提供的原生库、
Reanimated 的 CMake 条件和 APK 内容，再确定打包配置。

#### 重建与验证

使用宿主实际变体重建 APK，并检查每个目标 ABI 均包含该兼容库

```sh
cd android
./gradlew :app:assembleDebug
unzip -Z1 app/build/outputs/apk/debug/app-debug.apk | rg 'lib/[^/]+/libturbomodulejsijni\.so$'
```

本次 Debug APK 验证包含 `arm64-v8a` 与 `armeabi-v7a` 的该文件。
覆盖安装后重新冷启动应用，观察至 JS 初始化和主页加载完成，再检查进程存活和当前进程日志。
`am start -W` 成功仅说明 Activity 启动完成，仍需观察随后数秒内的运行状态。

修复后在同一台小米手机上完成两次冷启动，日志确认 `Loaded: libturbomodulejsijni.so`，
应用完成服务初始化并保持前台运行，观察期间未再出现同一崩溃。
本次验证范围为 Android Debug，Release、iOS 和 Harmony 的运行情况需分别验证。

### iOS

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

### 使用新版 React Gradle 插件的工程（例如 RN 0.79）

在宿主 android/app/build.gradle 中，应用 React 插件并完成现有 react 配置块后，添加：

```groovy
// 复用 RN 插件的目录解析，避免 Reanimated 在配置阶段启动 Node。
ext.REACT_NATIVE_NODE_MODULES_DIR = extensions.getByName("react").reactNativeDir.get().asFile
```

此配置使用 Reanimated 3 已有的路径覆盖接口，不需要修改 node_modules。
显式读取扩展对象可以避开同名 react 属性，且不包含机器绝对路径。
本库是纯 JS/TypeScript 项目，单独在本库新增 build.gradle 不会自动执行上述配置。
此处需要修改的是宿主应用的 android/app/build.gradle；不修改 Reanimated 的 node_modules 文件，也不需要关闭配置缓存。
清 Metro 缓存或删除 Gradle 缓存都不能消除配置阶段重新执行 Node 的根因。

重复运行同一个构建命令，验证配置缓存保存与复用：

```sh
cd android
./gradlew :app:assembleDebug --configuration-cache
./gradlew :app:assembleDebug --configuration-cache
```

检查 `BUILD SUCCESSFUL` 和后续构建的 `Configuration cache entry reused`。
首次原生编译新增 CMake 配置文件时可能导致下一次缓存重建，生成物稳定后再检查复用。

### 旧 RN 使用 react.gradle 的工程（例如 RN 0.63）

旧工程没有新版 `react` 扩展，不使用上面的 `extensions.getByName("react")` 写法。
Reanimated 2.17 在常规目录可直接找到 RN，未出现路径问题时无需新增配置。
如目录布局特殊、确实需要显式覆盖，可以在应用 app/build.gradle 中声明：

```groovy
ext.REACT_NATIVE_NODE_MODULES_DIR = file("../../node_modules/react-native")
```

该相对路径以 android/app 为基准；monorepo 按实际目录调整。保留旧的 react.gradle 接入和现有架构。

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

当前包的 peerDependencies 允许 Reanimated 2.17.x 和指定范围的 3.x，尚未完成 4.x 适配及原生验证。
Reanimated 4 要求新架构、react-native-worklets 和对应 Babel 插件；不能只更改安装版本替换本库的 3.x 依赖。
后续增加 4.x 支持时，应同时验证类型、worklet 转换、原生构建、配置缓存和设备行为。
