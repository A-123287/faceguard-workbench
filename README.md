# 视界哨兵 FaceGuard · 肖像侵权检测与 1:N 溯源前端工作台

面向 AI 换脸与生成视频肖像侵权取证的极简白瓷墨韵 Web 工作台，前端零构建（原生 HTML / CSS / JS），后端基于 Python 标准库 + ONNX Runtime（兼容 Python 3.10–3.14），可无缝对接团队核心算法仓库 [enred233/video-face-forgery-detection](https://github.com/enred233/video-face-forgery-detection) 与 Qwen-2B 全片 AI 视频检测路径。

## 核心界面与功能

### Tab 1 · 肖像核查（双路径协同 + 双档位校准）
- **双形态 5 组预置一键秒开**：
  - **路径 A（`GenD-CLIP + TrackTempoNet` 局部换脸与混剪）**：演播室多人消路人误报 (`585_599`)、42 秒真视频局部换脸精准定位（无参考照通用模式 + `低清免判`）、未见高保真算法 `FaceShifter` 跨算法对比、零样本 `Celeb-DF-v2` 明星跨访谈维权。
  - **路径 B（`Qwen-2B` 全片 AI 短剧/恶搞 MV）**：硅谷大佬《Uptown Funk》AI 恶搞 MV（`85.4%` 全片 AI 率 + `Elon Musk` / `Jensen Huang` 30fps 平滑插值框与双名人余弦追踪曲线）。
- **Neyman-Pearson 双档位实时切换**：支持顶栏一键切换 `均衡 5% FPR (τ=0.527)` 与 `严格 1% FPR (τ=0.917)`，直观呈现低误报控制效果。
- **多维交互式取证证据**：
  - HTTP 206 Byte-Range 流式视频播放，支持「标注视频 / 原始对照」切换，点击右侧可疑时段卡片即可秒级跳转播放；
  - `时间轴风险对比`（全案例统一高分交互式 Canvas 曲线，支持悬停查看精确单帧概率/相似度、点击或拖动曲线实时跳转视频、随播放同步推进钴蓝游标）、`空间伪造热力图`（支持 0%–100% 交互式叠加强度滑块）、`四步流水线与指标`；
  - 右侧展示受保护人物参考照与**业务五态轨迹矩阵**（肖像侵权告警 / 本人真实出镜 / 无关人物静默 / 非目标伪造隔离 / 低清免强判）；
  - 一键导出 **HTML 独立报告**、**Markdown 报告** 与 **JSON 结构化数据**。
- **本机上传实时推理**：点击顶栏「上传核查」可上传本地 `.mp4` 与 1–3 张可选参考照，后端直接调用 `face_detection_yunet_2023mar.onnx`（多脸检测 + 5 点相似对齐）+ `gend_vit_b16.onnx`（温度校准 + 4×4 空间遮挡热力图）+ `w600k_r50.onnx`（身份匹配），并在前端实时绘制人脸追踪框与交互曲线。

### Tab 2 · `1:N` 人物库换脸溯源
- **可视化底库热加载**：自动扫描 `gallery/<人物名>/*.jpg`，支持搜索、一键刷新以及页面内「+ 入库」上传新人物照片热更新 ArcFace 512 维特征。
- **实时 `1:N` 检索**：支持一键溯源案例 4 或上传任意疑似换脸视频/人脸截图，调用 `w600k_r50.onnx` 输出 Top-3 疑似被冒用人物、余弦相似度与出现时段。

---

## 目录结构

```text
faceguard-workbench/
├── frontend/
│   ├── index.html               # 极简白瓷墨韵双 Tab 工作台页面
│   ├── css/style.css            # Porcelain-Ink 设计系统样式
│   └── js/app.js                # 预设加载、热力图混合、1:N 溯源与上传交互
├── server.py                    # HTTP 206 视频流 + 预设/底库 + ONNX 实时推理服务
├── scripts/
│   ├── render_qwen_annotated.py # 将 Qwen-2B JSONL 轨迹预渲染为 30fps 标注视频与时间轴图
│   └── record_ppt_showcase.py   # Playwright + FFmpeg 自动化 1440×900 汇报模范视频录制脚本
├── docs/
│   └── project_brief.md         # 课程项目梳理与 7 分钟答辩节奏规划
└── requirements.txt
```

---

## 本地运行指南

### 1. 安装基础依赖
```bash
pip install -r requirements.txt
```
> 如需使用本地视频转码、实时视频上传抽帧或自动化录屏，请确保系统 PATH 中可用 `ffmpeg`。

### 2. 放置本地数据包与权重（因体量与第三方版权条款未纳入公开仓库）
将团队离线数据包解压合并至项目根目录即可（无需修改代码）：
- **预设演示包 (`Demo.zip`)** → 解压到 `outputs/presets/case_1..4/`
- **权重与人物底库 (`Weights_and_Gallery.zip`)** → 解压到 `models/arcface/w600k_r50.onnx`、`models/gend_clip/gend_vit_b16.onnx` 与 `gallery/<人物名>/`
- **开源轻量人脸检测 (`YuNet`, ~230 KB)** → 下载 `face_detection_yunet_2023mar.onnx` 至 `models/yunet/face_detection_yunet_2023mar.onnx`（来源：[OpenCV Zoo](https://github.com/opencv/opencv_zoo/tree/main/models/face_detection_yunet)）
- **Qwen AI 恶搞案例 (`demo(1).zip`)** → 解压到 `outputs/qwen_demo/`，并运行一次：
  ```bash
  python scripts/render_qwen_annotated.py
  ```

### 3. 启动工作台
```bash
python server.py
```
浏览器打开 http://127.0.0.1:8080 即可使用。
