# 恐龙 3D 模型（旧 8 个 CC0 1.0；v194 起高模霸王龙为 CC BY 4.0，需署名）

本目录旧 8 个 GLB 来自公开 CC0 1.0 素材包；v194 新增的 `tyrannosaurus-rex_prepared.glb` 来自 Animal Animator（CC BY 4.0，需署名，见文末）。
全部模型随 PWA 离线分发；运行时按需读取，若网络不可用、WebGL/WebP 不可用或加载失败会自动回退旧 GLB/程序化低模。

## Quaternius — Animated Dinosaur Pack（CC0 1.0）
- 来源：https://quaternius.com/packs/animateddinosaurs.html
- 镜像：https://github.com/trebeljahr/quaternius-showcase/tree/main/public/glb/dinosaurs_pack
- 授权：CC0 1.0 Universal（https://creativecommons.org/publicdomain/zero/1.0/）
- 文件：Trex.glb（兽脚类 ther）、Velociraptor.glb（迅猛龙 rapt）、Triceratops.glb（角龙 cera）、Stegosaurus.glb（剑龙 steg）、Apatosaurus.glb（蜥脚类 saur）
- 动画：Idle / Walk / Run / Jump / Attack / Death

## Gobkit — Free Dinosaur Pack（CC0 1.0）
- 来源：https://gobkit.com/freebies （模型列表 https://gobkit.com/free-model-list 及 https://gobkit.com/api/free ）
- 授权：CC0 1.0 Universal，可商用、无需署名（https://creativecommons.org/publicdomain/zero/1.0/）
- 文件：Ankylosaurus_gobkit.glb（甲龙 anky）、Spinosaurus_gobkit.glb（棘龙 spin）、Pterodactylus_gobkit.glb（翼龙 pter）
- 动画：idle / walk / attack / dead

## 工具
- three.js r128 GLTFLoader / SkeletonUtils（MIT，本地打包在 js/vendor/）

## Animal Animator — Tyrannosaurus rex（CC BY 4.0，需署名）
- 文件：`tyrannosaurus-rex_prepared.glb`（v194 高模霸王龙，4.70 MiB；原包 10.32 MiB）
- 作品：**Tyrannosaurus rex – Animated, Science-Based**
- 作者/来源：Animal Animator（https://animalanimator.com）
  - 原页面：https://animalanimator.com/free-3d-animated-t-rex-reference/
  - Sketchfab：https://sketchfab.com/3d-models/tyrannosaurus-rex-animated-science-based-3f39bdd3b5ee4e9494700c6addf51c23
- 授权：**Creative Commons Attribution 4.0 International（CC BY 4.0）**，可商用，必须署名并注明修改；许可全文：https://creativecommons.org/licenses/by/4.0/
- 署名文案：
  > Tyrannosaurus rex – Animated, Science-Based by AnimalAnimator.com (https://animalanimator.com), licensed under CC BY 4.0. Textures downscaled/re-encoded to WebP; geometry, rig and animations unchanged.
- 修改说明：12 张贴图由 JPEG 转为 WebP q82 并降采样（body/head base+normal 2048、MR 1024、眼/舌 512）；重打包 GLB；几何/84 关节/4 动画段（01_Idle 8s、02_Walk 3s、03_Run 1.2s、04_Attack 4s）未改；GLB 内 `asset.copyright`/`asset.extras` 已写署名与修改说明。运行时仅做眼材质的深琥珀色 tint、下颌骨 Idle/Walk 闭合 + Attack 张大修正，以及按游戏尺寸缩放。
- 校验：38,356 tris；12 贴图（raw≈78MB / GPU mip≈104MB）；GLTFLoader r128 加载正常，无 Draco/Basis；本地加载约 0.26s；375 隔离渲染 7 calls/38,356 tris。
