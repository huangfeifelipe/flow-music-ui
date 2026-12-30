# Flow Fusion 2.0 Beta 7

2026-12-30 · 本机整合测试版 · GPL-3.0

下列记录用于回顾本地迭代。本次公开源码对应 Beta 7。

- Beta 1 接入黑胶墙、粒子光带和独立开关。
- Beta 2 在没有逐句歌词时也可展示粒子封面。
- Beta 3 恢复手写歌名动画。
- Beta 4 放大标题，优化唱片滑动。
- Beta 5 将歌名移到封面中央，试用玻璃底板。
- Beta 6 移除底板，歌名悬浮在封面上，歌手名移至下方。
- Beta 7 换曲时唱片横滑交接，保留歌词浏览手势。

## 来源和改动

基于 Flow v0.3.8 (MIT)，保留 FLOW-MIT。MineRadio 原作者 XxHuberrr 及贡献者，特别定制版 FHJI-lgtm，原版权和声明见 NOTICE.md 和 LICENSE。Three.js r128 保留 THREE-LICENSE。

特别定制版上游提交 383f55b0202804f5f0a45932c82dd357bbab0843。

本版提取 01-scene/00-renderer-quality、02-visual/11-lyrics-shaders、10-shell/09-mlib-vinyl-view 的几何函数。调整画布挂载点，使用光带遮罩和 Flow 的时间及鼓点驱动材质，新写粒子效果和唱片样式。未加入 Windows 桥、第三方播放器或音频下载。

公开构建通过系统字体接口绘制手写标题，字体不可用时使用网页字体回退。Three.js r128 由构建依赖提供。
