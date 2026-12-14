"""Record a ~60-second Commercial Promo-Grade 1440x900 Showcase Video for FaceGuard v6.

Aligned 100% with https://github.com/FaceGuard-Lab/FaceGuard:
  Act 0 (0:00–0:03.5): Animated Porcelain-Aurora Commercial Opening Title Card
  Act 1 (0:03.5–0:17.5): Full-Frame AI Parody MV (DefakerOne2 85.4% + Parallel Celebrity Tracking)
  Act 2 (0:17.5–0:34.0): 42s Long-Video Pinpoint Localization (BiGRU vs Baseline 0 + Click-on-Curve Seek)
  Act 3 (0:34.0–0:46.5): Multi-Face Suppression + GenD-CLIP Spatial Heatmap Scan + 5%/1% FPR Calibration
  Act 4 (0:46.5–0:55.5): Live YuNet + ArcFace ONNX 1:N Retrieval across 20 Celebrities (Top-1 98.7%)
  Act 5 (0:55.5–1:00.5): Animated Verified Metrics Closing Card (FaceGuard-Lab/FaceGuard)
"""

from __future__ import annotations

import pathlib
import shutil
import subprocess
import time

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
RAW_DIR = ROOT / "assets" / "_raw_showcase"
OUT_MP4 = ROOT / "assets" / "faceguard_ppt_showcase.mp4"
URL = "http://127.0.0.1:8080/"
VIEWPORT = {"width": 1440, "height": 900}

