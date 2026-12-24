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

## Grab3D — Triceratops（CC0 1.0，v196 三角龙高模）
- 文件：`tricera_web.glb`（26,000 tris / 18,673 verts / 2,019,936 B；1 draw call；2K base+normal、1K MR WebP）
- 作品：Grab3D Triceratops（AI 辅助生成，CC0 1.0 Universal，可商用、无需署名；此处自愿署名）
- 来源：https://grab3d.com/models/creatures/triceratops/
- 授权：CC0 1.0（https://creativecommons.org/publicdomain/zero/1.0/）
- 离线修改说明（v196）：
  1. 原模 469,058 tris / 251,883 verts / 3×4096 JPEG（19.54MB）用 meshoptimizer `simplifyWithAttributes` 减面至 26,000 tris（保 UV/法线，UV 权重 1.0、法线 0.35，误差约 0.0102）；
  2. 尾部红橙尖刺顶点按 UV 红色区域识别后向尾核心几何收拢，并把尖刺 UV 重映射到尾部皮肤；颈盾骨质边缘保留；
  3. base/normal 压至 2048 WebP q82、MR 1024 WebP q80；颈盾/尾刺高饱和红橙改色为橄榄/赭红；
  4. `js/engine3d.js` 内专用 loader + 自研自动绑骨（20 骨）与程序化 Idle/Walk/Run 步态（非手工逐骨 K 帧动画）；无 WebGL/加载失败回退旧低模/程序化模型。
- 口径：CC0 静态写实高模减面 + 自动蒙皮程序化步态（精修中）；不称与霸王龙同级手工动画。

## Grab3D — Stegosaurus（CC0 1.0，v197 剑龙高模）
- 文件：`stego_web.glb`（27,000 tris / 21,613 verts / 1,480,208 B；1 draw call；2K base+normal、1K MR WebP）
- 作品：Grab3D Stegosaurus（AI 辅助生成，CC0 1.0 Universal，可商用、无需署名；此处自愿署名）
- 来源：https://grab3d.com/models/creatures/stegosaurus/
- 授权：CC0 1.0（https://creativecommons.org/publicdomain/zero/1.0/）
- 离线修改说明（v197）：原完整版 375k/减面素材由后端完成（meshoptimizer 减至 27k 级，保留 4 根尾刺与背板）；前端仅重烘 baseColor：红橙背板降饱和约 40%、略降明度 10%，过渡到赭石/棕橙并保留米白/黄褐骨质边（身体绿色与斑点未动），输出 2K WebP q82；保留 2K normal、1K MR WebP。`js/engine3d.js` 专用 loader + 自研自动绑骨（20 骨；背板单骨刚性绑 chest/hips、尾刺/尾锤单骨刚性绑 tail3）+ 程序化 Idle/Walk/Run 步态（非手工 K 帧）；步行形态与三角龙共用 Sprint 相位缩放。
- 口径：CC0 静态写实高模减面（27k）+ 自动蒙皮程序化步态（精修中）；背板/尾刺刚性绑定防撕裂。

## v198 贴图 LOD 变体（性能优化，同来源/许可）
- `tricera_lod.glb`（1,157,052 B）、`stego_lod.glb`（1,017,856 B）、`tyrannosaurus-rex_lod.glb`（3,307,304 B）：由对应 2K 原包离线降采样生成（base/normal 2048→1024、MR 1024→512；霸王龙 body/head base+normal 1024、MR 512、眼/舌 256；WebP q78），几何/骨骼/动画/材质结构不变，仅贴图降分辨率。
- 用途：野生/非当前坐骑/远距用 LOD（三角龙/剑龙 GPU mip≈12MB/只、霸王龙≈30MB/只）；玩家当前坐骑仍用 2K 原包。CC0 / CC BY 4.0 署名与修改说明沿用上方各节。
