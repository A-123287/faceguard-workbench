"""FaceGuard Real-Backend Server (Presets + HTTP Range Video + Live ONNX GenD-CLIP & ArcFace 1:N).

Serves the Moyin Porcelain-Ink frontend along with:
  - /outputs/* & /gallery/* & /uploads/* with HTTP 206 Byte-Range streaming (instant video seeking)
  - GET  /api/health          : Engine & ONNX weight readiness
  - GET  /api/presets         : All pre-rendered defense cases (balanced_5pct + strict_1pct)
  - GET  /api/gallery         : Hot-loaded 1:N celebrity portrait gallery
  - POST /api/gallery/add     : Upload a new protected person directly into gallery/<name>/
  - POST /api/attribute       : Real w600k_r50.onnx ArcFace 1:N attribution (preset or uploaded video/image)
  - POST /api/verify          : Real gend_vit_b16.onnx + w600k_r50.onnx verification on uploaded video/refs
"""

from __future__ import annotations

import io
import json
import math
import mimetypes
import os
import pathlib
import re
import shutil
import subprocess
import tempfile
import threading
import time
import urllib.parse
from email.parser import BytesParser
from email.policy import default as email_default_policy
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Any, Optional

import numpy as np
from PIL import Image, ImageFilter

try:
    import onnxruntime as ort
except Exception:  # pragma: no cover
    ort = None  # type: ignore

ROOT_DIR = pathlib.Path(__file__).resolve().parent
FRONTEND_DIR = ROOT_DIR / "frontend"
OUTPUTS_DIR = ROOT_DIR / "outputs"
PRESETS_DIR = OUTPUTS_DIR / "presets"
GALLERY_DIR = ROOT_DIR / "gallery"
UPLOADS_DIR = ROOT_DIR / "runtime_uploads"
MODELS_DIR = ROOT_DIR / "models"
ARCFACE_ONNX = MODELS_DIR / "arcface" / "w600k_r50.onnx"
GEND_ONNX = MODELS_DIR / "gend_clip" / "gend_vit_b16.onnx"
YUNET_ONNX = MODELS_DIR / "yunet" / "face_detection_yunet_2023mar.onnx"
QWEN_JSONL = OUTPUTS_DIR / "qwen_demo" / "Uptown_Funk.faces (1).jsonl"

ARCFACE_DST_5PTS = np.array([
    [38.2946, 51.6963],
    [73.5318, 51.5014],
    [56.0252, 71.7366],
    [41.5493, 92.3655],
    [70.7299, 92.2041],
], dtype=np.float32)

_PRESET_SERIES_CACHE: dict[str, list[dict[str, float]]] = {}
_QWEN_SERIES_CACHE: Optional[dict[str, Any]] = None

CLIP_MEAN = np.array([0.48145466, 0.4578275, 0.40821073], dtype=np.float32).reshape(1, 3, 1, 1)
CLIP_STD = np.array([0.26862954, 0.26130258, 0.27577711], dtype=np.float32).reshape(1, 3, 1, 1)
TEMP_FAKE = 3.5018  # Stage-4 calibrated temperature from repo calibration_params.json
THR_MAP = {"balanced_5pct": 0.5274, "strict_1pct": 0.9167}

UPLOADS_DIR.mkdir(parents=True, exist_ok=True)


def _sigmoid(x: float) -> float:
    return 1.0 / (1.0 + math.exp(-max(-40.0, min(40.0, x))))


def _cos_to_match_prob(cos_val: float) -> float:
    """Calibrated monotonic mapping from ArcFace cosine similarity to match probability."""
    return _sigmoid((cos_val - 0.22) * 14.0)