PROMO_DIRECTOR_SCRIPT = r"""
(() => {
  if (document.getElementById('__promo_style')) return;
  const style = document.createElement('style');
  style.id = '__promo_style';
  style.textContent = `
    #__demo_cursor {
      position: fixed; left: -40px; top: -40px; z-index: 999999;
      width: 22px; height: 22px; pointer-events: none;
      transform: translate(-3px, -2px);
      filter: drop-shadow(0 3px 6px rgba(15, 23, 42, 0.38));
      transition: opacity 0.25s ease;
    }
    .__demo_ripple {
      position: fixed; z-index: 999998; pointer-events: none;
      width: 16px; height: 16px; border-radius: 50%;
      border: 2.5px solid #3b63f6;
      background: rgba(59, 99, 246, 0.22);
      transform: translate(-50%, -50%) scale(0.45);
      animation: __demo_pop 0.5s cubic-bezier(.22,1,.36,1) forwards;
    }
    @keyframes __demo_pop {
      to { transform: translate(-50%, -50%) scale(3.1); opacity: 0; }
    }

    /* Fullscreen Commercial Intro & Outro Slate */
    .__promo_slate {
      position: fixed; inset: 0; z-index: 999900;
      display: grid; place-items: center;
      background: radial-gradient(circle at 22% 20%, #1c2f63 0%, #0d162c 52%, #080d1a 100%);
      color: #ffffff; overflow: hidden;
      opacity: 1; transition: opacity 0.65s cubic-bezier(.22,1,.36,1), transform 0.65s cubic-bezier(.22,1,.36,1);
    }
    .__promo_slate.is-hidden {
      opacity: 0; pointer-events: none; transform: scale(1.03);
    }
    .__promo_orb1, .__promo_orb2 {
      position: absolute; border-radius: 50%; filter: blur(95px); pointer-events: none;
    }
    .__promo_orb1 {
      width: 620px; height: 620px; left: -120px; top: -180px;
      background: radial-gradient(circle, rgba(59, 99, 246, 0.52), transparent 68%);
      animation: __orbFloat 5s ease-in-out infinite alternate;
    }
    .__promo_orb2 {
      width: 580px; height: 580px; right: -100px; bottom: -180px;
      background: radial-gradient(circle, rgba(14, 165, 164, 0.44), transparent 68%);
      animation: __orbFloat 6s ease-in-out infinite alternate-reverse;
    }
    @keyframes __orbFloat {
      from { transform: translate3d(0,0,0) scale(1); }
      to { transform: translate3d(36px, 20px, 0) scale(1.1); }
    }
    .__promo_grid {
      position: absolute; inset: 0;
      background-image: linear-gradient(rgba(255,255,255,0.045) 1px, transparent 1px),
                        linear-gradient(90deg, rgba(255,255,255,0.045) 1px, transparent 1px);
      background-size: 48px 48px;
      mask-image: radial-gradient(circle at 50% 50%, black 35%, transparent 82%);
    }
    .__promo_scan {
      position: absolute; left: 0; right: 0; height: 2px;
      background: linear-gradient(90deg, transparent, rgba(56,189,248,0.9), rgba(239,68,68,0.75), transparent);
      animation: __slateScan 3.2s ease-in-out infinite;
    }
    @keyframes __slateScan {
      0% { top: 8%; opacity: 0; }
      15% { opacity: 0.9; }
      85% { opacity: 0.9; }
      100% { top: 92%; opacity: 0; }
    }
    .__promo_inner {
      position: relative; z-index: 2; text-align: center;
      display: grid; justify-items: center; gap: 18px; max-width: 1080px; padding: 0 36px;
    }
    .__promo_kicker {
      display: inline-flex; align-items: center; gap: 8px;
      padding: 6px 16px; border-radius: 99px;
      background: rgba(255,255,255,0.09); border: 1px solid rgba(255,255,255,0.18);
      font-size: 13px; font-weight: 600; letter-spacing: 0.08em; color: #bfdbfe;
      animation: __fadeUp 0.65s cubic-bezier(.22,1,.36,1) both;
    }
    .__promo_title {
      font-size: 64px; font-weight: 800; letter-spacing: 0.03em; line-height: 1.1;
      background: linear-gradient(120deg, #ffffff 15%, #bfdbfe 60%, #5eead4 100%);
      -webkit-background-clip: text; -webkit-text-fill-color: transparent;
      animation: __fadeUp 0.72s 0.08s cubic-bezier(.22,1,.36,1) both;
    }
    .__promo_sub {
      font-size: 23px; font-weight: 500; color: rgba(226, 232, 240, 0.88); letter-spacing: 0.04em;
      animation: __fadeUp 0.78s 0.16s cubic-bezier(.22,1,.36,1) both;
    }
    .__promo_pills {
      display: flex; gap: 14px; margin-top: 8px;
      animation: __fadeUp 0.82s 0.26s cubic-bezier(.22,1,.36,1) both;
    }
    .__promo_pill {
      padding: 10px 20px; border-radius: 12px;
      background: rgba(255,255,255,0.08); border: 1px solid rgba(255,255,255,0.16);
      backdrop-filter: blur(10px); font-size: 14.5px; font-weight: 600; color: #f8fafc;
      display: inline-flex; align-items: center; gap: 9px;
    }
    .__promo_pill i { width: 8px; height: 8px; border-radius: 50%; background: #38bdf8; box-shadow: 0 0 12px #38bdf8; }
    .__promo_pill.is-b i { background: #34d399; box-shadow: 0 0 12px #34d399; }

    /* Closing Metrics Grid */
    .__outro_grid {
      display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 16px;
      width: 100%; margin-top: 10px;
      animation: __fadeUp 0.8s 0.18s cubic-bezier(.22,1,.36,1) both;
    }
    .__outro_card {
      padding: 22px 18px; border-radius: 16px;
      background: rgba(255,255,255,0.08); border: 1px solid rgba(255,255,255,0.16);
      backdrop-filter: blur(12px); display: grid; gap: 6px; text-align: left;
    }
    .__outro_card span { font-size: 13px; color: #94a3b8; font-weight: 600; }
    .__outro_card strong {
      font-size: 34px; font-weight: 800; font-variant-numeric: tabular-nums;
      background: linear-gradient(120deg, #ffffff, #93c5fd);
      -webkit-background-clip: text; -webkit-text-fill-color: transparent;
    }
    .__outro_card small { font-size: 12.5px; color: #cbd5e1; }
    .__outro_foot {
      margin-top: 8px; font-size: 14px; color: rgba(148, 163, 184, 0.92);
      font-family: "Cascadia Mono", Consolas, monospace; letter-spacing: 0.03em;
      animation: __fadeUp 0.85s 0.3s cubic-bezier(.22,1,.36,1) both;
    }
    @keyframes __fadeUp {
      from { opacity: 0; transform: translateY(22px); }
      to { opacity: 1; transform: translateY(0); }
    }

    /* Sleek Chapter Floating Pill (Top-Center, non-blocking) */
    #__chapter_pill {
      position: fixed; top: 62px; left: 50%; z-index: 999800; pointer-events: none;
      transform: translate(-50%, -14px); opacity: 0;
      display: inline-flex; align-items: center; gap: 10px;
      padding: 8px 18px; border-radius: 99px;
      background: rgba(13, 22, 44, 0.90); color: #ffffff;
      border: 1px solid rgba(147, 197, 253, 0.34);
      box-shadow: 0 12px 30px rgba(13, 22, 44, 0.28);
      backdrop-filter: blur(12px);
      font-size: 13.5px; font-weight: 650; letter-spacing: 0.02em;
      transition: opacity 0.38s ease, transform 0.38s cubic-bezier(.22,1,.36,1);
    }
    #__chapter_pill.is-show { opacity: 1; transform: translate(-50%, 0); }
    #__chapter_pill .ch-num {
      padding: 2px 8px; border-radius: 99px;
      background: linear-gradient(135deg, #3b63f6, #0ea5a4);
      font-family: "Cascadia Mono", Consolas, monospace; font-size: 11.5px; font-weight: 700;
    }
  `;
  document.head.appendChild(style);

  const cur = document.createElement('div');
  cur.id = '__demo_cursor';
  cur.style.opacity = '0';
  cur.innerHTML = `<svg viewBox="0 0 24 24" width="22" height="22">
    <path d="M4 2.5 L4 19.5 L8.6 15.2 L12.2 21.5 L14.6 20.1 L11.0 13.9 L17.4 13.9 Z"
          fill="#121a2b" stroke="#ffffff" stroke-width="1.8" stroke-linejoin="round"/>
  </svg>`;
  document.body.appendChild(cur);

  const chPill = document.createElement('div');
  chPill.id = '__chapter_pill';
  document.body.appendChild(chPill);

  window.__setCursorVisible = (v) => { cur.style.opacity = v ? '1' : '0'; };
  window.__moveDemoCursor = (x, y) => { cur.style.left = x + 'px'; cur.style.top = y + 'px'; };
  window.__clickDemoRipple = (x, y) => {
    const r = document.createElement('div');
    r.className = '__demo_ripple';
    r.style.left = x + 'px'; r.style.top = y + 'px';
    document.body.appendChild(r);
    setTimeout(() => r.remove(), 520);
  };

  let chTimer = null;
  window.__showChapter = (num, text, holdMs = 2600) => {
    chPill.innerHTML = `<span class="ch-num">${num}</span><span>${text}</span>`;
    chPill.classList.add('is-show');
    clearTimeout(chTimer);
    chTimer = setTimeout(() => chPill.classList.remove('is-show'), holdMs);
  };

  window.__showIntro = () => {
    const el = document.createElement('div');
    el.id = '__promo_intro';
    el.className = '__promo_slate';
    el.innerHTML = `
      <div class="__promo_orb1"></div>
      <div class="__promo_orb2"></div>
      <div class="__promo_grid"></div>
      <div class="__promo_scan"></div>
      <div class="__promo_inner">
        <div class="__promo_kicker">FACEGUARD-LAB · 视频人脸伪造检测与时段定位系统</div>
        <div class="__promo_title">视界哨兵 FaceGuard</div>
        <div class="__promo_sub">全画面 AI 生成检测 × 局部人脸篡改精准定位</div>
        <div class="__promo_pills">
          <div class="__promo_pill"><i></i>全画面分支 · DefakerOne2</div>
          <div class="__promo_pill is-b"><i></i>人脸分支 · GenD-CLIP L/14 + ArcFace + 双向 GRU</div>
        </div>
      </div>
    `;
    document.body.appendChild(el);
  };

  window.__hideIntro = () => {
    const el = document.getElementById('__promo_intro');
    if (el) { el.classList.add('is-hidden'); setTimeout(() => el.remove(), 700); }
  };

  window.__showOutro = () => {
    const el = document.createElement('div');
    el.id = '__promo_outro';
    el.className = '__promo_slate is-hidden';
    el.innerHTML = `
      <div class="__promo_orb1"></div>
      <div class="__promo_orb2"></div>
      <div class="__promo_grid"></div>
      <div class="__promo_scan"></div>
      <div class="__promo_inner">
        <div class="__promo_kicker">FACEGUARD-LAB / FACEGUARD · 核心定量实测成效</div>
        <div class="__promo_title" style="font-size:48px">双分支协同 · 精准可解释取证</div>
        <div class="__outro_grid">
          <div class="__outro_card">
            <span>GenD-CLIP L/14 跨库</span>
            <strong>98.43%</strong>
            <small>FF++ c23 · Celeb-DF 94.89%</small>
          </div>
          <div class="__outro_card">
            <span>局部篡改时段定位</span>
            <strong>79.02%</strong>
            <small>AP@tIoU 0.50 · 93/115 命中</small>
          </div>
          <div class="__outro_card">
            <span>多人路人背景误报</span>
            <strong>0.79%</strong>
            <small>BiGRU 画质门控 · 显著消误报</small>
          </div>
          <div class="__outro_card">
            <span>全画面 DefakerOne2</span>
            <strong>50 / 50</strong>
            <small>GenBuster 零误报 · AUROC 1.00</small>
          </div>
        </div>
        <div class="__outro_foot">github.com/FaceGuard-Lab/FaceGuard &nbsp;·&nbsp; 视界哨兵 FaceGuard</div>
      </div>
    `;
    document.body.appendChild(el);
    requestAnimationFrame(() => requestAnimationFrame(() => el.classList.remove('is-hidden')));
  };
})();
"""


