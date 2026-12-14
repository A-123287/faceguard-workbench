# 视界哨兵 FaceGuard · 双分支肖像侵权检测与 1:N 溯源工作台

与核心算法仓库 **[FaceGuard-Lab/FaceGuard](https://github.com/FaceGuard-Lab/FaceGuard)** 完整口径对齐的「瓷韵光绘」交互式 Web 工作台，前端零构建（原生 HTML / CSS / JS），后端基于 Python 标准库 + ONNX Runtime（兼容 Python 3.10–3.14）。

## 与核心仓库的完整对齐

- **双分支并行检测架构**：
  - **全画面分支（`DefakerOne2`）**：整段视频均匀采样（2 fps · 至多 32 帧），输出全画面 AI 生成风险分（默认阈值 `0.50`）；
  - **人脸分支（`YuNet + 跟踪 → GenD-CLIP ViT-L/14 + ArcFace → 双向 GRU`）**：冻结大部分视觉主干仅微调 107,525 个 LayerNorm 与分类头参数；BiGRU 融合 1024 维视觉特征、身份变化与 6 维画质向量，经温度校准（`T=2.26`）与滞回阈值解码精准篡改起止时段；即使全画面已告警，仍并行运行人脸定位。
- **核心实测指标（引自 `FaceGuard-Lab/FaceGuard/results/`）**：
  - `GenD-CLIP L/14` 单帧跨库：FF++ c23 **98.43%** · Google DFD **96.45%** · Celeb-DF-v2 **94.89%** · FaceShifter **86.24%**
  - `TrackTempoNet-L/14-BiGRU` 局部定位：**AP@tIoU 0.50 = 79.02%**（115 条混剪命中 93 条）· 路人背景误报 **BG-FPR = 0.79%** · 四象限联合 **Macro-F1 = 80.86% (DFD) / 80.32% (Celeb-DF)**
  - `DefakerOne2` 全画面检测：GenBuster-mini **50/50 零误报（AUROC 1.00）** · FilmBench **77/100**

## 工作台核心体验

- **76% 宽屏大舞台聚焦「大视频 + 发光交互大曲线」**：
  - 左侧主舞台整合电影级取证视频框（动态扫描光束、精密四角准星、标注/原始秒切）、单行高对比态势条（呼吸灯 + 数字滚动跃升动效）与高分交互式 `<canvas>` 曲线（辉光主线、斜纹告警阴影、实时光柱与随曲线跳动的发光圆点、悬停毛玻璃读数与点击曲线秒级跳帧）；
  - 右侧精简聚焦「双分支并行判定灯」「受保护参考照」「可疑时段一键跳转」与「跨帧轨迹胶囊」。
- **本机真实 ONNX 实时推理与 1:N 溯源**：
  - 点击「上传核查」可上传本地 `.mp4` 与 1–3 张可选参考照，后端实时跑通 `YuNet`（多脸定位 + 5 点相似对齐）+ `GenD-CLIP`（温度校准 + 4×4 空间遮挡热力图）+ `ArcFace`，在前端叠加实时追踪框与交互曲线；
  - Tab 2「1:N 人物溯源」支持 20 位受保护人物底库热加载、页面内「+ 入库」及实时 Top-3 溯源检索。

## 本地运行指南

```bash
pip install -r requirements.txt
python server.py
```
浏览器打开 http://127.0.0.1:8080 即可使用。

> 离线数据包与权重存放位置（因体量与版权条款未纳入本仓库）：
> - `outputs/presets/case_1..4/`（预置案例演示包）
> - `outputs/qwen_demo/`（全画面 AI 恶搞案例，运行 `python scripts/render_qwen_annotated.py` 生成 30fps 标注视频）
> - `models/arcface/w600k_r50.onnx`、`models/gend_clip/gend_vit_b16.onnx`、`models/yunet/face_detection_yunet_2023mar.onnx`
> - `gallery/<人物名>/*.jpg`
