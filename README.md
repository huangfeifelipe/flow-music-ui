# Flow · 流光

**Apple Music UI for Mac · Flow Fusion 2.0 Beta 7**

在 Mac 上翻动唱片，进入 DJ 视图，让专辑封面随鼓点流动。歌名逐笔浮现，换歌时两张唱片横滑交接。音乐由 Mac 的「音乐」App 播放。

## Flow Watch · 腕律

在播放器右上角打开「播放和显示设置」，选择 S7 · 41 mm 或 S7 · 45 mm。上下滑动浏览封面，切回桌面尺寸即可退出。当前提供 Mac 上的手表界面预览，尚无可安装的 watchOS 应用，也尚未验证实体表冠。

歌单推荐与自动整理在另一个独立项目「Apple Music 推送」中维护。

## 构建

在 Apple Silicon Mac 上使用 macOS 13 或更高版本、带 macOS 14.2 或更新 SDK 的 Xcode 命令行工具、Node.js 20 或更新版本和 npm。在此目录执行以下命令。

```sh
npm install --prefix . --no-save --ignore-scripts --no-audit --no-fund three@0.128.0 linkedom@0.18.12
zsh make.sh
open "build/Flow Fusion.app"
```

脚本运行测试并生成临时签名的本机应用，未公证。若输出目录已存在同名应用，请先将它移到别处。实际播放由 Mac 的「音乐」负责。打开「音乐」，连接并按系统提示授权自动化。点歌单浏览，点歌曲播放。点底栏 DJ 图标可查看正在播放的歌曲。设置中可独立切换黑胶墙、光带、粒子封面和震动强度。系统减少动态效果设置会限制动画。

## 数据与许可

示例使用合成数据。实时鼓点可选，需要系统音频权限，只处理低频强度。联网歌词默认关闭，启用后在 DJ 页缺本地同步歌词时会将歌名、歌手发给 LRCLIB，对方可见网络地址。详见[版本记录](Changes.md)。

整合版按 [GPL-3.0](LICENSE) 提供，保留 [Flow 的 MIT 声明](FLOW-MIT)、[MineRadio 原作者与贡献者声明](NOTICE.md) 及 [Three.js 许可](THREE-LICENSE)。原项目为 [XxHuberrr/Mineradio](https://github.com/XxHuberrr/Mineradio)，整合采用 FHJI-lgtm 的 Apple Music 特别定制版中的部分视觉代码。附带的上游声明描述其原项目，功能以本页为准。
