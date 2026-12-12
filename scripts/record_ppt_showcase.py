"""Record the ~58-second 1440x900 PPT Showcase Model Video for FaceGuard v5.

Showcases BOTH teammates' real work seamlessly in one unified Moyin workbench:
  1. Path B (Qwen-2B + JSONL): Full-AI Silicon Valley CEOs 'Uptown Funk' MV w/ live Elon & Jensen boxes
  2. Path A (GenD-CLIP + TrackTempoNet): Studio multi-face background suppression + interactive Heatmap blend
  3. Path A (General Mode + Abstain): 42s partial-splice pinpoint seek (00:08.6-00:11.1) & Annotated/Source toggle
  4. Stage 4 Calibration: Unseen FaceShifter live Neyman-Pearson 5% FPR <-> 1% FPR verdict flip
  5. Tab 2 (1:N Attribution): Real ArcFace ONNX search across 20 celebrities hitting Top-1 Celeb_id9 + Report Export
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

CURSOR_SCRIPT = r"""
(() => {
  if (document.getElementById('__demo_cursor')) return;
  const style = document.createElement('style');
  style.textContent = `
    #__demo_cursor {
      position: fixed; left: -40px; top: -40px; z-index: 999999;
      width: 22px; height: 22px; pointer-events: none;
      transform: translate(-3px, -2px);
      filter: drop-shadow(0 2px 4px rgba(15, 23, 42, 0.35));
    }
    .__demo_ripple {
      position: fixed; z-index: 999998; pointer-events: none;
      width: 14px; height: 14px; border-radius: 50%;
      border: 2.5px solid #2b47c9;
      background: rgba(43, 71, 201, 0.18);
      transform: translate(-50%, -50%) scale(0.5);
      animation: __demo_pop 0.45s ease-out forwards;
    }
    @keyframes __demo_pop {
      to { transform: translate(-50%, -50%) scale(2.8); opacity: 0; }
    }
  `;
  document.head.appendChild(style);
  const cur = document.createElement('div');
  cur.id = '__demo_cursor';
  cur.innerHTML = `<svg viewBox="0 0 24 24" width="22" height="22">
    <path d="M4 2.5 L4 19.5 L8.6 15.2 L12.2 21.5 L14.6 20.1 L11.0 13.9 L17.4 13.9 Z"
          fill="#1b2333" stroke="#ffffff" stroke-width="1.7" stroke-linejoin="round"/>
  </svg>`;
  document.body.appendChild(cur);
  window.__moveDemoCursor = (x, y) => { cur.style.left = x + 'px'; cur.style.top = y + 'px'; };
  window.__clickDemoRipple = (x, y) => {
    const r = document.createElement('div');
    r.className = '__demo_ripple';
    r.style.left = x + 'px'; r.style.top = y + 'px';
    document.body.appendChild(r);
    setTimeout(() => r.remove(), 480);
  };
})();
"""


class SmoothActor:
    def __init__(self, page):
        self.page = page
        self.cx = 720.0
        self.cy = 380.0

    def move_to(self, x: float, y: float, duration_s: float = 0.38) -> None:
        steps = max(8, int(duration_s * 36))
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

    def click(self, selector: str, pause_after: float = 0.5) -> None:
        loc = self.page.locator(selector).first
        loc.scroll_into_view_if_needed()
        box = loc.bounding_box()
        if not box:
            raise RuntimeError(f"Element not visible: {selector}")
        tx = box["x"] + box["width"] / 2
        ty = box["y"] + box["height"] / 2
        self.move_to(tx, ty, 0.34)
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
        page.on("console", lambda m: console_errors.append(m.text) if m.type == "error" else None)
        page.on("pageerror", lambda err: console_errors.append(str(err)))

        page.goto(URL, wait_until="networkidle")
        page.wait_for_selector('.case-pill[data-case="case_5_qwen"]', timeout=10000)
        page.evaluate(CURSOR_SCRIPT)
        actor = SmoothActor(page)

        # ---- Scene 1: Full-AI Silicon Valley CEOs Chorus Dance (Qwen-2B + Interactive Chart) (~11s) ----
        print("[Scene 1] Qwen-2B Full-AI MV (Uptown Funk 5-CEO Chorus Dance)")
        actor.click('.case-pill[data-case="case_5_qwen"]', pause_after=0.8)
        play_video(page, "#verifyVideo", 0.3)
        time.sleep(3.8)
        # Sweep cursor over the interactive Qwen timeline chart to showcase live tooltip & playhead sync
        cbox = page.locator("#chartStage").bounding_box()
        if cbox:
            actor.move_to(cbox["x"] + cbox["width"] * 0.24, cbox["y"] + cbox["height"] * 0.45, 0.5)
            time.sleep(1.1)
        # Quick Annotated <-> Source toggle so judges see real original MV vs tracked overlay
        actor.click('#videoSourceToggle button[data-vsrc="source"]', pause_after=1.6)
        actor.click('#videoSourceToggle button[data-vsrc="annotated"]', pause_after=1.6)
        pause_video(page, "#verifyVideo")

        # ---- Scene 2: Case 1 Studio Multi-Face Suppression + Interactive GenD-CLIP Heatmap (~12s) ----
        print("[Scene 2] Case 1 Studio Multi-face + GenD-CLIP Spatial Heatmap Blend")
        actor.click('.case-pill[data-case="case_1"]', pause_after=0.6)
        play_video(page, "#verifyVideo", 1.2)
        time.sleep(3.4)
        pause_video(page, "#verifyVideo")

        # Switch to Spatial Heatmap & smoothly slide alpha 100% -> 20% -> 100%
        actor.click('#evidenceSubTabs button[data-subtab="heatmap"]', pause_after=0.6)
        page.evaluate("window.scrollTo({top: 230, behavior: 'smooth'})")
        time.sleep(0.7)
        slider = page.locator("#hmAlphaSlider").bounding_box()
        if slider:
            actor.move_to(slider["x"] + slider["width"] * 0.20, slider["y"] + slider["height"] / 2, 0.45)
            page.mouse.click(slider["x"] + slider["width"] * 0.20, slider["y"] + slider["height"] / 2)
            time.sleep(0.9)
            actor.move_to(slider["x"] + slider["width"] * 0.96, slider["y"] + slider["height"] / 2, 0.45)
            page.mouse.click(slider["x"] + slider["width"] * 0.96, slider["y"] + slider["height"] / 2)
            time.sleep(0.9)
        page.evaluate("window.scrollTo({top: 0, behavior: 'smooth'})")
        time.sleep(0.45)
        actor.click('#evidenceSubTabs button[data-subtab="timeline"]', pause_after=0.4)

        # ---- Scene 3: Case 2 42s Partial Splice (Interactive Curve Click-to-Seek + Annot/Source) (~11s) ----
        print("[Scene 3] Case 2 42s Partial Splice Pinpoint Localization")
        actor.click('.case-pill[data-case="case_2"]', pause_after=0.7)
        # Hover & click directly on the 9.8s forgery peak in the interactive curve to seek video!
        cbox2 = page.locator("#chartStage").bounding_box()
        if cbox2:
            pk_x = cbox2["x"] + 42 + (cbox2["width"] - 58) * (9.5 / 42.12)
            pk_y = cbox2["y"] + cbox2["height"] * 0.40
            actor.move_to(pk_x, pk_y, 0.45)
            time.sleep(0.8)
            page.evaluate("([x, y]) => window.__clickDemoRipple && window.__clickDemoRipple(x, y)", [pk_x, pk_y])
            page.mouse.click(pk_x, pk_y)
        play_video(page, "#verifyVideo", 8.5)
        time.sleep(3.2)
        # Quick compare Annotated vs Source video
        actor.click('#videoSourceToggle button[data-vsrc="source"]', pause_after=1.4)
        actor.click('#videoSourceToggle button[data-vsrc="annotated"]', pause_after=0.9)
        pause_video(page, "#verifyVideo")

        # ---- Scene 4: Case 3 Unseen FaceShifter + Neyman-Pearson 5% <-> 1% FPR Flip (~9s) ----
        print("[Scene 4] Case 3 Unseen FaceShifter & 5% / 1% FPR Calibration Switch")
        actor.click('.case-pill[data-case="case_3"]', pause_after=0.6)
        play_video(page, "#verifyVideo", 1.0)
        time.sleep(2.0)
        actor.click('#modeSwitch button[data-mode="strict_1pct"]', pause_after=2.4)
        actor.click('#modeSwitch button[data-mode="balanced_5pct"]', pause_after=1.2)
        pause_video(page, "#verifyVideo")

        # ---- Scene 5: Tab 2 Real ArcFace ONNX 1:N Celebrity Gallery Attribution + Report Export (~13s) ----
        print("[Scene 5] Tab 2 Real ArcFace ONNX 1:N Attribution across 20 Celebrities")
        actor.click('#mainTabs button[data-tab="attribute"]', pause_after=0.5)
        page.wait_for_selector(".match-card.is-top1", timeout=15000)
        play_video(page, "#attrVideo", 0.5)
        time.sleep(4.2)
        # Hover Top-1 match card & celebrity gallery
        top1 = page.locator(".match-card.is-top1").bounding_box()
        if top1:
            actor.move_to(top1["x"] + top1["width"] * 0.45, top1["y"] + top1["height"] / 2, 0.5)
            time.sleep(1.5)
        pause_video(page, "#attrVideo")

        # Finale: return to Tab 1 + open Export Report menu cleanly
        actor.click('#mainTabs button[data-tab="verify"]', pause_after=0.5)
        actor.click("#btnExportMenu", pause_after=1.8)

        raw_webm = pathlib.Path(page.video.path())
        context.close()
        browser.close()

    print(f"[Checks] console_errors={len(console_errors)}")
    if console_errors:
        print("Errors:", console_errors)

    ffmpeg_bin = shutil.which("ffmpeg") or "ffmpeg"
    subprocess.run(
        [
            ffmpeg_bin, "-y",
            "-i", str(raw_webm),
            "-vf", "fps=30,scale=1440:900:flags=lanczos",
            "-c:v", "libx264", "-preset", "slow", "-crf", "18",
            "-pix_fmt", "yuv420p", "-movflags", "+faststart",
            str(OUT_MP4),
        ],
        check=True,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    shutil.rmtree(RAW_DIR, ignore_errors=True)
    mb = OUT_MP4.stat().st_size / (1024 * 1024)
    print(f"[Done] Saved PPT Showcase MP4: {OUT_MP4} ({mb:.2f} MB)")


if __name__ == "__main__":
    record()