class SmoothActor:
    def __init__(self, page):
        self.page = page
        self.cx = 720.0
        self.cy = 400.0

    def move_to(self, x: float, y: float, duration_s: float = 0.36) -> None:
        steps = max(10, int(duration_s * 36))
        sx, sy = self.cx, self.cy
        for i in range(1, steps + 1):
            p = i / steps
            ease = 4 * p * p * p if p < 0.5 else 1 - pow(-2 * p + 2, 3) / 2
            nx = sx + (x - sx) * ease
            ny = sy + (y - sy) * ease
            self.page.mouse.move(nx, ny)
            self.page.evaluate("([x, y]) => window.__moveDemoCursor && window.__moveDemoCursor(x, y)", [nx, ny])
            time.sleep(duration_s / steps)
        self.cx, self.cy = x, y

    def click(self, selector: str, pause_after: float = 0.45) -> None:
        loc = self.page.locator(selector).first
        loc.scroll_into_view_if_needed()
        box = loc.bounding_box()
        if not box:
            raise RuntimeError(f"Element not visible: {selector}")
        tx = box["x"] + box["width"] / 2
        ty = box["y"] + box["height"] / 2
        self.move_to(tx, ty, 0.32)
        self.page.evaluate("([x, y]) => window.__clickDemoRipple && window.__clickDemoRipple(x, y)", [tx, ty])
        self.page.mouse.click(tx, ty)
        if pause_after > 0:
            time.sleep(pause_after)


