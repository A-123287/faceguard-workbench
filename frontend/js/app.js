/* 视界哨兵 FaceGuard v4 · 真实模型与 1:N 溯源前端控制器 */
(function () {
  "use strict";

  const SUBTYPE_ZH = {
    IDENTITY_SWAP: "AI 身份替换冒用",
    EXPRESSION_MANIP: "面部表情 / 口型篡改",
    FULL_AI_GENERATION: "全片端到端 AI 生成 (Qwen-2B)",
    REAL: "未见篡改",
    UNKNOWN: "疑似生成篡改",
  };

  const STATE_STYLE = {
    TARGET_FORGERY_ALERT: { cls: "alert", card: "st-alert", color: "var(--bad)" },
    TARGET_REAL: { cls: "safe", card: "st-safe", color: "var(--ok)" },
    NON_TARGET_FORGERY: { cls: "warn", card: "st-warn", color: "var(--warn)" },
    UNRELATED_REAL: { cls: "muted", card: "", color: "var(--ink-4)" },
    LOW_QUALITY_SKIP: { cls: "muted", card: "", color: "var(--ink-4)" },
    LOW_QUALITY_REVIEW: { cls: "warn", card: "st-warn", color: "var(--warn)" },
  };

  function fmtSec(sec) {
    const s = Math.max(0, Number(sec) || 0);
    const m = Math.floor(s / 60);
    const rem = (s - m * 60).toFixed(1).padStart(4, "0");
    return `${String(m).padStart(2, "0")}:${rem}`;
  }

  const state = {
    activeTab: "verify",
    operatingMode: "balanced_5pct",
    presets: [],
    activeCaseKey: "case_1",
    activeVideoVariant: "annotated",
    activeReport: null,
    activeRefs: [],
    isLiveReport: false,
    galleryItems: [],
    liveVideoFile: null,
    liveRefFiles: [],
    newPersonPhotoFile: null,
    attrLoaded: false,
  };

  const $ = (id) => document.getElementById(id);
  const el = {
    brandLink: $("brandLink"),
    mainTabs: $("mainTabs"),
    modeSwitch: $("modeSwitch"),
    btnOpenVerifyModal: $("btnOpenVerifyModal"),
    exportMenuWrap: $("exportMenuWrap"),
    btnExportMenu: $("btnExportMenu"),
    exportMenuPop: $("exportMenuPop"),
    panelVerify: $("panelVerify"),
    panelAttribute: $("panelAttribute"),
    casePills: $("casePills"),
    modeStatusPill: $("modeStatusPill"),
    engineStatusText: $("engineStatusText"),
    metricVerdict: $("metricVerdict"),
    valVerdict: $("valVerdict"),
    valIntervals: $("valIntervals"),
    valFakeProb: $("valFakeProb"),
    valIdMatch: $("valIdMatch"),
    verifyVideo: $("verifyVideo"),
    overlayCanvas: $("overlayCanvas"),
    videoSourceToggle: $("videoSourceToggle"),
    verifyBusyOverlay: $("verifyBusyOverlay"),
    verifyBusyText: $("verifyBusyText"),
    headlineBanner: $("headlineBanner"),
    evidenceSubTabs: $("evidenceSubTabs"),
    subTabHint: $("subTabHint"),
    subtabTimeline: $("subtabTimeline"),
    subtabHeatmap: $("subtabHeatmap"),
    subtabArch: $("subtabArch"),
    timelineImgBox: $("timelineImgBox"),
    timelineImg: $("timelineImg"),
    liveChartBox: $("liveChartBox"),
    liveTimelineCanvas: $("liveTimelineCanvas"),
    hmOriginalImg: $("hmOriginalImg"),
    hmBlendBase: $("hmBlendBase"),
    hmOverlayImg: $("hmOverlayImg"),
    hmPeakCaption: $("hmPeakCaption"),
    hmAlphaSlider: $("hmAlphaSlider"),
    hmAlphaVal: $("hmAlphaVal"),
    refTargetLabel: $("refTargetLabel"),
    refGallery: $("refGallery"),
    intervalCount: $("intervalCount"),
    intervalList: $("intervalList"),
    trackCount: $("trackCount"),
    trackList: $("trackList"),
    btnRunPresetAttr: $("btnRunPresetAttr"),
    attrUploadInput: $("attrUploadInput"),
    btnUploadAttr: $("btnUploadAttr"),
    attrVideo: $("attrVideo"),
    attrPlaceholder: $("attrPlaceholder"),
    attrQueryCard: $("attrQueryCard"),
    attrPeakImg: $("attrPeakImg"),
    attrFakeProb: $("attrFakeProb"),
    attrMetaNote: $("attrMetaNote"),
    attrMatchList: $("attrMatchList"),
    galleryCountText: $("galleryCountText"),
    btnRefreshGallery: $("btnRefreshGallery"),
    btnOpenAddPerson: $("btnOpenAddPerson"),
    gallerySearchInput: $("gallerySearchInput"),
    galleryGrid: $("galleryGrid"),
    modalVerify: $("modalVerify"),
    liveVideoDrop: $("liveVideoDrop"),
    liveVideoInput: $("liveVideoInput"),
    liveVideoLabel: $("liveVideoLabel"),
    liveRefDrop: $("liveRefDrop"),
    liveRefInput: $("liveRefInput"),
    liveRefLabel: $("liveRefLabel"),
    btnStartLiveVerify: $("btnStartLiveVerify"),
    modalAddPerson: $("modalAddPerson"),
    newPersonName: $("newPersonName"),
    newPersonPhotoDrop: $("newPersonPhotoDrop"),
    newPersonPhotoInput: $("newPersonPhotoInput"),
    newPersonPhotoLabel: $("newPersonPhotoLabel"),
    btnConfirmAddPerson: $("btnConfirmAddPerson"),
    lightbox: $("lightbox"),
    lightboxImg: $("lightboxImg"),
    btnCloseLightbox: $("btnCloseLightbox"),
    toastStack: $("toastStack"),
    toastMsg: $("toastMsg"),
  };

  let toastTimer = null;
  function showToast(msg) {
    el.toastMsg.textContent = msg;
    el.toastStack.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.toastStack.hidden = true; }, 2600);
  }

  function openLightbox(src) {
    if (!src) return;
    el.lightboxImg.src = src;
    el.lightbox.hidden = false;
  }

  // ---------------------------------------------------------------------------
  // Tab 1 Rendering (Real Preset or Live ONNX Verification Result)
  // ---------------------------------------------------------------------------
  function renderCasePills() {
    el.casePills.innerHTML = state.presets.map((c, idx) => `
      <button type="button" class="case-pill${!state.isLiveReport && c.key === state.activeCaseKey ? " is-active" : ""}" data-case="${c.key}">
        <span class="pill-idx">0${idx + 1}</span>
        <span>${c.short_title}</span>
      </button>
    `).join("");

    el.casePills.querySelectorAll(".case-pill").forEach((btn) => {
      btn.addEventListener("click", () => selectPresetCase(btn.dataset.case));
    });
  }

  function selectPresetCase(caseKey) {
    const found = state.presets.find((c) => c.key === caseKey);
    if (!found) return;
    state.isLiveReport = false;
    state.activeCaseKey = caseKey;
    state.activeVideoVariant = "annotated";
    const report = found.modes[state.operatingMode] || found.modes.balanced_5pct;
    state.activeReport = report;
    state.activeRefs = report.has_ref ? found.refs : [];
    renderCasePills();
    renderVerificationView(report, found);
  }

  function renderVerificationView(report, presetObj) {
    if (!report) return;
    const tracks = report.tracklets || [];
    const primary = tracks.find((t) => t.state === "TARGET_FORGERY_ALERT")
      || tracks.find((t) => t.state === "TARGET_REAL")
      || tracks[0]
      || null;

    // Mode status pill
    const isQwen = report.engine_kind === "qwen2b_full_ai";
    el.modeStatusPill.textContent = isQwen
      ? "路径 B · Qwen-2B 全片 AI + 名人追踪"
      : report.has_ref
      ? "路径 A · 定向肖像维权模式"
      : "路径 A · 全员通用模式 (无参考照)";
    el.modeStatusPill.classList.toggle("is-general", !report.has_ref);
    el.engineStatusText.textContent = isQwen
      ? "Qwen-2B 全片 AI (85.4%) · 逐 0.1s 名人框追踪"
      : state.operatingMode === "strict_1pct"
      ? "严格 1% FPR (τ=0.917) · GenD-CLIP"
      : "均衡 5% FPR (τ=0.527) · GenD-CLIP";

    // Top 4-Metric Strip
    el.metricVerdict.classList.remove("is-alert", "is-warn", "is-safe");
    const lvl = report.verdict_level || "safe";
    el.metricVerdict.classList.add(`is-${lvl}`);
    if (lvl === "alert") {
      el.valVerdict.textContent = report.has_ref ? "肖像侵权告警" : "检出 AI 伪造";
    } else if (lvl === "warn") {
      el.valVerdict.textContent = "非目标伪造 / 存疑";
    } else {
      el.valVerdict.textContent = report.has_ref ? "本人真实出镜" : "画面核验安全";
    }

    const allIntervals = tracks.flatMap((t) => (t.intervals || []).map((iv) => ({ ...iv, track_id: t.track_id })));
    if (allIntervals.length === 1) {
      const iv = allIntervals[0];
      el.valIntervals.textContent = `${fmtSec(iv.t_start)}–${fmtSec(iv.t_end)} (${iv.duration.toFixed(1)}s)`;
    } else if (allIntervals.length > 1) {
      const sumD = allIntervals.reduce((a, b) => a + (b.duration || 0), 0);
      el.valIntervals.textContent = `${allIntervals.length} 段 · 共 ${sumD.toFixed(1)}s`;
    } else {
      el.valIntervals.textContent = "无越界时段";
    }

    if (primary) {
      el.valFakeProb.textContent = `${(primary.track_fake_prob * 100).toFixed(1)}%`;
      el.valIdMatch.textContent = report.has_ref
        ? `${(primary.id_match_prob * 100).toFixed(1)}% (cos ${primary.id_cosine_mean.toFixed(2)})`
        : "无参考照 (通用)";
    } else {
      el.valFakeProb.textContent = "—";
      el.valIdMatch.textContent = "—";
    }

    // Video player & optional source toggle
    const hasSrcToggle = Boolean(report.source_video_url && report.annotated_video_url);
    el.videoSourceToggle.hidden = !hasSrcToggle;
    el.videoSourceToggle.querySelectorAll("button").forEach((b) => {
      b.classList.toggle("is-active", b.dataset.vsrc === state.activeVideoVariant);
    });
    const vidUrl = state.activeVideoVariant === "source" && report.source_video_url
      ? report.source_video_url
      : report.annotated_video_url;
    if (vidUrl && el.verifyVideo.dataset.loadedSrc !== vidUrl) {
      el.verifyVideo.src = vidUrl;
      el.verifyVideo.dataset.loadedSrc = vidUrl;
      el.verifyVideo.load();
    }

    // Headline verdict banner (strip raw emoji so Moyin typography stays crisp)
    el.headlineBanner.textContent = (report.headline_verdict || "").replace(/^[\u{26A0}\u{1F7E2}\u{1F7E0}\u{1F534}\u{26AA}\uFE0F\s]+/u, "");
    el.headlineBanner.className = `verdict-banner is-${lvl}`;

    // Subtab 1: Timeline chart (real PNG for presets, Qwen JSONL chart, or live canvas)
    if (report.timeline_url) {
      el.timelineImgBox.hidden = false;
      el.liveChartBox.hidden = true;
      el.timelineImg.src = report.timeline_url;
    } else if (Array.isArray(report.overlay_frames)) {
      el.timelineImgBox.hidden = true;
      el.liveChartBox.hidden = false;
      drawQwenTimelineChart(report.overlay_frames, report.qwen_full_ai_prob || 0.854, report.duration_sec || 20, el.verifyVideo.currentTime || 0);
    } else if (Array.isArray(report.live_series)) {
      el.timelineImgBox.hidden = true;
      el.liveChartBox.hidden = false;
      drawLiveSeriesChart(report.live_series, report.threshold || 0.5274, report.duration_sec || 10);
    }

    // Show or hide live JSONL bounding-box canvas overlay
    el.overlayCanvas.hidden = !Array.isArray(report.overlay_frames);
    if (Array.isArray(report.overlay_frames)) {
      renderVideoOverlay(report);
    }

    // Subtab 2: Spatial Heatmap (real GenD-CLIP peak face + overlay)
    if (report.peak_face_url) {
      el.hmOriginalImg.src = report.peak_face_url;
      el.hmBlendBase.src = report.peak_face_url;
    }
    if (report.heatmap_overlay_url) {
      el.hmOverlayImg.src = report.heatmap_overlay_url;
      el.hmOverlayImg.style.opacity = String(Number(el.hmAlphaSlider.value) / 100);
    } else if (report.peak_face_url) {
      el.hmOverlayImg.src = report.peak_face_url;
      el.hmOverlayImg.style.opacity = "0";
    }
    if (primary) {
      el.hmPeakCaption.textContent = `帧 #${primary.peak_frame_idx} · ${fmtSec(primary.peak_time_sec)} · 概率 ${primary.peak_prob.toFixed(3)}`;
    }

    // Right Block 1: Reference Portraits
    const targetName = presetObj?.meta?.target ? `目标 ${presetObj.meta.target}` : (report.has_ref ? "自定义参考照" : "通用模式");
    el.refTargetLabel.textContent = targetName;
    if (report.has_ref && state.activeRefs.length > 0) {
      el.refGallery.innerHTML = state.activeRefs.map((url, idx) => `
        <div class="ref-thumb" data-zoom="${url}" title="点击查看大图">
          <img src="${url}" alt="受保护人物参考照 ${idx + 1}" />
        </div>
      `).join("");
      el.refGallery.querySelectorAll(".ref-thumb").forEach((box) => {
        box.addEventListener("click", () => openLightbox(box.dataset.zoom));
      });
    } else {
      el.refGallery.innerHTML = `<div class="ref-empty">当前未指定参考照，TrackTempoNet 已通过 50% Reference Dropout 权重自动切换至「全员通用多脸鉴伪模式」。</div>`;
    }

    // Right Block 2: Clickable Intervals (seek & play real video!)
    el.intervalCount.textContent = `${allIntervals.length} 段`;
    if (!allIntervals.length) {
      el.intervalList.innerHTML = `<li class="seg-empty">核验通过 · 当前档位未检出越界篡改时段</li>`;
    } else {
      el.intervalList.innerHTML = allIntervals.map((iv, idx) => `
        <li>
          <button type="button" class="seg-item" data-seek="${iv.t_start}">
            <span class="seg-main">
              <span class="seg-time num">${fmtSec(iv.t_start)} – ${fmtSec(iv.t_end)}</span>
              <span class="seg-sub">轨迹 #${iv.track_id} · 持续 ${iv.duration.toFixed(1)}s · 点击跳转</span>
            </span>
            <span class="seg-peak num">${(iv.peak_prob * 100).toFixed(1)}%</span>
          </button>
        </li>
      `).join("");
      el.intervalList.querySelectorAll(".seg-item").forEach((btn) => {
        btn.addEventListener("click", () => {
          const t = parseFloat(btn.dataset.seek) || 0;
          el.verifyVideo.currentTime = t;
          el.verifyVideo.play().catch(() => {});
          showToast(`已跳转至可疑时段起点 ${fmtSec(t)}`);
        });
      });
    }

    // Right Block 3: 5-State Tracklet Matrix
    el.trackCount.textContent = `${tracks.length} 条`;
    el.trackList.innerHTML = tracks.map((t) => {
      const st = STATE_STYLE[t.state] || STATE_STYLE.UNRELATED_REAL;
      const cleanLabel = (t.state_label || t.state).replace(/^[\u{1F534}\u{1F7E2}\u{1F7E0}\u{26AA}\u{1F7E1}\uFE0F\s]+/u, "");
      const pct = Math.min(100, Math.max(0, t.track_fake_prob * 100));
      const idStr = report.has_ref ? `${(t.id_match_prob * 100).toFixed(0)}% (cos ${t.id_cosine_mean.toFixed(2)})` : "通用模式";
      const subStr = t.abstain_ratio >= 0.7
        ? `低清略过 ${(t.abstain_ratio * 100).toFixed(0)}%`
        : t.matched_frames_full
        ? `全片命中 ${t.matched_frames_full} 帧 · 峰值 cos ${t.id_cosine_max.toFixed(3)}`
        : (SUBTYPE_ZH[t.forgery_subtype] || t.forgery_subtype);
      const trackTitle = t.person_name ? `人物轨迹 #${t.track_id} · ${t.person_name}` : `人物轨迹 #${t.track_id}`;
      return `
        <li class="track-card ${st.card}">
          <div class="track-top">
            <span class="track-id num">${trackTitle}</span>
            <span class="state-chip ${st.cls}">${cleanLabel}</span>
          </div>
          <div class="track-bar"><i style="width:${pct.toFixed(1)}%;--c:${st.color}"></i></div>
          <div class="track-metrics">
            <span>伪造概率<strong class="num">${(t.track_fake_prob * 100).toFixed(1)}%</strong></span>
            <span>身份匹配<strong class="num">${idStr}</strong></span>
            <span style="grid-column:span 2">行为归类<strong>${subStr}</strong></span>
          </div>
        </li>
      `;
    }).join("");
  }

  // Real-time JSONL Bounding-Box Overlay for Qwen-2B Full-AI MV Case
  function renderVideoOverlay(report) {
    const canvas = el.overlayCanvas;
    if (!report || !Array.isArray(report.overlay_frames) || canvas.hidden) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return;
    const dpr = window.devicePixelRatio || 1;
    const cw = Math.floor(rect.width), ch = Math.floor(rect.height);
    if (canvas.width !== Math.floor(cw * dpr) || canvas.height !== Math.floor(ch * dpr)) {
      canvas.width = Math.floor(cw * dpr);
      canvas.height = Math.floor(ch * dpr);
    }
    const ctx = canvas.getContext("2d");
    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, cw, ch);

    // Exact fitted video display rectangle (object-fit: contain)
    const vw = report.video_width || 1280;
    const vh = report.video_height || 720;
    const scale = Math.min(cw / vw, ch / vh);
    const dw = vw * scale, dh = vh * scale;
    const ox = (cw - dw) / 2, oy = (ch - dh) / 2;

    const curT = el.verifyVideo.currentTime || 0;
    const frames = report.overlay_frames;
    let best = frames[0];
    let bestDiff = 999;
    for (let i = 0; i < frames.length; i++) {
      const diff = Math.abs(frames[i].t - curT);
      if (diff < bestDiff) { bestDiff = diff; best = frames[i]; }
    }

    // Subtle top-left Qwen-2B full-video AI badge
    const badge = `Qwen-2B 全片 AI 率 ${((report.qwen_full_ai_prob || 0.854) * 100).toFixed(1)}%`;
    ctx.font = '600 12px "Microsoft YaHei", sans-serif';
    const bw = ctx.measureText(badge).width + 22;
    ctx.fillStyle = "rgba(18, 23, 34, 0.78)";
    ctx.beginPath(); ctx.roundRect(ox + 12, oy + 12, bw, 26, 6); ctx.fill();
    ctx.fillStyle = "#f87171";
    ctx.beginPath(); ctx.arc(ox + 23, oy + 25, 3.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#f8fafc";
    ctx.fillText(badge, ox + 32, oy + 29.5);

    if (best && bestDiff <= 0.35 && best.matches && best.matches.length) {
      best.matches.forEach((m) => {
        const [x, y, w, h] = m.xywh;
        const bx = ox + x * scale;
        const by = oy + y * scale;
        const boxW = w * scale;
        const boxH = h * scale;
        const isElon = m.name === "Elon Musk";
        const col = isElon ? "#ef4444" : "#f59e0b";

        ctx.strokeStyle = col;
        ctx.lineWidth = 2.2;
        ctx.strokeRect(bx, by, boxW, boxH);

        const cl = Math.min(16, boxW * 0.22, boxH * 0.22);
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.moveTo(bx, by + cl); ctx.lineTo(bx, by); ctx.lineTo(bx + cl, by);
        ctx.moveTo(bx + boxW - cl, by); ctx.lineTo(bx + boxW, by); ctx.lineTo(bx + boxW, by + cl);
        ctx.moveTo(bx + boxW, by + boxH - cl); ctx.lineTo(bx + boxW, by + boxH); ctx.lineTo(bx + boxW - cl, by + boxH);
        ctx.moveTo(bx + cl, by + boxH); ctx.lineTo(bx, by + boxH); ctx.lineTo(bx, by + boxH - cl);
        ctx.stroke();

        const tag = `${m.name} · AI 侵权 · cos ${m.cos.toFixed(2)}`;
        ctx.font = '600 12px "Microsoft YaHei", sans-serif';
        const tw = ctx.measureText(tag).width + 18;
        const lx = Math.max(ox + 6, Math.min(bx, ox + dw - tw - 6));
        const ly = by - 28 > oy + 6 ? by - 28 : by + boxH + 6;
        ctx.fillStyle = "rgba(255, 255, 255, 0.94)";
        ctx.beginPath(); ctx.roundRect(lx, ly, tw, 24, 5); ctx.fill();
        ctx.fillStyle = col;
        ctx.beginPath(); ctx.roundRect(lx, ly, 4, 24, 2); ctx.fill();
        ctx.fillStyle = "#1b2333";
        ctx.fillText(tag, lx + 11, ly + 16);
      });
    }
    ctx.restore();
  }

  function drawQwenTimelineChart(frames, aiProb, duration, curT) {
    const canvas = el.liveTimelineCanvas;
    const rect = canvas.parentElement.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const cw = Math.max(320, Math.floor(rect.width)), ch = Math.max(150, Math.floor(rect.height));
    canvas.width = Math.floor(cw * dpr); canvas.height = Math.floor(ch * dpr);
    const ctx = canvas.getContext("2d");
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, cw, ch);

    const pad = { top: 24, right: 16, bottom: 24, left: 38 };
    const pw = cw - pad.left - pad.right, ph = ch - pad.top - pad.bottom;
    const xOf = (t) => pad.left + (t / Math.max(0.1, duration)) * pw;
    const yOf = (v) => pad.top + (1 - Math.max(0, Math.min(1, v))) * ph;

    // Legend top row
    ctx.font = '11.5px "Microsoft YaHei", sans-serif';
    const items = [
      { col: "#c02a22", txt: `Qwen-2B 全片 AI 率 (${(aiProb * 100).toFixed(1)}%)` },
      { col: "#2b47c9", txt: "Elon Musk 相似度" },
      { col: "#237853", txt: "Jensen Huang 相似度" },
    ];
    let lx = pad.left;
    items.forEach((it) => {
      ctx.fillStyle = it.col;
      ctx.beginPath(); ctx.arc(lx + 4, 10, 3.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#4b5568";
      ctx.fillText(it.txt, lx + 12, 14);
      lx += ctx.measureText(it.txt).width + 26;
    });

    // Horizontal rules
    ctx.strokeStyle = "#edf0f5"; ctx.lineWidth = 1;
    ctx.font = '11px "Consolas", sans-serif'; ctx.fillStyle = "#80899c";
    [0, 0.5, 1].forEach((v) => {
      const y = yOf(v);
      ctx.beginPath(); ctx.moveTo(pad.left, y); ctx.lineTo(cw - pad.right, y); ctx.stroke();
      ctx.fillText(`${Math.round(v * 100)}%`, 2, y + 3.5);
    });

    // Full-video AI band
    const yAi = yOf(aiProb);
    ctx.fillStyle = "rgba(192, 42, 34, 0.08)";
    ctx.fillRect(pad.left, yAi, pw, ph - (yAi - pad.top));
    ctx.strokeStyle = "#c02a22"; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.moveTo(pad.left, yAi); ctx.lineTo(cw - pad.right, yAi); ctx.stroke();

    // Real Elon & Jensen match bars from JSONL
    frames.forEach((fr) => {
      const x = xOf(fr.t);
      if (fr.scene_change) {
        ctx.strokeStyle = "rgba(181, 188, 201, 0.45)"; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(x, pad.top); ctx.lineTo(x, pad.top + ph); ctx.stroke();
      }
      (fr.matches || []).forEach((m) => {
        ctx.fillStyle = m.name === "Elon Musk" ? "#2b47c9" : "#237853";
        ctx.beginPath(); ctx.arc(x, yOf(m.cos), 2.8, 0, Math.PI * 2); ctx.fill();
      });
    });

    // Playhead
    const px = xOf(curT);
    ctx.strokeStyle = "#1b2333"; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(px, pad.top); ctx.lineTo(px, pad.top + ph); ctx.stroke();

    for (let i = 0; i <= 4; i++) {
      const t = (duration * i) / 4;
      ctx.fillStyle = "#80899c";
      ctx.fillText(`${t.toFixed(1)}s`, Math.min(cw - 34, Math.max(pad.left, xOf(t) - 12)), ch - 6);
    }
  }

  function drawLiveSeriesChart(series, threshold, duration) {
    const canvas = el.liveTimelineCanvas;
    const rect = canvas.parentElement.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const cw = Math.max(300, Math.floor(rect.width)), ch = Math.max(150, Math.floor(rect.height));
    canvas.width = Math.floor(cw * dpr); canvas.height = Math.floor(ch * dpr);
    const ctx = canvas.getContext("2d");
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, cw, ch);

    const pad = { top: 14, right: 16, bottom: 24, left: 38 };
    const pw = cw - pad.left - pad.right, ph = ch - pad.top - pad.bottom;
    const xOf = (t) => pad.left + (t / Math.max(0.1, duration)) * pw;
    const yOf = (v) => pad.top + (1 - Math.max(0, Math.min(1, v))) * ph;

    ctx.strokeStyle = "#edf0f5"; ctx.lineWidth = 1;
    ctx.font = '11px "Consolas", sans-serif'; ctx.fillStyle = "#80899c";
    [0, 0.5, 1].forEach((v) => {
      const y = yOf(v);
      ctx.beginPath(); ctx.moveTo(pad.left, y); ctx.lineTo(cw - pad.right, y); ctx.stroke();
      ctx.fillText(`${Math.round(v * 100)}%`, 2, y + 3.5);
    });

    const yThr = yOf(threshold);
    ctx.save(); ctx.setLineDash([4, 4]); ctx.strokeStyle = "#a0640f";
    ctx.beginPath(); ctx.moveTo(pad.left, yThr); ctx.lineTo(cw - pad.right, yThr); ctx.stroke();
    ctx.restore();

    if (series.length > 1) {
      ctx.strokeStyle = "#c02a22"; ctx.lineWidth = 2.2;
      ctx.beginPath();
      series.forEach((pt, i) => (i === 0 ? ctx.moveTo(xOf(pt.t), yOf(pt.smooth)) : ctx.lineTo(xOf(pt.t), yOf(pt.smooth))));
      ctx.stroke();
    }
    for (let i = 0; i <= 4; i++) {
      const t = (duration * i) / 4;
      ctx.fillText(`${t.toFixed(1)}s`, Math.min(cw - 34, Math.max(pad.left, xOf(t) - 12)), ch - 6);
    }
  }

  // ---------------------------------------------------------------------------
  // Tab 2: Real 1:N Celebrity Gallery & ArcFace ONNX Attribution
  // ---------------------------------------------------------------------------
  async function loadGallery(forceRefresh = false) {
    try {
      const res = await fetch(`/api/gallery${forceRefresh ? "?refresh=1" : ""}`);
      const data = await res.json();
      state.galleryItems = data.items || [];
      el.galleryCountText.textContent = `共 ${state.galleryItems.length} 位受保护人物`;
      renderGalleryGrid();
      if (forceRefresh) showToast(`已热加载 ${state.galleryItems.length} 位人物特征库`);
    } catch {
      showToast("人物底库加载失败");
    }
  }

  function renderGalleryGrid() {
    const q = (el.gallerySearchInput.value || "").trim().toLowerCase();
    const list = q
      ? state.galleryItems.filter((it) => it.name.toLowerCase().includes(q))
      : state.galleryItems;
    el.galleryGrid.innerHTML = list.map((it) => `
      <div class="gal-item" data-zoom="${it.thumb_url}" title="${it.name}（${it.count} 张底照）">
        <img src="${it.thumb_url}" alt="${it.name}" loading="lazy" />
        <span>${it.name}</span>
      </div>
    `).join("");
    el.galleryGrid.querySelectorAll(".gal-item").forEach((card) => {
      card.addEventListener("click", () => openLightbox(card.dataset.zoom));
    });
  }

  async function runPresetAttribution(caseKey = "case_4") {
    el.attrMetaNote.textContent = "正在运行 ArcFace ONNX 1:N 检索…";
    try {
      const res = await fetch("/api/attribute", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ case_key: caseKey, operating_mode: state.operatingMode }),
      });
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      renderAttributionResult(data);
      state.attrLoaded = true;
      showToast("1:N 换脸溯源检索完成");
    } catch (e) {
      el.attrMetaNote.textContent = "检索失败";
      showToast(`溯源失败：${e.message}`);
    }
  }

  async function runUploadedAttribution(file) {
    el.attrMetaNote.textContent = "正在提取特征并与底库比对…";
    const fd = new FormData();
    fd.append("file", file);
    fd.append("operating_mode", state.operatingMode);
    try {
      const res = await fetch("/api/attribute", { method: "POST", body: fd });
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      renderAttributionResult(data);
      state.attrLoaded = true;
      showToast(`已完成 ${file.name} 的 1:N 人物溯源`);
    } catch (e) {
      el.attrMetaNote.textContent = "检索失败";
      showToast(`溯源失败：${e.message}`);
    }
  }

  function renderAttributionResult(data) {
    if (data.annotated_video_url) {
      el.attrVideo.src = data.annotated_video_url;
      el.attrVideo.hidden = false;
      el.attrPlaceholder.hidden = true;
    } else {
      el.attrVideo.hidden = true;
      el.attrPlaceholder.hidden = false;
      el.attrPlaceholder.innerHTML = `<p>已完成单张人脸截图的 <strong>GenD-CLIP + ArcFace</strong> 实时 1:N 溯源检索，右侧为待查人脸与 Top-3 匹配结果。</p>`;
    }

    const trk = (data.track_attributions || [])[0];
    if (!trk) {
      el.attrMatchList.innerHTML = `<div class="match-empty">未检出匹配人物</div>`;
      return;
    }

    if (data.peak_face_url) {
      el.attrPeakImg.src = data.peak_face_url;
      el.attrFakeProb.textContent = `${(trk.track_fake_prob * 100).toFixed(1)}%`;
      el.attrQueryCard.hidden = false;
    }

    const ivs = (trk.intervals || []).map((iv) => `${fmtSec(iv.t_start)}–${fmtSec(iv.t_end)}`).join("、") || "全段";
    el.attrMetaNote.textContent = `轨迹 #${trk.track_id} · 出现时段 ${ivs}`;

    el.attrMatchList.innerHTML = (trk.top_matches || []).map((m, idx) => {
      const isTop1 = idx === 0;
      const pct = Math.min(100, Math.max(4, m.id_match_prob * 100));
      return `
        <div class="match-card${isTop1 ? " is-top1" : ""}">
          <img class="match-avatar" src="${m.thumb_url}" alt="${m.person_name}" data-zoom="${m.thumb_url}" />
          <div class="match-info">
            <div class="match-head">
              <span class="rank-badge">Top-${idx + 1}${isTop1 ? " · 疑似被冒用" : ""}</span>
              <span class="match-name">${m.person_name}</span>
            </div>
            <div class="match-sub num">ArcFace 余弦峰值 ${m.cosine_max.toFixed(4)} · 均值 ${m.cosine_mean.toFixed(4)} · 时段 ${ivs}</div>
            <div class="match-bar"><i style="width:${pct.toFixed(1)}%"></i></div>
          </div>
          <div class="match-score">
            <strong class="num">${(m.id_match_prob * 100).toFixed(1)}%</strong>
            <small>匹配概率</small>
          </div>
        </div>
      `;
    }).join("");

    el.attrMatchList.querySelectorAll(".match-avatar").forEach((img) => {
      img.addEventListener("click", () => openLightbox(img.dataset.zoom));
    });
  }

  // ---------------------------------------------------------------------------
  // Event Binding
  // ---------------------------------------------------------------------------
  function bindEvents() {
    el.brandLink.addEventListener("click", (e) => {
      e.preventDefault();
      switchMainTab("verify");
    });

    // Main Tabs
    el.mainTabs.querySelectorAll("button").forEach((btn) => {
      btn.addEventListener("click", () => switchMainTab(btn.dataset.tab));
    });

    function switchMainTab(tab) {
      state.activeTab = tab;
      el.panelVerify.hidden = tab !== "verify";
      el.panelAttribute.hidden = tab !== "attribute";
      el.mainTabs.querySelectorAll("button").forEach((b) => {
        const on = b.dataset.tab === tab;
        b.classList.toggle("is-active", on);
        b.setAttribute("aria-selected", String(on));
      });
      if (tab === "attribute" && !state.attrLoaded) {
        runPresetAttribution("case_4");
      }
    }

    // Operating Mode Switch (balanced_5pct <-> strict_1pct)
    el.modeSwitch.querySelectorAll("button").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.operatingMode = btn.dataset.mode;
        el.modeSwitch.querySelectorAll("button").forEach((b) => b.classList.toggle("is-active", b === btn));
        if (!state.isLiveReport) {
          selectPresetCase(state.activeCaseKey);
        }
        if (state.activeTab === "attribute" && state.attrLoaded) {
          runPresetAttribution("case_4");
        }
        showToast(state.operatingMode === "strict_1pct" ? "已切换至严格 1% FPR 档位 (τ=0.917)" : "已切换至均衡 5% FPR 档位 (τ=0.527)");
      });
    });

    // Video Annotated vs Source Toggle
    el.videoSourceToggle.querySelectorAll("button").forEach((btn) => {
      btn.addEventListener("click", () => {
        const curT = el.verifyVideo.currentTime || 0;
        const wasPlaying = !el.verifyVideo.paused;
        state.activeVideoVariant = btn.dataset.vsrc;
        el.videoSourceToggle.querySelectorAll("button").forEach((b) => b.classList.toggle("is-active", b === btn));
        const nextUrl = state.activeVideoVariant === "source" ? state.activeReport.source_video_url : state.activeReport.annotated_video_url;
        if (nextUrl) {
          el.verifyVideo.src = nextUrl;
          el.verifyVideo.dataset.loadedSrc = nextUrl;
          el.verifyVideo.onloadedmetadata = () => {
            el.verifyVideo.currentTime = Math.min(curT, el.verifyVideo.duration || curT);
            if (wasPlaying) el.verifyVideo.play().catch(() => {});
          };
        }
      });
    });

    // Evidence Sub-Tabs (Timeline / Heatmap / Architecture)
    el.evidenceSubTabs.querySelectorAll("button").forEach((btn) => {
      btn.addEventListener("click", () => {
        const k = btn.dataset.subtab;
        el.evidenceSubTabs.querySelectorAll("button").forEach((b) => b.classList.toggle("is-active", b === btn));
        el.subtabTimeline.hidden = k !== "timeline";
        el.subtabHeatmap.hidden = k !== "heatmap";
        el.subtabArch.hidden = k !== "arch";
        el.subTabHint.textContent = k === "timeline" ? "点击图表可放大查看" : k === "heatmap" ? "拖动滑块对比伪造聚焦区" : "来源：仓库 5 组定量实验报告";
      });
    });

    // Heatmap Interactive Blend & Lightbox
    el.hmAlphaSlider.addEventListener("input", () => {
      const v = Number(el.hmAlphaSlider.value);
      el.hmOverlayImg.style.opacity = String(v / 100);
      el.hmAlphaVal.textContent = `${v}%`;
    });
    el.timelineImgBox.addEventListener("click", () => openLightbox(el.timelineImg.src));
    el.hmOriginalImg.parentElement.addEventListener("click", () => openLightbox(state.activeReport?.heatmap_pair_url || el.hmOriginalImg.src));
    el.hmOverlayImg.parentElement.addEventListener("click", () => openLightbox(state.activeReport?.heatmap_pair_url || el.hmOverlayImg.src));
    el.btnCloseLightbox.addEventListener("click", () => { el.lightbox.hidden = true; });
    el.lightbox.addEventListener("click", (e) => { if (e.target === el.lightbox) el.lightbox.hidden = true; });

    // Only run lightweight overlay sync when a report explicitly supplies raw overlay_frames (not needed for pre-rendered 30fps MP4s)
    el.verifyVideo.addEventListener("timeupdate", () => {
      const r = state.activeReport;
      if (r && Array.isArray(r.overlay_frames) && state.activeTab === "verify") {
        renderVideoOverlay(r);
        if (!el.liveChartBox.hidden) {
          drawQwenTimelineChart(r.overlay_frames, r.qwen_full_ai_prob || 0.854, r.duration_sec || 20, el.verifyVideo.currentTime || 0);
        }
      }
    });

    // Export Dropdown
    el.btnExportMenu.addEventListener("click", (e) => {
      e.stopPropagation();
      const open = el.exportMenuPop.hidden;
      el.exportMenuPop.hidden = !open;
      el.btnExportMenu.setAttribute("aria-expanded", String(open));
    });
    window.addEventListener("click", () => {
      el.exportMenuPop.hidden = true;
      el.btnExportMenu.setAttribute("aria-expanded", "false");
    });
    el.exportMenuPop.querySelectorAll("button").forEach((btn) => {
      btn.addEventListener("click", () => {
        const fmt = btn.dataset.export;
        const r = state.activeReport;
        if (!r) return;
        if (fmt === "html" && r.report_html_url) {
          window.open(r.report_html_url, "_blank");
          showToast("已在新标签打开完整 HTML 核验报告");
        } else if (fmt === "md" && r.report_md_url) {
          triggerDownload(r.report_md_url, `${state.activeCaseKey}_report.md`);
          showToast("已下载 Markdown 核验报告");
        } else {
          const blob = new Blob([JSON.stringify(r, null, 2)], { type: "application/json;charset=utf-8" });
          const url = URL.createObjectURL(blob);
          triggerDownload(url, `faceguard_${state.activeCaseKey}_${state.operatingMode}.json`);
          setTimeout(() => URL.revokeObjectURL(url), 1000);
          showToast("已导出结构化 JSON 核验数据");
        }
      });
    });

    function triggerDownload(href, filename) {
      const a = document.createElement("a");
      a.href = href; a.download = filename; a.click();
    }

    // Modals Close
    document.querySelectorAll("[data-close]").forEach((btn) => {
      btn.addEventListener("click", () => { $(btn.dataset.close).hidden = true; });
    });
    [el.modalVerify, el.modalAddPerson].forEach((m) => {
      m.addEventListener("click", (e) => { if (e.target === m) m.hidden = true; });
    });
    window.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        el.modalVerify.hidden = true;
        el.modalAddPerson.hidden = true;
        el.lightbox.hidden = true;
      }
    });

    // Live Custom Verification Modal
    el.btnOpenVerifyModal.addEventListener("click", () => { el.modalVerify.hidden = false; });
    el.liveVideoDrop.addEventListener("click", () => el.liveVideoInput.click());
    el.liveVideoInput.addEventListener("change", () => {
      const f = el.liveVideoInput.files[0];
      if (f) { state.liveVideoFile = f; el.liveVideoLabel.textContent = `已选视频：${f.name}`; }
    });
    el.liveRefDrop.addEventListener("click", () => el.liveRefInput.click());
    el.liveRefInput.addEventListener("change", () => {
      const fs = Array.from(el.liveRefInput.files || []).slice(0, 3);
      state.liveRefFiles = fs;
      el.liveRefLabel.textContent = fs.length ? `已选 ${fs.length} 张参考照：${fs.map((x) => x.name).join("、")}` : "可选：上传 1–3 张受保护人物参考照";
    });

    el.btnStartLiveVerify.addEventListener("click", async () => {
      if (!state.liveVideoFile) { showToast("请先选择一段本地视频"); return; }
      el.modalVerify.hidden = true;
      switchMainTab("verify");
      el.verifyBusyText.textContent = "正在调用本机 GenD-CLIP + ArcFace ONNX 执行推理…";
      el.verifyBusyOverlay.hidden = false;

      const fd = new FormData();
      fd.append("video", state.liveVideoFile);
      fd.append("operating_mode", state.operatingMode);
      state.liveRefFiles.forEach((rf) => fd.append("refs", rf));

      try {
        const res = await fetch("/api/verify", { method: "POST", body: fd });
        const data = await res.json();
        if (data.error) throw new Error(data.error);
        state.isLiveReport = true;
        state.activeVideoVariant = "annotated";
        state.activeReport = data;
        state.activeRefs = data.refs || [];
        renderCasePills();
        renderVerificationView(data, null);
        showToast("实时 ONNX 视频核查完成");
      } catch (e) {
        showToast(`核查失败：${e.message}`);
      } finally {
        el.verifyBusyOverlay.hidden = true;
      }
    });

    // Tab 2 Controls
    el.btnRunPresetAttr.addEventListener("click", () => runPresetAttribution("case_4"));
    el.btnUploadAttr.addEventListener("click", () => el.attrUploadInput.click());
    el.attrUploadInput.addEventListener("change", () => {
      const f = el.attrUploadInput.files[0];
      if (f) runUploadedAttribution(f);
    });
    el.btnRefreshGallery.addEventListener("click", () => loadGallery(true));
    el.gallerySearchInput.addEventListener("input", renderGalleryGrid);

    // Add Person Modal
    el.btnOpenAddPerson.addEventListener("click", () => { el.modalAddPerson.hidden = false; });
    el.newPersonPhotoDrop.addEventListener("click", () => el.newPersonPhotoInput.click());
    el.newPersonPhotoInput.addEventListener("change", () => {
      const f = el.newPersonPhotoInput.files[0];
      if (f) { state.newPersonPhotoFile = f; el.newPersonPhotoLabel.textContent = `已选照片：${f.name}`; }
    });
    el.btnConfirmAddPerson.addEventListener("click", async () => {
      const name = (el.newPersonName.value || "").trim();
      if (!name || !state.newPersonPhotoFile) { showToast("请填写人物名称并选择照片"); return; }
      const fd = new FormData();
      fd.append("name", name);
      fd.append("photo", state.newPersonPhotoFile);
      try {
        const res = await fetch("/api/gallery/add", { method: "POST", body: fd });
        const data = await res.json();
        if (data.error) throw new Error(data.error);
        state.galleryItems = data.items || [];
        el.galleryCountText.textContent = `共 ${state.galleryItems.length} 位受保护人物`;
        renderGalleryGrid();
        el.modalAddPerson.hidden = true;
        el.newPersonName.value = "";
        state.newPersonPhotoFile = null;
        el.newPersonPhotoLabel.textContent = "选择 1 张清晰正面参考照";
        showToast(`已入库「${data.added}」并热更新 ArcFace 特征`);
      } catch (e) {
        showToast(`入库失败：${e.message}`);
      }
    });
  }

  // ---------------------------------------------------------------------------
  // Init
  // ---------------------------------------------------------------------------
  async function init() {
    bindEvents();
    try {
      const [presetsRes] = await Promise.all([
        fetch("/api/presets").then((r) => r.json()),
        loadGallery(false),
      ]);
      state.presets = presetsRes.cases || [];
      if (state.presets.length) {
        // Default to Case 2 (42s local splice) or Case 1 (multi-face studio) — Case 1 immediately showcases ref portraits + 3-tracklet 5-state filtering!
        selectPresetCase(state.presets[0].key);
      }
    } catch {
      showToast("无法连接到本地服务，请确认 server.py 正在运行");
    }
  }

  init();
})();
