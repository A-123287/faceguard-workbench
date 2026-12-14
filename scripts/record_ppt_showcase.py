"""Shoot a ~60s Editorial Commercial Promo Film (1440x900 30fps H.264) for FaceGuard Studio.

Design Language: Apple / Leica / Braun Swiss Editorial (Warm Alabaster #F5F5F2 + Obsidian #111317 + Signal Vermilion #E12D39).
Zero dark-navy AI templates. Real kinetic motion design:
  Act 0 (0:00–0:03.4): Studio-White Aperture Lock + Masked Wordmark Reveal + 3D Workbench Rise-In
  Act 1 (0:03.4–0:17.0): Pillar 1 & 2 — Whole-Video AI (85.4% Radial Gauge) + Face Identity Match (Elon & Jensen)
  Act 2 (0:17.0–0:35.0): Pillar 3 & 4 — 42s Long-Video Progressive Curve + Click-on-Peak Seek + Cinema Push-In Zoom
  Act 3 (0:35.0–0:47.5): Multi-Face Suppression + Heatmap Scan + 5%/1% FPR Live Calibration Flip
  Act 4 (0:47.5–0:55.5): Real-Time YuNet + ArcFace ONNX 1:N Retrieval (Top-1 Celeb_id9 98.7%)
  Act 5 (0:55.5–1:00.0): 3D Workbench Recede into Clean Studio-White Editorial Metrics End-Frame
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

STUDIO_DIRECTOR_SCRIPT = r"""
(() => {
  if (document.getElementById('__studio_director_css')) return;
  const style = document.createElement('style');
  style.id = '__studio_director_css';
  style.textContent = `
    body { perspective: 1600px; }
    #app {
      transition: transform 0.95s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.75s ease, filter 0.75s ease;
    }
    #app.is-stage-ready {
      transform: translate3d(0, 44px, 0) scale(0.91) rotateX(9deg);
      opacity: 0;
    }
    #app.is-stage-exit {
      transform: translate3d(0, -24px, 0) scale(0.94) rotateX(-5deg);
      opacity: 0;
    }
    #app.is-zoom-focus {
      transition: transform 1.05s cubic-bezier(0.22, 1, 0.36, 1);
      transform-origin: 34% 62%;
      transform: scale(1.055);
    }

    #__demo_cursor {
      position: fixed; left: -40px; top: -40px; z-index: 999999;
      width: 22px; height: 22px; pointer-events: none;
      transform: translate(-3px, -2px);
      filter: drop-shadow(0 3px 6px rgba(17, 19, 23, 0.28));
      transition: opacity 0.25s ease;
    }
    .__demo_ripple {
      position: fixed; z-index: 999998; pointer-events: none;
      width: 16px; height: 16px; border-radius: 50%;
      border: 2px solid #e12d39;
      background: rgba(225, 45, 57, 0.16);
      transform: translate(-50%, -50%) scale(0.4);
      animation: __rippleOut 0.52s cubic-bezier(0.22, 1, 0.36, 1) forwards;
    }
    @keyframes __rippleOut {
      to { transform: translate(-50%, -50%) scale(3.2); opacity: 0; }
    }

    /* Editorial Gallery-White Commercial Intro & Outro */
    .__ed_slate {
      position: fixed; inset: 0; z-index: 999900;
      display: grid; place-items: center;
      background: #f5f5f2;
      color: #111317;
      transition: opacity 0.65s cubic-bezier(0.22, 1, 0.36, 1), transform 0.65s cubic-bezier(0.22, 1, 0.36, 1);
    }
    .__ed_slate.is-hidden {
      opacity: 0; pointer-events: none; transform: translateY(-16px);
    }
    .__ed_center {
      display: grid; justify-items: center; gap: 18px;
      text-align: center; max-width: 980px; padding: 0 40px;
    }
    .__ed_aperture {
      width: 58px; height: 58px; color: #111317;
      animation: __apSnap 0.72s cubic-bezier(0.34, 1.48, 0.64, 1) both;
    }
    @keyframes __apSnap {
      0% { opacity: 0; transform: scale(1.65) rotate(-18deg); }
      100% { opacity: 1; transform: scale(1) rotate(0deg); }
    }
    .__ed_iris {
      fill: #e12d39; transform-origin: 12px 12px;
      animation: __irisPop 0.55s 0.25s cubic-bezier(0.34, 1.56, 0.64, 1) both;
    }
    @keyframes __irisPop {
      from { transform: scale(0); opacity: 0; }
      to { transform: scale(1); opacity: 1; }
    }
    .__ed_mask { overflow: hidden; padding: 4px 0; }
    .__ed_wordmark {
      font-family: "Inter", "SF Pro Display", "Segoe UI", sans-serif;
      font-size: 76px; font-weight: 800; letter-spacing: -0.04em; line-height: 1.02;
      color: #111317;
      animation: __maskRise 0.72s 0.14s cubic-bezier(0.22, 1, 0.36, 1) both;
    }
    .__ed_rule {
      width: 56px; height: 2px; background: #e12d39;
      transform-origin: center;
      animation: __ruleGrow 0.6s 0.34s cubic-bezier(0.22, 1, 0.36, 1) both;
    }
    @keyframes __ruleGrow {
      from { transform: scaleX(0); opacity: 0; }
      to { transform: scaleX(1); opacity: 1; }
    }
    .__ed_tagline {
      font-size: 15px; font-weight: 600; letter-spacing: 0.24em; text-transform: uppercase;
      color: #6b707a;
      animation: __maskRise 0.7s 0.36s cubic-bezier(0.22, 1, 0.36, 1) both;
    }
    .__ed_subzh {
      font-size: 20px; font-weight: 500; color: #3d424b; letter-spacing: 0.04em;
      animation: __maskRise 0.72s 0.44s cubic-bezier(0.22, 1, 0.36, 1) both;
    }
    @keyframes __maskRise {
      from { transform: translateY(112%); opacity: 0; }
      to { transform: translateY(0); opacity: 1; }
    }

    /* Editorial Outro Metrics Strip (Clean Swiss Monochrome) */
    .__ed_metrics {
      display: grid; grid-template-columns: repeat(4, minmax(170px, 1fr));
      gap: 24px; margin-top: 14px; padding: 26px 0;
      border-top: 1px solid #dcdcd6; border-bottom: 1px solid #dcdcd6;
      animation: __fadeSoft 0.75s 0.26s cubic-bezier(0.22, 1, 0.36, 1) both;
    }
    .__ed_m { display: grid; gap: 5px; text-align: center; }
    .__ed_m strong {
      font-size: 38px; font-weight: 800; letter-spacing: -0.03em; color: #111317;
      font-variant-numeric: tabular-nums;
    }
    .__ed_m.is-red strong { color: #e12d39; }
    .__ed_m span { font-size: 12.5px; font-weight: 650; color: #525760; }
    .__ed_m small { font-size: 11px; color: #8c919b; }
    .__ed_repo {
      font-family: "SF Mono", "Cascadia Mono", Consolas, monospace;
      font-size: 13px; color: #6b707a; letter-spacing: 0.02em;
      animation: __fadeSoft 0.75s 0.42s ease both;
    }
    @keyframes __fadeSoft {
      from { opacity: 0; transform: translateY(12px); }
      to { opacity: 1; transform: translateY(0); }
    }

    /* Minimal Swiss Floating Cue Pill (Bottom-Center, clean obsidian, unobtrusive) */
    #__studio_cue {
      position: fixed; bottom: 20px; left: 50%; z-index: 999800; pointer-events: none;
      transform: translate(-50%, 16px); opacity: 0;
      display: inline-flex; align-items: center; gap: 10px;
      padding: 8px 18px; border-radius: 99px;
      background: rgba(17, 19, 23, 0.90); color: #ffffff;
      backdrop-filter: blur(12px);
      box-shadow: 0 12px 30px rgba(17, 19, 23, 0.22);
      font-size: 13px; font-weight: 600; letter-spacing: 0.015em;
      transition: opacity 0.36s ease, transform 0.36s cubic-bezier(0.22, 1, 0.36, 1);
    }
    #__studio_cue.is-show { opacity: 1; transform: translate(-50%, 0); }
    #__studio_cue i {
      width: 7px; height: 7px; border-radius: 50%; background: #e12d39;
    }
  `;
  document.head.appendChild(style);

  const cur = document.createElement('div');
  cur.id = '__demo_cursor';
  cur.style.opacity = '0';
  cur.innerHTML = `<svg viewBox="0 0 24 24" width="22" height="22">
    <path d="M4 2.5 L4 19.5 L8.6 15.2 L12.2 21.5 L14.6 20.1 L11.0 13.9 L17.4 13.9 Z"
          fill="#111317" stroke="#ffffff" stroke-width="1.8" stroke-linejoin="round"/>
  </svg>`;
  document.body.appendChild(cur);

  const cue = document.createElement('div');
  cue.id = '__studio_cue';
  document.body.appendChild(cue);

  window.__setCursorVisible = (v) => { cur.style.opacity = v ? '1' : '0'; };
  window.__moveDemoCursor = (x, y) => { cur.style.left = x + 'px'; cur.style.top = y + 'px'; };
  window.__clickDemoRipple = (x, y) => {
    const r = document.createElement('div');
    r.className = '__demo_ripple';
    r.style.left = x + 'px'; r.style.top = y + 'px';
    document.body.appendChild(r);
    setTimeout(() => r.remove(), 540);
  };

  let cueTimer = null;
  window.__showCue = (text, holdMs = 2600) => {
    cue.innerHTML = `<i></i><span>${text}</span>`;
    cue.classList.add('is-show');
    clearTimeout(cueTimer);
    cueTimer = setTimeout(() => cue.classList.remove('is-show'), holdMs);
  };

  window.__prepStageHidden = () => {
    const app = document.getElementById('app');
    if (app) app.classList.add('is-stage-ready');
  };

  window.__showIntro = () => {
    const el = document.createElement('div');
    el.id = '__ed_intro';
    el.className = '__ed_slate';
    el.innerHTML = `
      <div class="__ed_center">
        <svg class="__ed_aperture" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round">
          <path d="M4 8V5.5A1.5 1.5 0 0 1 5.5 4H8"/>
          <path d="M16 4h2.5A1.5 1.5 0 0 1 20 5.5V8"/>
          <path d="M20 16v2.5a1.5 1.5 0 0 1-1.5 1.5H16"/>
          <path d="M8 20H5.5A1.5 1.5 0 0 1 4 18.5V16"/>
          <circle class="__ed_iris" cx="12" cy="12" r="3" stroke="none"/>
        </svg>
        <div class="__ed_mask"><div class="__ed_wordmark">FaceGuard</div></div>
        <div class="__ed_rule"></div>
        <div class="__ed_mask"><div class="__ed_tagline">AI Video Forensics</div></div>
        <div class="__ed_mask"><div class="__ed_subzh">整片真伪判定 · 人脸身份匹配 · 逐帧假脸概率 · 造假时段定位</div></div>
      </div>
    `;
    document.body.appendChild(el);
  };

  window.__revealWorkbench = () => {
    const intro = document.getElementById('__ed_intro');
    if (intro) { intro.classList.add('is-hidden'); setTimeout(() => intro.remove(), 700); }
    const app = document.getElementById('app');
    if (app) app.classList.remove('is-stage-ready');
  };

  window.__setZoomFocus = (on) => {
    const app = document.getElementById('app');
    if (app) app.classList.toggle('is-zoom-focus', Boolean(on));
  };

  window.__showOutro = () => {
    const app = document.getElementById('app');
    if (app) app.classList.add('is-stage-exit');
    const el = document.createElement('div');
    el.id = '__ed_outro';
    el.className = '__ed_slate is-hidden';
    el.innerHTML = `
      <div class="__ed_center">
        <div class="__ed_mask"><div class="__ed_wordmark" style="font-size:58px">FaceGuard</div></div>
        <div class="__ed_rule"></div>
        <div class="__ed_metrics">
          <div class="__ed_m">
            <strong>98.43%</strong>
            <span>FF++ c23 AUROC</span>
            <small>Celeb-DF 跨库 94.89%</small>
          </div>
          <div class="__ed_m is-red">
            <strong>79.02%</strong>
            <span>AP@tIoU 0.50</span>
            <small>115 条混剪命中 93 条</small>
          </div>
          <div class="__ed_m">
            <strong>0.79%</strong>
            <span>路人背景误报</span>
            <small>BiGRU 画质门控抑制</small>
          </div>
          <div class="__ed_m">
            <strong>50 / 50</strong>
            <span>DefakerOne2 检出</span>
            <small>GenBuster 零误报</small>
          </div>
        </div>
        <div class="__ed_repo">github.com/FaceGuard-Lab/FaceGuard</div>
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

    def move_to(self, x: float, y: float, duration_s: float = 0.34) -> None:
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
        page.evaluate(STUDIO_DIRECTOR_SCRIPT)
        actor = SmoothActor(page)

        # Pre-cue video & hide stage in 3D ready pose behind clean studio-white opening
        play_video(page, "#verifyVideo", 0.2)
        pause_video(page, "#verifyVideo")
        page.evaluate("window.__prepStageHidden(); window.__showIntro();")
        time.sleep(0.18)
        trim_start_s = max(0.0, time.monotonic() - t_rec_start + 0.06)

        # ---- Act 0: Studio-White Editorial Opening + 3D Workbench Rise-In (~3.4s) ----
        print("[Act 0] Editorial Studio-White Opening + 3D Workbench Reveal")
        time.sleep(2.75)
        page.evaluate("window.__revealWorkbench()")
        # Re-trigger Case 01 biometric scan + progressive curve draw right as workbench rises into view!
        page.click('.case-pill[data-case="case_5_qwen"]')
        time.sleep(0.85)
        page.evaluate("window.__setCursorVisible(true)")

        # ---- Act 1: Whole-Video AI (85.4% Radial Gauge) + Face Match (~13.5s) ----
        print("[Act 1] DefakerOne2 Full-Video AI + Elon & Jensen Identity Match")
        page.evaluate("window.__showCue('整片 AI 概率 85.4% · 并行锁定 Elon Musk & Jensen Huang', 3000)")
        play_video(page, "#verifyVideo", 0.2)
        time.sleep(5.2)
        cbox = page.locator("#chartStage").bounding_box()
        if cbox:
            actor.move_to(cbox["x"] + 40 + (cbox["width"] - 56) * (2.5 / 16.0), cbox["y"] + cbox["height"] * 0.45, 0.42)
            time.sleep(1.25)
        actor.click('#videoSourceToggle button[data-vsrc="source"]', pause_after=1.6)
        actor.click('#videoSourceToggle button[data-vsrc="annotated"]', pause_after=1.5)
        pause_video(page, "#verifyVideo")

        # ---- Act 2: 42s Long Video Progressive Curve + Cinema Push-In Zoom (~17.5s) ----
        print("[Act 2] 42s Partial Splice + Progressive Curve Reveal + Cinema Push-In")
        actor.click('.case-pill[data-case="case_2"]', pause_after=0.95)  # Watch progressive curve draw-in!
        page.evaluate("window.__showCue('逐帧假脸概率曲线 · 一刀切出 00:08.6 – 00:11.1 造假时段', 3400)")
        cbox2 = page.locator("#chartStage").bounding_box()
        if cbox2:
            pk_x = cbox2["x"] + 40 + (cbox2["width"] - 56) * (9.5 / 42.12)
            pk_y = cbox2["y"] + cbox2["height"] * 0.40
            actor.move_to(pk_x, pk_y, 0.46)
            time.sleep(1.2)
            page.evaluate("([x, y]) => window.__clickDemoRipple && window.__clickDemoRipple(x, y)", [pk_x, pk_y])
            page.mouse.click(pk_x, pk_y)
            actor.move_to(cbox2["x"] + cbox2["width"] - 40, cbox2["y"] - 22, 0.3)

        # Gentle Cinema Push-In Zoom on Video + Curve during the 2.5s fake-face moment!
        page.evaluate("window.__setZoomFocus(true)")
        play_video(page, "#verifyVideo", 8.1)
        time.sleep(3.9)
        page.evaluate("window.__setZoomFocus(false)")
        time.sleep(0.75)
        actor.click('#videoSourceToggle button[data-vsrc="source"]', pause_after=1.4)
        actor.click('#videoSourceToggle button[data-vsrc="annotated"]', pause_after=1.1)
        pause_video(page, "#verifyVideo")

        # ---- Act 3: Multi-Face + Heatmap Scan + 5%/1% FPR Calibration (~12.0s) ----
        print("[Act 3] Multi-Face Suppression + Heatmap Scan + FPR Switch")
        actor.click('.case-pill[data-case="case_1"]', pause_after=0.6)
        page.evaluate("window.__showCue('多人同框路人零误报 · GenD-CLIP 空间热力图归因', 2800)")
        play_video(page, "#verifyVideo", 0.8)
        time.sleep(2.2)
        pause_video(page, "#verifyVideo")

        actor.click('#evidenceSubTabs button[data-subtab="heatmap"]', pause_after=0.5)
        slider = page.locator("#hmAlphaSlider").bounding_box()
        if slider:
            actor.move_to(slider["x"] + slider["width"] * 0.16, slider["y"] + slider["height"] / 2, 0.35)
            page.mouse.click(slider["x"] + slider["width"] * 0.16, slider["y"] + slider["height"] / 2)
            time.sleep(0.8)
            actor.move_to(slider["x"] + slider["width"] * 0.96, slider["y"] + slider["height"] / 2, 0.35)
            page.mouse.click(slider["x"] + slider["width"] * 0.96, slider["y"] + slider["height"] / 2)
            time.sleep(0.8)

        actor.click('#evidenceSubTabs button[data-subtab="timeline"]', pause_after=0.3)
        actor.click('.case-pill[data-case="case_3"]', pause_after=0.45)
        play_video(page, "#verifyVideo", 1.2)
        time.sleep(0.95)
        actor.click('#modeSwitch button[data-mode="strict_1pct"]', pause_after=0.35)
        play_video(page, "#verifyVideo", 1.2)
        time.sleep(1.5)
        actor.click('#modeSwitch button[data-mode="balanced_5pct"]', pause_after=0.3)
        pause_video(page, "#verifyVideo")

        # ---- Act 4: Real-Time 1:N Celebrity Gallery Attribution (~8.0s) ----
        print("[Act 4] Live 1:N Celebrity Attribution (Top-1 98.7%)")
        actor.click('#mainTabs button[data-tab="attribute"]', pause_after=0.4)
        page.evaluate("window.__showCue('YuNet + ArcFace · 20 人底库实时 1:N 溯源命中 Top-1', 2800)")
        page.wait_for_selector(".match-card.is-top1", timeout=15000)
        play_video(page, "#attrVideo", 0.5)
        time.sleep(4.2)
        pause_video(page, "#attrVideo")

        # ---- Act 5: Studio-White Editorial Outro Metrics End-Frame (~4.3s) ----
        print("[Act 5] Studio-White Editorial Metrics End-Frame")
        page.evaluate("window.__setCursorVisible(false); window.__showOutro();")
        time.sleep(4.2)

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
    print(f"[Done] Saved Studio Promo Film: {OUT_MP4} ({size_mb:.2f} MB)")


if __name__ == "__main__":
    record()