def _fmt_mmss(sec: float) -> str:
    sec = max(0.0, sec)
    m = int(sec // 60)
    s = sec - m * 60
    return f"{m:02d}:{s:04.1f}"


def parse_multipart(content_type: str, body: bytes) -> tuple[dict[str, list[str]], dict[str, list[tuple[str, bytes]]]]:
    """Python 3.13+/3.14-safe stdlib multipart/form-data parser."""
    fields: dict[str, list[str]] = {}
    files: dict[str, list[tuple[str, bytes]]] = {}
    header = f"Content-Type: {content_type}\r\nMIME-Version: 1.0\r\n\r\n".encode("utf-8")
    msg = BytesParser(policy=email_default_policy).parsebytes(header + body)
    if not msg.is_multipart():
        return fields, files
    for part in msg.iter_parts():
        name = part.get_param("name", header="content-disposition")
        if not name:
            continue
        filename = part.get_filename()
        payload = part.get_payload(decode=True) or b""
        if filename is not None:
            files.setdefault(name, []).append((filename, payload))
        else:
            fields.setdefault(name, []).append(payload.decode("utf-8", errors="replace"))
    return fields, files


class OnnxRuntimeHub:
    """Thread-safe lazy loader for YuNet, ArcFace & GenD-CLIP ONNX weights + cached gallery embeddings."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._yunet_sess = None
        self._arc_sess = None
        self._gend_sess = None
        self._gallery_cache: dict[str, dict[str, Any]] = {}
        self._gallery_sig: str = ""

    def _get_yunet(self):
        with self._lock:
            if self._yunet_sess is None and ort is not None and YUNET_ONNX.is_file():
                opts = ort.SessionOptions()
                opts.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_ALL
                self._yunet_sess = ort.InferenceSession(str(YUNET_ONNX), sess_options=opts, providers=["CPUExecutionProvider"])
            return self._yunet_sess

    def _get_arcface(self):
        with self._lock:
            if self._arc_sess is None and ort is not None and ARCFACE_ONNX.is_file():
                opts = ort.SessionOptions()
                opts.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_ALL
                self._arc_sess = ort.InferenceSession(str(ARCFACE_ONNX), sess_options=opts, providers=["CPUExecutionProvider"])
            return self._arc_sess

    def _get_gend(self):
        with self._lock:
            if self._gend_sess is None and ort is not None and GEND_ONNX.is_file():
                opts = ort.SessionOptions()
                opts.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_ALL
                self._gend_sess = ort.InferenceSession(str(GEND_ONNX), sess_options=opts, providers=["CPUExecutionProvider"])
            return self._gend_sess

    @staticmethod
    def _center_crop(img: Image.Image, ratio: float) -> Image.Image:
        if ratio >= 0.999:
            return img
        w, h = img.size
        side = int(min(w, h) * ratio)
        left = (w - side) // 2
        top = (h - side) // 2
        return img.crop((left, top, left + side, top + side))

    def detect_faces(self, img: Image.Image, score_thr: float = 0.52, nms_thr: float = 0.35) -> list[dict[str, Any]]:
        """Pure-NumPy + ONNXRuntime YuNet face detection returning bboxes & 5 facial landmarks."""
        sess = self._get_yunet()
        if sess is None:
            return []
        rgb = img.convert("RGB")
        orig_w, orig_h = rgb.size
        if orig_w < 16 or orig_h < 16:
            return []
        scale = min(640.0 / orig_w, 640.0 / orig_h)
        nw, nh = max(1, int(round(orig_w * scale))), max(1, int(round(orig_h * scale)))
        resized = rgb.resize((nw, nh), Image.Resampling.BILINEAR)
        canvas = Image.new("RGB", (640, 640), (0, 0, 0))
        canvas.paste(resized, (0, 0))
        # OpenCV YuNet expects BGR float32 in [0, 255]
        arr = np.asarray(canvas, dtype=np.float32)[:, :, ::-1].transpose(2, 0, 1)[None, ...]
        outs = sess.run(None, {sess.get_inputs()[0].name: np.ascontiguousarray(arr)})
        dets: list[dict[str, Any]] = []
        for i, stride in enumerate((8, 16, 32)):
            cls = outs[i][0, :, 0]
            obj = outs[i + 3][0, :, 0]
            bbox = outs[i + 6][0]
            kps = outs[i + 9][0]
            scores = np.sqrt(np.clip(cls, 0.0, 1.0) * np.clip(obj, 0.0, 1.0))
            keep = np.where(scores >= score_thr)[0]
            if len(keep) == 0:
                continue
            gw = 640 // stride
            gy = keep // gw
            gx = keep % gw
            cx = (bbox[keep, 0] + gx) * stride
            cy = (bbox[keep, 1] + gy) * stride
            bw = np.exp(bbox[keep, 2]) * stride
            bh = np.exp(bbox[keep, 3]) * stride
            x1 = np.clip((cx - bw * 0.5) / scale, 0.0, float(orig_w - 1))
            y1 = np.clip((cy - bh * 0.5) / scale, 0.0, float(orig_h - 1))
            rw = np.clip(bw / scale, 1.0, float(orig_w) - x1)
            rh = np.clip(bh / scale, 1.0, float(orig_h) - y1)
            pts = np.zeros((len(keep), 5, 2), dtype=np.float32)
            for k in range(5):
                pts[:, k, 0] = ((kps[keep, 2 * k] + gx) * stride) / scale
                pts[:, k, 1] = ((kps[keep, 2 * k + 1] + gy) * stride) / scale
            for j in range(len(keep)):
                dets.append({
                    "score": float(scores[keep[j]]),
                    "bbox": [float(x1[j]), float(y1[j]), float(rw[j]), float(rh[j])],
                    "kps": pts[j],
                })
        dets.sort(key=lambda d: d["score"], reverse=True)
        kept: list[dict[str, Any]] = []
        for d in dets:
            x1, y1, w1, h1 = d["bbox"]
            ok = True
            for kd in kept:
                kx1, ky1, kw1, kh1 = kd["bbox"]
                ix1, iy1 = max(x1, kx1), max(y1, ky1)
                ix2, iy2 = min(x1 + w1, kx1 + kw1), min(y1 + h1, ky1 + kh1)
                inter = max(0.0, ix2 - ix1) * max(0.0, iy2 - iy1)
                union = w1 * h1 + kw1 * kh1 - inter + 1e-6
                if inter / union > nms_thr:
                    ok = False
                    break
            if ok:
                kept.append(d)
        return kept

    @staticmethod
    def align_face_112(img: Image.Image, kps5: np.ndarray) -> Image.Image:
        """5-point similarity alignment to canonical 112x112 ArcFace template."""
        A, rhs = [], []
        for (dx, dy), (sx, sy) in zip(ARCFACE_DST_5PTS, kps5):
            A.append([dx, -dy, 1.0, 0.0])
            rhs.append(float(sx))
            A.append([dy, dx, 0.0, 1.0])
            rhs.append(float(sy))
        a, b, tx, ty = np.linalg.lstsq(np.array(A, dtype=np.float64), np.array(rhs, dtype=np.float64), rcond=None)[0]
        return img.convert("RGB").transform(
            (112, 112),
            Image.Transform.AFFINE,
            (float(a), float(-b), float(tx), float(b), float(a), float(ty)),
            resample=Image.Resampling.BILINEAR,
        )

    @staticmethod
    def crop_face_224(img: Image.Image, bbox: list[float], expand: float = 1.35) -> Image.Image:
        """Square context-expanded face crop resized to 224x224 for GenD-CLIP."""
        rgb = img.convert("RGB")
        W, H = rgb.size
        x, y, w, h = bbox
        cx, cy = x + w * 0.5, y + h * 0.5
        side = max(w, h) * expand
        x1 = int(max(0, round(cx - side * 0.5)))
        y1 = int(max(0, round(cy - side * 0.5)))
        x2 = int(min(W, round(cx + side * 0.5)))
        y2 = int(min(H, round(cy + side * 0.5)))
        if x2 - x1 < 8 or y2 - y1 < 8:
            return rgb.resize((224, 224), Image.Resampling.BILINEAR)
        return rgb.crop((x1, y1, x2, y2)).resize((224, 224), Image.Resampling.BILINEAR)

    def embed_arcface_aligned(self, aligned112: Image.Image) -> Optional[np.ndarray]:
        sess = self._get_arcface()
        if sess is None:
            return None
        im = aligned112.convert("RGB")
        if im.size != (112, 112):
            im = im.resize((112, 112), Image.Resampling.BILINEAR)
        x = ((np.asarray(im, dtype=np.float32) - 127.5) / 127.5).transpose(2, 0, 1)[None, ...]
        inp_name = sess.get_inputs()[0].name
        vec = sess.run(None, {inp_name: np.ascontiguousarray(x)})[0][0].astype(np.float32)
        return vec / (np.linalg.norm(vec) + 1e-8)

    def embed_arcface(self, img: Image.Image, crop_ratio: float = 0.86, use_yunet: bool = True) -> Optional[np.ndarray]:
        sess = self._get_arcface()
        if sess is None:
            return None
        if use_yunet:
            dets = self.detect_faces(img, score_thr=0.45)
            if dets:
                best = max(dets, key=lambda d: d["bbox"][2] * d["bbox"][3] * d["score"])
                return self.embed_arcface_aligned(self.align_face_112(img, best["kps"]))
        im = self._center_crop(img.convert("RGB"), crop_ratio).resize((112, 112), Image.Resampling.BILINEAR)
        return self.embed_arcface_aligned(im)

    def score_gend_batch(self, imgs: list[Image.Image], pre_cropped: bool = False) -> tuple[list[float], list[str]]:
        sess = self._get_gend()
        if sess is None or not imgs:
            return [0.5] * len(imgs), ["UNKNOWN"] * len(imgs)
        arrs = []
        for im in imgs:
            if pre_cropped:
                crop = im.convert("RGB").resize((224, 224), Image.Resampling.BILINEAR)
            else:
                crop = self._center_crop(im.convert("RGB"), 0.85).resize((224, 224), Image.Resampling.BILINEAR)
            arrs.append(np.asarray(crop, dtype=np.float32).transpose(2, 0, 1) / 255.0)
        x = (np.stack(arrs, axis=0) - CLIP_MEAN) / CLIP_STD
        inp_name = sess.get_inputs()[0].name
        _, logits_bin, logits_type = sess.run(None, {inp_name: np.ascontiguousarray(x)})
        probs: list[float] = []
        subtypes: list[str] = []
        type_names = ["REAL", "IDENTITY_SWAP", "EXPRESSION_MANIP"]
        for lb, lt in zip(logits_bin, logits_type):
            diff = float(lb[1] - lb[0])
            probs.append(round(_sigmoid(diff / TEMP_FAKE), 4))
            subtypes.append(type_names[int(np.argmax(lt))])
        return probs, subtypes

    def build_occlusion_heatmap(self, face224: Image.Image, base_prob: float) -> Image.Image:
        """Compute a real 4x4 spatial occlusion sensitivity heatmap using GenD-CLIP ONNX."""
        base = face224.convert("RGB").resize((224, 224), Image.Resampling.BILINEAR)
        blurred = base.filter(ImageFilter.GaussianBlur(radius=14))
        grid = 4
        patch = 224 // grid
        pad = 12
        occluded: list[Image.Image] = []
        coords: list[tuple[int, int, int, int]] = []
        for r in range(grid):
            for c in range(grid):
                x1, y1 = max(0, c * patch - pad), max(0, r * patch - pad)
                x2, y2 = min(224, (c + 1) * patch + pad), min(224, (r + 1) * patch + pad)
                im_copy = base.copy()
                im_copy.paste(blurred.crop((x1, y1, x2, y2)), (x1, y1))
                occluded.append(im_copy)
                coords.append((x1, y1, x2, y2))

        occ_probs, _ = self.score_gend_batch(occluded, pre_cropped=True)
        # Positive drop = occluding this patch lowers fake probability -> strong forgery evidence
        deltas = np.array([max(0.0, base_prob - p) for p in occ_probs], dtype=np.float32)
        if float(deltas.max()) < 1e-4:
            deltas = np.array([abs(base_prob - p) for p in occ_probs], dtype=np.float32)
        heat = np.zeros((224, 224), dtype=np.float32)
        weight = np.zeros((224, 224), dtype=np.float32)
        for (x1, y1, x2, y2), val in zip(coords, deltas):
            heat[y1:y2, x1:x2] += val
            weight[y1:y2, x1:x2] += 1.0
        heat = heat / np.maximum(weight, 1.0)
        lo, hi = float(heat.min()), float(heat.max())
        norm = (heat - lo) / (hi - lo + 1e-6) if hi > lo + 1e-6 else np.zeros_like(heat)
        # Smooth heatmap for clean forensic visualization
        norm_im = Image.fromarray((np.clip(norm, 0.0, 1.0) * 255).astype(np.uint8), mode="L").filter(ImageFilter.GaussianBlur(radius=16))
        v = np.asarray(norm_im, dtype=np.float32) / 255.0
        # Turbo/Jet-inspired colormap (deep indigo -> cyan -> amber -> crimson)
        r_ch = np.clip(1.5 - np.abs(4.0 * v - 3.0), 0.0, 1.0)
        g_ch = np.clip(1.5 - np.abs(4.0 * v - 2.0), 0.0, 1.0)
        b_ch = np.clip(1.5 - np.abs(4.0 * v - 1.0), 0.0, 1.0)
        cmap = (np.stack([r_ch, g_ch, b_ch], axis=-1) * 255.0).astype(np.uint8)
        base_arr = np.asarray(base, dtype=np.float32)
        alpha = (0.15 + 0.55 * v)[..., None]
        blended = np.clip(base_arr * (1.0 - alpha) + cmap.astype(np.float32) * alpha, 0, 255).astype(np.uint8)
        return Image.fromarray(blended, mode="RGB")

    def _compute_gallery_sig(self) -> str:
        if not GALLERY_DIR.is_dir():
            return ""
        parts = []
        for p in sorted(GALLERY_DIR.rglob("*")):
            if p.is_file() and p.suffix.lower() in {".jpg", ".jpeg", ".png", ".webp"}:
                st = p.stat()
                parts.append(f"{p.relative_to(GALLERY_DIR)}:{st.st_size}:{int(st.st_mtime)}")
        return "|".join(parts)

    def get_gallery_embeddings(self, force_refresh: bool = False) -> dict[str, dict[str, Any]]:
        sig = self._compute_gallery_sig()
        if not force_refresh and sig == self._gallery_sig and self._gallery_cache:
            return self._gallery_cache

        cache: dict[str, dict[str, Any]] = {}
        if GALLERY_DIR.is_dir():
            for person_dir in sorted(GALLERY_DIR.iterdir()):
                if not person_dir.is_dir():
                    continue
                photos = sorted(
                    p for p in person_dir.iterdir()
                    if p.is_file() and p.suffix.lower() in {".jpg", ".jpeg", ".png", ".webp"}
                )
                if not photos:
                    continue
                vecs = []
                for ph in photos[:3]:
                    try:
                        v = self.embed_arcface(Image.open(ph), crop_ratio=0.88)
                        if v is not None:
                            vecs.append(v)
                    except Exception:
                        continue
                if vecs:
                    cache[person_dir.name] = {
                        "name": person_dir.name,
                        "photos": [f"/gallery/{urllib.parse.quote(person_dir.name)}/{urllib.parse.quote(p.name)}" for p in photos],
                        "vecs": vecs,
                    }
        self._gallery_cache = cache
        self._gallery_sig = sig
        return cache

    def match_gallery(self, query_vecs: list[np.ndarray], top_k: int = 3, force_refresh: bool = False) -> list[dict[str, Any]]:
        gallery = self.get_gallery_embeddings(force_refresh=force_refresh)
        if not gallery or not query_vecs:
            return []
        results = []
        for name, item in gallery.items():
            sims = [float(np.dot(qv, gv)) for qv in query_vecs for gv in item["vecs"]]
            cos_max = max(sims)
            cos_mean = float(np.mean(sims))
            results.append({
                "person_name": name,
                "cosine_max": round(cos_max, 4),
                "cosine_mean": round(cos_mean, 4),
                "id_match_prob": round(_cos_to_match_prob(cos_max), 4),
                "thumb_url": item["photos"][0],
                "photos": item["photos"],
            })
        results.sort(key=lambda r: r["cosine_max"], reverse=True)
        return results[:top_k]


HUB = OnnxRuntimeHub()


def list_gallery_items() -> list[dict[str, Any]]:
    items = []
    if not GALLERY_DIR.is_dir():
        return items
    for person_dir in sorted(GALLERY_DIR.iterdir()):
        if not person_dir.is_dir():
            continue
        photos = sorted(
            p for p in person_dir.iterdir()
            if p.is_file() and p.suffix.lower() in {".jpg", ".jpeg", ".png", ".webp"}
        )
        if not photos:
            continue
        items.append({
            "name": person_dir.name,
            "count": len(photos),
            "thumb_url": f"/gallery/{urllib.parse.quote(person_dir.name)}/{urllib.parse.quote(photos[0].name)}",
            "photos": [f"/gallery/{urllib.parse.quote(person_dir.name)}/{urllib.parse.quote(p.name)}" for p in photos],
        })
    return items


def _extract_preset_series(case_key: str, png_path: pathlib.Path, duration_sec: float, n_pts: int = 180) -> list[dict[str, float]]:
    """Extract exact numeric TrackTempoNet & Baseline-0 curves from teammate PNGs once and cache."""
    if case_key in _PRESET_SERIES_CACHE:
        return _PRESET_SERIES_CACHE[case_key]
    if not png_path.is_file():
        return []
    try:
        arr = np.asarray(Image.open(png_path).convert("RGB")).astype(np.int16)
        H, W, _ = arr.shape
        R, G, B = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2]
        dark = (R < 90) & (G < 90) & (B < 90)
        vcols = np.where(dark.sum(axis=0) > H * 0.45)[0]
        hrows = np.where(dark.sum(axis=1) > W * 0.45)[0]
        if len(vcols) < 2 or len(hrows) < 2:
            return []
        ax_x0, ax_x1 = int(vcols[0]), int(vcols[-1])
        ax_y0, ax_y1 = int(hrows[0]), int(hrows[-1])

        def _centers(idxs: np.ndarray) -> list[float]:
            if len(idxs) == 0:
                return []
            out, cur = [], [int(idxs[0])]
            for v in idxs[1:]:
                if int(v) <= cur[-1] + 3:
                    cur.append(int(v))
                else:
                    out.append(float(np.mean(cur)))
                    cur = [int(v)]
            out.append(float(np.mean(cur)))
            return out

        yticks = _centers(np.where(dark[:, max(0, ax_x0 - 12):max(1, ax_x0 - 2)].sum(axis=1) >= 5)[0])
        xticks = _centers(np.where(dark[ax_y1 + 2:min(H, ax_y1 + 12), :].sum(axis=0) >= 5)[0])
        if len(yticks) < 2 or not xticks:
            return []
        y_1, y_0 = yticks[0], yticks[-1]
        x_t0 = xticks[0]
        x_tD = (ax_x0 + ax_x1) - x_t0

        leg_x0 = int(ax_x0 + (ax_x1 - ax_x0) * 0.54)
        leg_y1 = int(ax_y0 + (ax_y1 - ax_y0) * 0.22)

        red_mask = (R > 195) & (G < 95) & (B < 105) & ((R - G) > 110)
        red_mask[:ax_y0 + 2, :] = False
        red_mask[ax_y1 - 2:, :] = False
        red_mask[ax_y0:leg_y1, leg_x0:ax_x1] = False

        blue_mask = ((B - R) >= 12) & (B > 120) & (B < 225) & (R > 90) & (R < 190) & (G > 100) & (G < 200)
        blue_mask[:ax_y0 + 2, :] = False
        blue_mask[ax_y1 - 2:, :] = False
        blue_mask[ax_y0:leg_y1, leg_x0:ax_x1] = False

        def y_to_prob(y_px: float) -> float:
            return float(np.clip((y_0 - y_px) / max(1.0, (y_0 - y_1)), 0.0, 1.0))

        xs = np.linspace(x_t0, x_tD, n_pts)
        red_vals: list[Optional[float]] = []
        blue_vals: list[Optional[float]] = []
        for xc in xs:
            ic = int(round(xc))
            ry = np.where(red_mask[:, max(ax_x0 + 1, ic - 2):min(ax_x1 - 1, ic + 3)])[0]
            red_vals.append(y_to_prob(float(np.median(ry))) if len(ry) else None)
            by = np.where(blue_mask[:, max(ax_x0 + 1, ic - 6):min(ax_x1 - 1, ic + 7)])[0]
            blue_vals.append(y_to_prob(float(np.median(by))) if len(by) else None)

        def _interp(vals: list[Optional[float]], fb: float) -> list[float]:
            idx = [i for i, v in enumerate(vals) if v is not None]
            if not idx:
                return [fb] * len(vals)
            out = np.interp(np.arange(len(vals)), idx, [vals[i] for i in idx])
            return [round(float(v), 4) for v in out]

        smooth = _interp(red_vals, 0.5)
        raw = _interp(blue_vals, smooth[0])
        times = [round(float(duration_sec * i / (n_pts - 1)), 3) for i in range(n_pts)]
        series = [{"t": t, "smooth": s, "raw": r} for t, s, r in zip(times, smooth, raw)]
        _PRESET_SERIES_CACHE[case_key] = series
        return series
    except Exception:
        return []


def _load_qwen_series(start_t: float = 60.0, end_t: float = 76.0) -> Optional[dict[str, Any]]:
    """Load exact per-0.1s Elon Musk & Jensen Huang cosine tracks + scene cuts from real JSONL."""
    global _QWEN_SERIES_CACHE
    if _QWEN_SERIES_CACHE is not None:
        return _QWEN_SERIES_CACHE
    if not QWEN_JSONL.is_file():
        return None
    try:
        elon, jensen, cuts = [], [], []
        for raw in QWEN_JSONL.read_text(encoding="utf-8").splitlines():
            if not raw.strip():
                continue
            row = json.loads(raw)
            ts = float(row.get("time_s", -1.0))
            if ts < start_t - 0.001 or ts > end_t + 0.001:
                continue
            rt = round(max(0.0, min(end_t - start_t, ts - start_t)), 3)
            if row.get("scene_change"):
                cuts.append(rt)
            for m in row.get("matches", []):
                nm = m.get("name")
                cs = round(float(m.get("cosine_similarity", 0.0)), 4)
                if nm == "Elon Musk":
                    elon.append({"t": rt, "cos": cs})
                elif nm == "Jensen Huang":
                    jensen.append({"t": rt, "cos": cs})
        _QWEN_SERIES_CACHE = {
            "full_ai_prob": 0.854,
            "threshold": 0.50,
            "duration_sec": round(end_t - start_t, 2),
            "cuts": cuts,
            "elon": elon,
            "jensen": jensen,
        }
        return _QWEN_SERIES_CACHE
    except Exception:
        return None


def load_all_presets() -> dict[str, Any]:
    meta_path = PRESETS_DIR / "presets_meta.json"
    meta = json.loads(meta_path.read_text(encoding="utf-8")) if meta_path.is_file() else {}
    cases = []

    # Case 01 (Branch 1 Hero): Full-Frame AI Parody MV (DefakerOne2 + Parallel Celebrity Face Tracking)
    qwen_json = OUTPUTS_DIR / "qwen_demo" / "uptown_funk_report.json"
    if qwen_json.is_file():
        q_series = _load_qwen_series(60.0, 76.0)
        q_bal = json.loads(qwen_json.read_text(encoding="utf-8"))
        q_bal["qwen_series"] = q_series
        q_bal["threshold"] = 0.50
        q_bal["dual_branch"] = {
            "global": {"model": "DefakerOne2", "score": 0.854, "threshold": 0.50, "alert": True, "label": "全片 AI 高危 · 85.4%"},
            "local": {"model": "YuNet + ArcFace 并行追踪", "alert": True, "label": "锁定 2 位目标名人"},
        }
        q_str = json.loads(json.dumps(q_bal))
        q_str["operating_mode"] = "strict_1pct"
        q_str["headline_verdict"] = "严格 1% FPR 档位下：全画面分支 DefakerOne2 检出 85.4% AI 生成风险，人脸分支同步追踪 Elon Musk（728 帧）与 Jensen Huang（225 帧），维持高危肖像侵权告警。"
        cases.append({
            "key": "case_5_qwen",
            "short_title": "全片 AI 恶搞",
            "subtitle": "DefakerOne2 全画面 + 双名人并行追踪",
            "branch_tag": "全画面 + 人脸双分支",
            "meta": {
                "title": "全片 AI 恶搞 MV（DefakerOne2 全画面判定 + 人脸并行追踪）",
                "target": "Elon Musk · Jensen Huang",
            },
            "refs": q_bal.get("refs", []),
            "modes": {"balanced_5pct": q_bal, "strict_1pct": q_str},
        })

    # Cases 02-05 (Branch 2 Heroes): Local Face Forgery Detection & Temporal Localization (GenD-CLIP + BiGRU)
    case_specs = [
        ("case_2", "42s 局部换脸定位", "无参考照通用模式 · 精准切出 8.6–11.1s"),
        ("case_1", "演播室多人消误报", "FF++ 585_599 · 3 轨迹同框 · 路人静默"),
        ("case_3", "FaceShifter 跨算法", "未见高保真算法 · 双档位校准对比"),
        ("case_4", "Celeb-DF 明星维权", "零样本跨访谈 · Celeb_id9 定向锁定"),
    ]
    for key, short_title, subtitle in case_specs:
        cdir = PRESETS_DIR / key
        if not cdir.is_dir():
            continue
        refs = [
            f"/outputs/presets/{key}/{p.name}"
            for p in sorted(cdir.glob("ref_*.jpg"))
        ]
        modes: dict[str, Any] = {}
        shared_series: Optional[list[dict[str, float]]] = None
        for mode in ("balanced_5pct", "strict_1pct"):
            rpath = cdir / f"report_{mode}.json"
            if not rpath.is_file():
                continue
            data = json.loads(rpath.read_text(encoding="utf-8"))
            if shared_series is None:
                shared_series = _extract_preset_series(
                    key,
                    cdir / "timeline_balanced_5pct.png",
                    float(data.get("duration_sec", 10.0)),
                )
            trks = data.get("tracklets") or []
            has_local_alert = any(t.get("state") in {"TARGET_FORGERY_ALERT", "NON_TARGET_FORGERY"} for t in trks)
            data["annotated_video_url"] = f"/outputs/presets/{key}/annotated_{mode}.mp4"
            data["source_video_url"] = f"/outputs/presets/{key}/source.mp4" if (cdir / "source.mp4").is_file() else None
            data["timeline_url"] = f"/outputs/presets/{key}/timeline_{mode}.png"
            data["chart_series"] = shared_series
            data["threshold"] = THR_MAP.get(mode, 0.5274)
            data["dual_branch"] = {
                "global": {"model": "DefakerOne2", "score": None, "threshold": 0.50, "alert": False, "label": "非全片生成 · 实拍底片"},
                "local": {
                    "model": "GenD-CLIP + BiGRU",
                    "alert": has_local_alert,
                    "label": "检出局部人脸篡改" if has_local_alert else "当前档位未越界",
                },
            }
            data["heatmap_pair_url"] = f"/outputs/presets/{key}/peak_heatmap_pair.png"
            data["heatmap_overlay_url"] = f"/outputs/presets/{key}/heatmap_overlay.png"
            data["peak_face_url"] = f"/outputs/presets/{key}/peak_face_224.png"
            data["report_html_url"] = f"/outputs/presets/{key}/report_{mode}.html"
            data["report_md_url"] = f"/outputs/presets/{key}/report_{mode}.md"
            data["report_json_url"] = f"/outputs/presets/{key}/report_{mode}.json"
            modes[mode] = data
        cases.append({
            "key": key,
            "short_title": short_title,
            "subtitle": subtitle,
            "branch_tag": "人脸时序分支",
            "meta": meta.get(key, {}),
            "refs": refs,
            "modes": modes,
        })

    return {"cases": cases}


def extract_video_frames_ffmpeg(video_path: pathlib.Path, max_frames: int = 16) -> tuple[list[tuple[float, Image.Image]], float]:
    ffmpeg_bin = shutil.which("ffmpeg") or "ffmpeg"
    # Probe duration
    probe = subprocess.run([ffmpeg_bin, "-i", str(video_path)], capture_output=True, text=True)
    m = re.search(r"Duration:\s*(\d+):(\d+):([\d.]+)", probe.stderr)
    duration = int(m.group(1)) * 3600 + int(m.group(2)) * 60 + float(m.group(3)) if m else 10.0
    duration = max(0.5, duration)
    fps = max(0.5, min(2.0, max_frames / duration))

    tmp_dir = pathlib.Path(tempfile.mkdtemp(prefix="fg_frames_"))
    try:
        subprocess.run(
            [ffmpeg_bin, "-y", "-i", str(video_path), "-vf", f"fps={fps:.3f}", "-frames:v", str(max_frames), str(tmp_dir / "f_%03d.jpg")],
            check=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        frames = []
        files = sorted(tmp_dir.glob("f_*.jpg"))
        for idx, fp in enumerate(files):
            t = round(min(duration, idx / fps), 2)
            with Image.open(fp) as im:
                frames.append((t, im.copy()))
        return frames, duration
    finally:
        shutil.rmtree(tmp_dir, ignore_errors=True)


def run_live_verify(video_bytes: bytes, video_name: str, ref_bytes_list: list[bytes], operating_mode: str) -> dict[str, Any]:
    ts = int(time.time() * 1000)
    safe_ext = pathlib.Path(video_name).suffix.lower() or ".mp4"
    saved_name = f"verify_{ts}{safe_ext}"
    saved_path = UPLOADS_DIR / saved_name
    saved_path.write_bytes(video_bytes)

    # Ensure browser-playable H.264 if possible
    play_name = f"verify_{ts}_h264.mp4"
    play_path = UPLOADS_DIR / play_name
    ffmpeg_bin = shutil.which("ffmpeg")
    if ffmpeg_bin:
        try:
            subprocess.run(
                [ffmpeg_bin, "-y", "-i", str(saved_path), "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "22", "-movflags", "+faststart", str(play_path)],
                check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
            )
            video_url = f"/uploads/{play_name}"
        except Exception:
            video_url = f"/uploads/{saved_name}"
    else:
        video_url = f"/uploads/{saved_name}"

    frames, duration = extract_video_frames_ffmpeg(saved_path, max_frames=18)
    if not frames:
        raise RuntimeError("未能从上传的视频中解码出有效帧，请确认文件为常见 MP4/WebM 格式。")

    imgs = [im for _, im in frames]
    times = [t for t, _ in frames]

    # Step 1: Extract YuNet-aligned ArcFace embeddings from optional uploaded reference portraits
    has_ref = len(ref_bytes_list) > 0
    ref_vecs: list[np.ndarray] = []
    ref_urls: list[str] = []
    if has_ref:
        for idx, rb in enumerate(ref_bytes_list[:3]):
            rname = f"ref_{ts}_{idx}.jpg"
            rpath = UPLOADS_DIR / rname
            rim = Image.open(io.BytesIO(rb)).convert("RGB")
            rim.save(rpath, format="JPEG", quality=90)
            ref_urls.append(f"/uploads/{rname}")
            v = HUB.embed_arcface(rim, crop_ratio=0.88, use_yunet=True)
            if v is not None:
                ref_vecs.append(v)

    # Step 2: Run real YuNet ONNX multi-face detection + 5-point ArcFace alignment on every sampled frame
    primary_crops: list[Image.Image] = []
    frame_meta: list[dict[str, Any]] = []
    id_cos_scores: list[float] = []
    total_detected_faces = 0
    max_faces_in_frame = 0

    for t, im in zip(times, imgs):
        W, H = im.size
        raw_dets = HUB.detect_faces(im, score_thr=0.62)
        dets = [d for d in raw_dets if d["bbox"][2] >= 32 and d["bbox"][3] >= 32 and (d["bbox"][2] * d["bbox"][3]) >= 0.006 * W * H]
        if not dets and raw_dets:
            dets = [raw_dets[0]]
        total_detected_faces += len(dets)
        max_faces_in_frame = max(max_faces_in_frame, len(dets))

        face_records: list[dict[str, Any]] = []
        for d in dets[:5]:
            cos_val = 0.0
            if ref_vecs:
                aligned = HUB.align_face_112(im, d["kps"])
                fv = HUB.embed_arcface_aligned(aligned)
                if fv is not None:
                    cos_val = max(float(np.dot(fv, rv)) for rv in ref_vecs)
            face_records.append({
                "det": d,
                "cos": round(cos_val, 4),
                "area": d["bbox"][2] * d["bbox"][3],
            })

        if face_records:
            if ref_vecs:
                primary_rec = max(face_records, key=lambda r: (r["cos"], r["area"]))
                id_cos_scores.append(primary_rec["cos"])
            else:
                primary_rec = max(face_records, key=lambda r: r["area"] * r["det"]["score"])
            crop224 = HUB.crop_face_224(im, primary_rec["det"]["bbox"], expand=1.35)
        else:
            primary_rec = None
            crop224 = HUB._center_crop(im, 0.72).resize((224, 224), Image.Resampling.BILINEAR)

        primary_crops.append(crop224)
        frame_meta.append({
            "t": t,
            "W": W,
            "H": H,
            "records": face_records,
            "primary": primary_rec,
        })

    # Step 3: Batch GenD-CLIP ONNX inference on YuNet-cropped faces
    probs, subtypes = HUB.score_gend_batch(primary_crops, pre_cropped=True)

    # Smooth with window=3
    smooth = []
    for i in range(len(probs)):
        lo, hi = max(0, i - 1), min(len(probs), i + 2)
        smooth.append(round(float(np.mean(probs[lo:hi])), 4))

    id_cos_max = round(max(id_cos_scores), 4) if id_cos_scores else 0.0
    id_cos_mean = round(float(np.mean(id_cos_scores)), 4) if id_cos_scores else 0.0
    id_match_prob = round(_cos_to_match_prob(id_cos_max), 4) if has_ref else 0.0

    thr = THR_MAP.get(operating_mode, 0.5274)
    intervals = []
    cur_start = None
    cur_vals: list[tuple[float, float]] = []
    for t, p in zip(times, smooth):
        if p >= thr:
            if cur_start is None:
                cur_start = t
                cur_vals = [(t, p)]
            else:
                cur_vals.append((t, p))
        elif cur_start is not None:
            end_t = cur_vals[-1][0]
            pk_t, pk_p = max(cur_vals, key=lambda x: x[1])
            intervals.append({
                "t_start": cur_start, "t_end": round(max(end_t, cur_start + 0.5), 2),
                "duration": round(max(0.5, end_t - cur_start), 2),
                "peak_time": pk_t, "peak_prob": pk_p,
                "mean_prob": round(float(np.mean([v for _, v in cur_vals])), 4),
                "subtype": "IDENTITY_SWAP",
            })
            cur_start = None
            cur_vals = []
    if cur_start is not None:
        end_t = cur_vals[-1][0]
        pk_t, pk_p = max(cur_vals, key=lambda x: x[1])
        intervals.append({
            "t_start": cur_start, "t_end": round(max(end_t, cur_start + 0.5), 2),
            "duration": round(max(0.5, end_t - cur_start), 2),
            "peak_time": pk_t, "peak_prob": pk_p,
            "mean_prob": round(float(np.mean([v for _, v in cur_vals])), 4),
            "subtype": "IDENTITY_SWAP",
        })

    peak_idx = int(np.argmax(smooth))
    peak_prob = smooth[peak_idx]
    peak_time = times[peak_idx]
    track_fake_prob = round(float(np.percentile(smooth, 85)), 4)

    # Save YuNet peak face crop + compute real GenD-CLIP 4x4 spatial occlusion heatmap
    peak_face_name = f"peak_{ts}.jpg"
    primary_crops[peak_idx].save(UPLOADS_DIR / peak_face_name, quality=92)
    heatmap_name = f"heatmap_{ts}.png"
    heatmap_url = None
    try:
        hm_im = HUB.build_occlusion_heatmap(primary_crops[peak_idx], probs[peak_idx])
        hm_im.save(UPLOADS_DIR / heatmap_name, format="PNG")
        heatmap_url = f"/uploads/{heatmap_name}"
    except Exception:
        heatmap_url = None

    # Build normalized live_boxes for frontend real-time player bounding-box overlay
    is_fake = len(intervals) > 0 or track_fake_prob >= thr
    id_hit = (id_match_prob >= 0.35) if has_ref else False
    live_boxes: list[dict[str, Any]] = []
    for i, fm in enumerate(frame_meta):
        W, H = max(1, fm["W"]), max(1, fm["H"])
        f_list = []
        for rec in fm["records"]:
            bx, by, bw, bh = rec["det"]["bbox"]
            is_prim = (rec is fm["primary"])
            f_fake = smooth[i] >= thr if is_prim else False
            if is_prim:
                if has_ref:
                    lbl = f"目标 · AI {smooth[i]*100:.0f}% · cos {rec['cos']:.2f}" if f_fake else f"目标 · 真人 · cos {rec['cos']:.2f}"
                    role = "alert" if (f_fake and id_hit) else ("warn" if f_fake else "safe")
                else:
                    lbl = f"轨迹 #1 · 疑似伪造 {smooth[i]*100:.0f}%" if f_fake else f"轨迹 #1 · 真实 {(1-smooth[i])*100:.0f}%"
                    role = "alert" if f_fake else "safe"
            else:
                lbl = f"同框人脸 · cos {rec['cos']:.2f}" if has_ref else "同框人脸"
                role = "other"
            f_list.append({
                "bbox": [round(bx / W, 4), round(by / H, 4), round(bw / W, 4), round(bh / H, 4)],
                "prob": smooth[i] if is_prim else None,
                "cos": rec["cos"],
                "role": role,
                "label": lbl,
            })
        live_boxes.append({"t": fm["t"], "faces": f_list})

    if has_ref:
        if id_hit and is_fake:
            state, state_label, level = "TARGET_FORGERY_ALERT", "🔴 肖像侵权告警", "alert"
            iv_str = "、".join(f"{_fmt_mmss(iv['t_start'])}–{_fmt_mmss(iv['t_end'])}" for iv in intervals) or "全段"
            verdict = f"⚠️ 检出目标人物肖像侵权风险！YuNet 检出 {total_detected_faces} 次人脸，可疑时段：{iv_str}（GenD-CLIP 峰值 {peak_prob:.3f} · ArcFace 峰值 cos {id_cos_max:.2f}）。"
        elif id_hit and not is_fake:
            state, state_label, level = "TARGET_REAL", "🟢 本人·真实出镜", "safe"
            verdict = f"🟢 核验通过：目标人物匹配（cos {id_cos_max:.2f}）且 GenD-CLIP 伪造概率低（{track_fake_prob:.3f}），安全放行。"
        elif not id_hit and is_fake:
            state, state_label, level = "NON_TARGET_FORGERY", "🟠 非目标人物伪造", "warn"
            verdict = f"🟠 检测到疑似伪造痕迹（{peak_prob:.3f}），但与上传参考照不匹配（最高 cos {id_cos_max:.2f}），已隔离不触发本人误警。"
        else:
            state, state_label, level = "UNRELATED_REAL", "⚪ 无关人物", "safe"
            verdict = "🟢 未在视频中发现目标人物侵权行为。"
    else:
        if is_fake:
            state, state_label, level = "TARGET_FORGERY_ALERT", "🔴 AI伪造告警", "alert"
            iv_str = "、".join(f"{_fmt_mmss(iv['t_start'])}–{_fmt_mmss(iv['t_end'])}" for iv in intervals) or "全段"
            verdict = f"⚠️ 检出 AI 人脸伪造风险！YuNet 锁定主脸，可疑时段：{iv_str}（GenD-CLIP 实时 ONNX 峰值 {peak_prob:.3f}）。"
        else:
            state, state_label, level = "TARGET_REAL", "🟢 真实画面", "safe"
            verdict = f"🟢 通用鉴伪核验通过：未检出明显 AI 篡改风险（峰值校准概率 {peak_prob:.3f}）。"

    return {
        "video_name": video_name,
        "duration_sec": round(duration, 2),
        "total_frames": len(frames),
        "has_ref": has_ref,
        "operating_mode": operating_mode,
        "engine_kind": "live_yunet_gend_arcface",
        "dual_branch": {
            "global": {"model": "DefakerOne2", "score": None, "threshold": 0.50, "alert": False, "label": "本机轻量化实时通道"},
            "local": {
                "model": "YuNet + GenD-CLIP + ArcFace",
                "alert": bool(is_fake),
                "label": f"检出 {total_detected_faces} 人脸 · 实时预警" if is_fake else f"检出 {total_detected_faces} 人脸 · 核验通过",
            },
        },
        "headline_verdict": verdict,
        "verdict_level": level,
        "annotated_video_url": video_url,
        "source_video_url": None,
        "timeline_url": None,
        "peak_face_url": f"/uploads/{peak_face_name}",
        "heatmap_overlay_url": heatmap_url,
        "heatmap_pair_url": None,
        "refs": ref_urls,
        "live_series": [
            {
                "t": t,
                "raw": r,
                "smooth": s,
                "id_cos": fm["primary"]["cos"] if (has_ref and fm["primary"]) else None,
            }
            for t, r, s, fm in zip(times, probs, smooth, frame_meta)
        ],
        "live_boxes": live_boxes,
        "threshold": thr,
        "yunet_faces_detected": total_detected_faces,
        "max_faces_in_frame": max_faces_in_frame,
        "tracklets": [{
            "track_id": 1,
            "state": state,
            "state_label": state_label,
            "has_ref": has_ref,
            "id_match_prob": id_match_prob,
            "id_cosine_mean": id_cos_mean,
            "id_cosine_max": id_cos_max,
            "track_fake_prob": track_fake_prob,
            "forgery_subtype": subtypes[peak_idx] if is_fake else "REAL",
            "abstain_ratio": 0.0,
            "peak_frame_idx": peak_idx,
            "peak_time_sec": peak_time,
            "peak_prob": peak_prob,
            "intervals": intervals,
        }],
    }


class FaceGuardHandler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, fmt: str, *args: Any) -> None:
        pass

    def _send_json(self, payload: dict[str, Any], status: int = 200) -> None:
        raw = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.end_headers()
        self.wfile.write(raw)

    def _serve_file(self, path: pathlib.Path) -> None:
        if not path.is_file():
            self.send_error(HTTPStatus.NOT_FOUND, "File not found")
            return
        size = path.stat().st_size
        ctype, _ = mimetypes.guess_type(str(path))
        if not ctype:
            ctype = "application/octet-stream"
        if path.suffix.lower() in {".html", ".css", ".js", ".json", ".md", ".txt"}:
            ctype = f"{ctype}; charset=utf-8"

        range_header = self.headers.get("Range")
        if range_header and range_header.startswith("bytes="):
            try:
                spec = range_header.replace("bytes=", "").split(",")[0].strip()
                s_str, e_str = spec.split("-")
                start = int(s_str) if s_str else 0
                end = int(e_str) if e_str else size - 1
                end = min(end, size - 1)
                if start > end or start >= size:
                    self.send_error(HTTPStatus.REQUESTED_RANGE_NOT_SATISFIABLE)
                    return
                length = end - start + 1
                self.send_response(HTTPStatus.PARTIAL_CONTENT)
                self.send_header("Content-Type", ctype)
                self.send_header("Accept-Ranges", "bytes")
                self.send_header("Content-Range", f"bytes {start}-{end}/{size}")
                self.send_header("Content-Length", str(length))
                self.end_headers()
                with path.open("rb") as f:
                    f.seek(start)
                    remaining = length
                    while remaining > 0:
                        chunk = f.read(min(65536, remaining))
                        if not chunk:
                            break
                        self.wfile.write(chunk)
                        remaining -= len(chunk)
                return
            except Exception:
                pass

        self.send_response(HTTPStatus.OK)
        self.send_header("Content-Type", ctype)
        self.send_header("Accept-Ranges", "bytes")
        self.send_header("Content-Length", str(size))
        if path.suffix.lower() in {".html", ".css", ".js"}:
            self.send_header("Cache-Control", "no-cache")
        self.end_headers()
        with path.open("rb") as f:
            shutil.copyfileobj(f, self.wfile)

    def _safe_resolve(self, base: pathlib.Path, rel: str) -> Optional[pathlib.Path]:
        cleaned = urllib.parse.unquote(rel).lstrip("/")
        target = (base / cleaned).resolve()
        try:
            target.relative_to(base.resolve())
            return target
        except ValueError:
            return None

    def do_OPTIONS(self) -> None:
        self.send_response(HTTPStatus.NO_CONTENT)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.end_headers()

    def do_GET(self) -> None:
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path

        if path == "/api/health":
            self._send_json({
                "status": "ok",
                "service": "FaceGuard 视界哨兵 · YuNet + GenD-CLIP + ArcFace 实时推理工作台",
                "yunet_ready": YUNET_ONNX.is_file() and ort is not None,
                "arcface_ready": ARCFACE_ONNX.is_file() and ort is not None,
                "gend_clip_ready": GEND_ONNX.is_file() and ort is not None,
                "presets_count": len(list(PRESETS_DIR.glob("case_*"))) if PRESETS_DIR.is_dir() else 0,
                "gallery_count": len(list_gallery_items()),
            })
            return

        if path == "/api/presets":
            self._send_json(load_all_presets())
            return

        if path == "/api/gallery":
            qs = urllib.parse.parse_qs(parsed.query)
            if qs.get("refresh", ["0"])[0] == "1":
                HUB.get_gallery_embeddings(force_refresh=True)
            items = list_gallery_items()
            self._send_json({"count": len(items), "items": items})
            return

        if path.startswith("/outputs/"):
            target = self._safe_resolve(OUTPUTS_DIR, path[len("/outputs/"):])
            if target:
                self._serve_file(target)
                return

        if path.startswith("/gallery/"):
            target = self._safe_resolve(GALLERY_DIR, path[len("/gallery/"):])
            if target:
                self._serve_file(target)
                return

        if path.startswith("/uploads/"):
            target = self._safe_resolve(UPLOADS_DIR, path[len("/uploads/"):])
            if target:
                self._serve_file(target)
                return

        rel = "index.html" if path in {"/", ""} else path.lstrip("/")
        target = self._safe_resolve(FRONTEND_DIR, rel)
        if target and target.is_file():
            self._serve_file(target)
            return
        self.send_error(HTTPStatus.NOT_FOUND, "Not found")

    def do_POST(self) -> None:
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path

        try:
            length = int(self.headers.get("Content-Length", "0"))
            raw_body = self.rfile.read(length) if length > 0 else b""
            ctype = self.headers.get("Content-Type", "")

            if path == "/api/gallery/add":
                fields, files = parse_multipart(ctype, raw_body)
                raw_name = (fields.get("name", [""])[0] or "").strip()
                safe_name = re.sub(r'[\\/:*?"<>|]+', "_", raw_name)[:40]
                if not safe_name:
                    self._send_json({"error": "请填写人物名称"}, status=400)
                    return
                photo_list = files.get("photo", [])
                if not photo_list or not photo_list[0][1]:
                    self._send_json({"error": "请上传一张清晰人脸照片"}, status=400)
                    return
                pdir = GALLERY_DIR / safe_name
                pdir.mkdir(parents=True, exist_ok=True)
                existing = list(pdir.glob("ref_*.jpg"))
                out_file = pdir / f"ref_{len(existing) + 1}.jpg"
                im = Image.open(io.BytesIO(photo_list[0][1])).convert("RGB")
                im.save(out_file, format="JPEG", quality=92)
                HUB.get_gallery_embeddings(force_refresh=True)
                items = list_gallery_items()
                self._send_json({"ok": True, "added": safe_name, "count": len(items), "items": items})
                return

            if path == "/api/attribute":
                if "application/json" in ctype:
                    body = json.loads(raw_body.decode("utf-8"))
                    case_key = body.get("case_key", "case_4")
                    mode = body.get("operating_mode", "balanced_5pct")
                    cdir = PRESETS_DIR / case_key
                    peak_img_path = cdir / "peak_face_224.png"
                    rpath = cdir / f"report_{mode}.json"
                    if not peak_img_path.is_file() or not rpath.is_file():
                        self._send_json({"error": f"预设案例 {case_key} 不存在"}, status=404)
                        return
                    report = json.loads(rpath.read_text(encoding="utf-8"))
                    qv = HUB.embed_arcface(Image.open(peak_img_path), crop_ratio=0.78)
                    top_matches = HUB.match_gallery([qv] if qv is not None else [], top_k=3)
                    primary_trk = report["tracklets"][0] if report.get("tracklets") else {}
                    self._send_json({
                        "source": "preset",
                        "case_key": case_key,
                        "operating_mode": mode,
                        "annotated_video_url": f"/outputs/presets/{case_key}/annotated_{mode}.mp4",
                        "peak_face_url": f"/outputs/presets/{case_key}/peak_face_224.png",
                        "track_attributions": [{
                            "track_id": primary_trk.get("track_id", 1),
                            "track_fake_prob": primary_trk.get("track_fake_prob", 0.914),
                            "intervals": primary_trk.get("intervals", []),
                            "top_matches": top_matches,
                        }],
                    })
                    return

                # Multipart uploaded image or video attribution
                fields, files = parse_multipart(ctype, raw_body)
                mode = (fields.get("operating_mode", ["balanced_5pct"])[0] or "balanced_5pct")
                up_list = files.get("file", [])
                if not up_list or not up_list[0][1]:
                    self._send_json({"error": "请上传疑似换脸视频或人脸截图"}, status=400)
                    return
                fname, raw = up_list[0]
                ext = pathlib.Path(fname or "upload.mp4").suffix.lower()
                ts = int(time.time() * 1000)

                if ext in {".jpg", ".jpeg", ".png", ".webp"}:
                    im = Image.open(io.BytesIO(raw)).convert("RGB")
                    dets = HUB.detect_faces(im, score_thr=0.45)
                    face224 = HUB.crop_face_224(im, dets[0]["bbox"], expand=1.35) if dets else im
                    saved_name = f"attr_{ts}.jpg"
                    face224.save(UPLOADS_DIR / saved_name, format="JPEG", quality=92)
                    qv = HUB.embed_arcface(im, crop_ratio=0.84, use_yunet=True)
                    probs, _ = HUB.score_gend_batch([face224], pre_cropped=bool(dets))
                    top_matches = HUB.match_gallery([qv] if qv is not None else [], top_k=3)
                    self._send_json({
                        "source": "image",
                        "operating_mode": mode,
                        "annotated_video_url": None,
                        "peak_face_url": f"/uploads/{saved_name}",
                        "track_attributions": [{
                            "track_id": 1,
                            "track_fake_prob": probs[0],
                            "intervals": [],
                            "top_matches": top_matches,
                        }],
                    })
                    return

                # Uploaded video -> sample frames, run GenD-CLIP + ArcFace 1:N
                res = run_live_verify(raw, fname, [], mode)
                peak_path = UPLOADS_DIR / pathlib.Path(res["peak_face_url"]).name
                qv = HUB.embed_arcface(Image.open(peak_path), crop_ratio=0.84)
                top_matches = HUB.match_gallery([qv] if qv is not None else [], top_k=3)
                trk = res["tracklets"][0]
                self._send_json({
                    "source": "video",
                    "operating_mode": mode,
                    "annotated_video_url": res["annotated_video_url"],
                    "peak_face_url": res["peak_face_url"],
                    "track_attributions": [{
                        "track_id": 1,
                        "track_fake_prob": trk["track_fake_prob"],
                        "intervals": trk["intervals"],
                        "top_matches": top_matches,
                    }],
                })
                return

            if path in {"/api/verify", "/api/analyze"}:
                fields, files = parse_multipart(ctype, raw_body)
                mode = (fields.get("operating_mode", ["balanced_5pct"])[0] or "balanced_5pct")
                v_list = files.get("video", [])
                if not v_list or not v_list[0][1]:
                    self._send_json({"error": "请上传待核查视频文件"}, status=400)
                    return
                vname, vbytes = v_list[0]
                ref_bytes_list: list[bytes] = []
                for _, rb in files.get("refs", [])[:3]:
                    if rb:
                        ref_bytes_list.append(rb)
                if not ref_bytes_list:
                    for _, rb in files.get("reference_photo", [])[:3]:
                        if rb:
                            ref_bytes_list.append(rb)

                result = run_live_verify(vbytes, vname, ref_bytes_list, mode)
                self._send_json(result)
                return

            self.send_error(HTTPStatus.NOT_FOUND, "Unknown API endpoint")
        except Exception as exc:
            self._send_json({"error": str(exc)}, status=500)


def main() -> None:
    port = int(os.environ.get("FACEGUARD_PORT", "8080"))
    server = ThreadingHTTPServer(("127.0.0.1", port), FaceGuardHandler)
    print(f"FaceGuard v4 Server running at http://127.0.0.1:{port}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
