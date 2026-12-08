# 恐龙成长大冒险 · 儿童学习 PWA

纯静态、零构建、可离线。答题让恐龙成长，8 大类 118 种恐龙，带图鉴、驯服、迷宫编程、食物链沙盘、恐龙运动会等寓教于乐玩法。

打开：**https://jiweichengzhu.github.io/dino-pwa/**

在 iPhone 上用 Safari 打开后「分享 → 添加到主屏幕」，即可全屏并离线使用。

- 不使用 ES module / 框架 / npm 依赖；脚本是 IIFE + `window.*` 全局
- 图片以 base64 内嵌在 `js/sprite-data-*.js` 中（勿手改，由生成脚本产出）
- 版本号同步四处：`index.html` / `sw.js` / `scripts/deploy-csb.js` / `test/syntax-check.js`