def play_video(page, selector: str, start_sec: float | None = None) -> None:
    page.evaluate(
        """async ([sel, t]) => {
          const v = document.querySelector(sel);
          if (!v) return;
          v.muted = true;
          if (v.readyState < 2) {
            await new Promise(res => {
              const done = () => res();
              v.addEventListener('canplay', done, { once: true });
              setTimeout(done, 1500);
            });
          }
          if (t !== null && !isNaN(t)) v.currentTime = t;
          await v.play().catch(() => {});
        }""",
        [selector, start_sec],
    )


def pause_video(page, selector: str) -> None:
    page.evaluate("sel => { const v = document.querySelector(sel); if (v) v.pause(); }", selector)


def record() -> None:
    if RAW_DIR.exists():
        shutil.rmtree(RAW_DIR)
    RAW_DIR.mkdir(parents=True, exist_ok=True)

    console_errors: list[str] = []

    with sync_playwright() as p:
        browser = p.chromium.launch(
            headless=True,
            args=["--use-gl=angle", "--ignore-gpu-blocklist", "--autoplay-policy=no-user-gesture-required"],
        )
        context = browser.new_context(
            viewport=VIEWPORT,
            record_video_dir=str(RAW_DIR),
            record_video_size=VIEWPORT,
        )
        page = context.new_page()
        t_rec_start = time.monotonic()
        page.on("console", lambda m: console_errors.append(m.text) if m.type == "error" else None)
        page.on("pageerror", lambda err: console_errors.append(str(err)))

        page.goto(URL, wait_until="networkidle")
        page.wait_for_selector('.case-pill[data-case="case_5_qwen"]', timeout=10000)
        page.evaluate(PROMO_DIRECTOR_SCRIPT)
        actor = SmoothActor(page)

        # ---- Act 0: Commercial Animated Opening Title Slate (~3.3s) ----
        print("[Act 0] Commercial Animated Opening Title Card")
        # Pre-cue Scene 1 video behind intro
        play_video(page, "#verifyVideo", 0.2)
        pause_video(page, "#verifyVideo")
        time.sleep(0.25)
        page.evaluate("window.__showIntro()")
        trim_start_s = max(0.0, time.monotonic() - t_rec_start + 0.08)
        time.sleep(3.2)
        page.evaluate("window.__hideIntro()")
        time.sleep(0.55)
        page.evaluate("window.__setCursorVisible(true)")

        # ---- Act 1: Full-Frame AI Parody MV (DefakerOne2 + Parallel Celebrity Tracking) (~13.5s) ----
        print("[Act 1] DefakerOne2 Full-Frame AI MV + Parallel Elon/Jensen Tracking")
        page.evaluate("window.__showChapter('01', '全画面分支 DefakerOne2 × 双名人并行追踪', 2800)")
        play_video(page, "#verifyVideo", 0.2)
        time.sleep(5.4)
        # Sweep cursor onto the interactive curve at ~2.5s to showcase live glass readout
        cbox = page.locator("#chartStage").bounding_box()
        if cbox:
            actor.move_to(cbox["x"] + 42 + (cbox["width"] - 60) * (2.5 / 16.0), cbox["y"] + cbox["height"] * 0.45, 0.42)
            time.sleep(1.3)
        # Quick Original vs Annotated flash
        actor.click('#videoSourceToggle button[data-vsrc="source"]', pause_after=1.7)
        actor.click('#videoSourceToggle button[data-vsrc="annotated"]', pause_after=1.7)
        pause_video(page, "#verifyVideo")

        # ---- Act 2: 42s Long-Video Pinpoint Localization (HERO MOMENT!) (~16.0s) ----
        print("[Act 2] 42s Partial-Splice Pinpoint Localization + Click-on-Curve Seek")
        actor.click('.case-pill[data-case="case_2"]', pause_after=0.6)
        page.evaluate("window.__showChapter('02', '42 秒长视频精准定位 2.5 秒局部换脸 · 对比旧基线误报', 3200)")
        # Hover directly over the 9.6s spike, pause so professor sees BiGRU 95% vs Baseline 0 chaos, then CLICK to seek!
        cbox2 = page.locator("#chartStage").bounding_box()
        if cbox2:
            pk_x = cbox2["x"] + 42 + (cbox2["width"] - 60) * (9.5 / 42.12)
            pk_y = cbox2["y"] + cbox2["height"] * 0.40
            actor.move_to(pk_x, pk_y, 0.5)
            time.sleep(1.4)
            page.evaluate("([x, y]) => window.__clickDemoRipple && window.__clickDemoRipple(x, y)", [pk_x, pk_y])
            page.mouse.click(pk_x, pk_y)
            # Move cursor slightly aside so the glowing orb & riding readout pill shine clearly while playing!
            actor.move_to(cbox2["x"] + cbox2["width"] - 60, cbox2["y"] - 24, 0.35)
        play_video(page, "#verifyVideo", 8.2)
        time.sleep(3.8)
        actor.click('#videoSourceToggle button[data-vsrc="source"]', pause_after=1.6)
        actor.click('#videoSourceToggle button[data-vsrc="annotated"]', pause_after=1.2)
        pause_video(page, "#verifyVideo")

        # ---- Act 3: Multi-Face Suppression + Spatial Heatmap Scan + Dual-FPR Calibration (~13.0s) ----
        print("[Act 3] Studio Multi-Face Suppression + GenD-CLIP Heatmap + 5%/1% FPR")
        actor.click('.case-pill[data-case="case_1"]', pause_after=0.5)
        page.evaluate("window.__showChapter('03', '多人路人消误报 · 空间热力图归因 · 双档位校准', 3000)")
        play_video(page, "#verifyVideo", 1.0)
        time.sleep(2.4)
        pause_video(page, "#verifyVideo")

        # Switch to Spatial Heatmap & slide blend 15% -> 100%
        actor.click('#evidenceSubTabs button[data-subtab="heatmap"]', pause_after=0.55)
        slider = page.locator("#hmAlphaSlider").bounding_box()
        if slider:
            actor.move_to(slider["x"] + slider["width"] * 0.16, slider["y"] + slider["height"] / 2, 0.36)
            page.mouse.click(slider["x"] + slider["width"] * 0.16, slider["y"] + slider["height"] / 2)
            time.sleep(0.85)
            actor.move_to(slider["x"] + slider["width"] * 0.96, slider["y"] + slider["height"] / 2, 0.36)
            page.mouse.click(slider["x"] + slider["width"] * 0.96, slider["y"] + slider["height"] / 2)
            time.sleep(0.85)

        # Flip back to Timeline and show FaceShifter 5% FPR -> 1% FPR live calibration switch
        actor.click('#evidenceSubTabs button[data-subtab="timeline"]', pause_after=0.35)
        actor.click('.case-pill[data-case="case_3"]', pause_after=0.5)
        play_video(page, "#verifyVideo", 1.2)
        time.sleep(0.8)
        actor.click('#modeSwitch button[data-mode="strict_1pct"]', pause_after=0.3)
        play_video(page, "#verifyVideo", 1.2)
        time.sleep(1.5)
        actor.click('#modeSwitch button[data-mode="balanced_5pct"]', pause_after=0.3)
        pause_video(page, "#verifyVideo")

        # ---- Act 4: Real-Time 1:N Celebrity Attribution via YuNet + ArcFace ONNX (~9.0s) ----
        print("[Act 4] Live 1:N Celebrity Gallery Attribution (Top-1 Celeb_id9 98.7%)")
        actor.click('#mainTabs button[data-tab="attribute"]', pause_after=0.4)
        page.evaluate("window.__showChapter('04', 'YuNet + ArcFace 实时 1:N 人物库换脸溯源', 2800)")
        page.wait_for_selector(".match-card.is-top1", timeout=15000)
        play_video(page, "#attrVideo", 0.5)
        time.sleep(4.2)
        pause_video(page, "#attrVideo")

        # ---- Act 5: Commercial Verified Metrics Closing Card (~4.4s) ----
        print("[Act 5] Verified Metrics Commercial Closing Card")
        page.evaluate("window.__setCursorVisible(false)")
        page.evaluate("window.__showOutro()")
        time.sleep(4.3)

        context.close()
        browser.close()

    webm_files = sorted(RAW_DIR.glob("*.webm"), key=lambda f: f.stat().st_mtime, reverse=True)
    if not webm_files:
        raise RuntimeError("No recorded webm video found.")
    raw_webm = webm_files[0]

    ffmpeg_bin = shutil.which("ffmpeg") or r"D:\ClaudeSkills\recommended-claude-stack\tool-bin\ffmpeg.cmd"
    subprocess.run(
        [
            ffmpeg_bin, "-y",
            "-ss", f"{trim_start_s:.2f}",
            "-i", str(raw_webm),
            "-vf", "scale=1440:900:flags=lanczos,fps=30",
            "-c:v", "libx264", "-preset", "medium", "-crf", "19",
            "-pix_fmt", "yuv420p", "-movflags", "+faststart",
            str(OUT_MP4),
        ],
        check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
    )
    shutil.rmtree(RAW_DIR, ignore_errors=True)
    size_mb = OUT_MP4.stat().st_size / (1024 * 1024)
    print(f"[Checks] console_errors={len(console_errors)}")
    if console_errors:
        print("Errors:", console_errors)
    print(f"[Done] Saved Promo Showcase MP4: {OUT_MP4} ({size_mb:.2f} MB)")


if __name__ == "__main__":
    record()
