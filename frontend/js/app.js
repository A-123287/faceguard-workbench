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
    chartHoverX: null,
    chartDragging: false,
    chartToggles: { raw: true, elon: true, jensen: true, idCos: true },
    chartGeom: null,
    rafId: null,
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
    chartLegend: $("chartLegend"),
    chartTimeBadge: $("chartTimeBadge"),
    btnViewRawTimeline: $("btnViewRawTimeline"),
    chartStage: $("chartStage"),
    liveTimelineCanvas: $("liveTimelineCanvas"),
    chartTooltip: $("chartTooltip"),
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
    const isLiveYuNet = report.engine_kind === "live_yunet_gend_arcface";
    el.modeStatusPill.textContent = isQwen
      ? "路径 B · Qwen-2B 全片 AI + 名人追踪"
      : isLiveYuNet
      ? (report.has_ref ? "实时 ONNX · 定向肖像核查" : "实时 ONNX · 通用多脸鉴伪")
      : report.has_ref
      ? "路径 A · 定向肖像维权模式"
      : "路径 A · 全员通用模式 (无参考照)";
    el.modeStatusPill.classList.toggle("is-general", !report.has_ref);
    el.engineStatusText.textContent = isQwen
      ? "Qwen-2B 全片 AI (85.4%) · 逐 0.1s 名人框追踪"
      : isLiveYuNet
      ? `YuNet (${report.yunet_faces_detected || 0} 人脸) + GenD-CLIP + ArcFace 实时推理`
      : state.operatingMode === "strict_1pct"
      ? "严格 1% FPR (τ=0.917) · GenD-CLIP + TrackTempoNet"
      : "均衡 5% FPR (τ=0.527) · GenD-CLIP + TrackTempoNet";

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

    // Subtab 1: Unified Interactive High-DPI Timeline Chart (Presets 01-05 + Live Upload)
    const hasInteractiveData = Boolean(
      (Array.isArray(report.chart_series) && report.chart_series.length > 1) ||
      report.qwen_series ||
      (Array.isArray(report.live_series) && report.live_series.length > 0)
    );
    state.chartHoverX = null;
    el.chartTooltip.hidden = true;
    if (hasInteractiveData) {
      el.liveChartBox.hidden = false;
      el.timelineImgBox.hidden = true;
      el.btnViewRawTimeline.hidden = !report.timeline_url;
      renderChartLegend(report);
      requestAnimationFrame(() => renderInteractiveTimeline());
    } else if (report.timeline_url) {
      el.liveChartBox.hidden = true;
      el.timelineImgBox.hidden = false;
      el.timelineImg.src = report.timeline_url;
    }

    // Show or hide live bounding-box canvas overlay (used for live YuNet uploads or raw overlay_frames)
    const hasCanvasOverlay = Boolean(
      (Array.isArray(report.live_boxes) && report.live_boxes.length > 0) ||
      Array.isArray(report.overlay_frames)
    );
    el.overlayCanvas.hidden = !hasCanvasOverlay;
    if (hasCanvasOverlay) {
      requestAnimationFrame(() => renderVideoOverlay(report));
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

  // ---------------------------------------------------------------------------
  // Real-time Bounding-Box Overlay (Live YuNet ONNX or raw JSONL frames)
  // ---------------------------------------------------------------------------
  function renderVideoOverlay(report) {
    const canvas = el.overlayCanvas;
    if (!report || canvas.hidden) return;
    const isLiveBoxes = Array.isArray(report.live_boxes) && report.live_boxes.length > 0;
    const isRawOverlay = Array.isArray(report.overlay_frames) && report.overlay_frames.length > 0;
    if (!isLiveBoxes && !isRawOverlay) return;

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

    const vw = el.verifyVideo.videoWidth || report.video_width || 1280;
    const vh = el.verifyVideo.videoHeight || report.video_height || 720;
    const scale = Math.min(cw / vw, ch / vh);
    const dw = vw * scale, dh = vh * scale;
    const ox = (cw - dw) / 2, oy = (ch - dh) / 2;
    const curT = el.verifyVideo.currentTime || 0;

    if (isLiveBoxes) {
      // Sleek live YuNet + ONNX badge
      const badge = `YuNet + GenD-CLIP · 实时 ONNX 追踪`;
      ctx.font = '600 12px "Microsoft YaHei", sans-serif';
      const bw = ctx.measureText(badge).width + 24;
      ctx.fillStyle = "rgba(18, 23, 34, 0.78)";
      ctx.beginPath(); ctx.roundRect(ox + 12, oy + 12, bw, 26, 6); ctx.fill();
      ctx.fillStyle = "#38bdf8";
      ctx.beginPath(); ctx.arc(ox + 23, oy + 25, 3.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#f8fafc";
      ctx.fillText(badge, ox + 32, oy + 29.5);

      const frames = report.live_boxes;
      let best = frames[0], bestDiff = 999;
      for (let i = 0; i < frames.length; i++) {
        const diff = Math.abs(frames[i].t - curT);
        if (diff < bestDiff) { bestDiff = diff; best = frames[i]; }
      }
      if (best && bestDiff <= 1.2 && Array.isArray(best.faces)) {
        const roleColors = { alert: "#ef4444", warn: "#f59e0b", safe: "#22c55e", other: "#94a3b8" };
        best.faces.forEach((f) => {
          const [nx, ny, nw, nh] = f.bbox;
          const bx = ox + nx * dw;
          const by = oy + ny * dh;
          const boxW = nw * dw;
          const boxH = nh * dh;
          const col = roleColors[f.role] || "#94a3b8";

          ctx.strokeStyle = col;
          ctx.lineWidth = f.role === "other" ? 1.5 : 2.2;
          ctx.strokeRect(bx, by, boxW, boxH);

          if (f.role !== "other") {
            const cl = Math.min(16, boxW * 0.22, boxH * 0.22);
            ctx.lineWidth = 3.5;
            ctx.beginPath();
            ctx.moveTo(bx, by + cl); ctx.lineTo(bx, by); ctx.lineTo(bx + cl, by);
            ctx.moveTo(bx + boxW - cl, by); ctx.lineTo(bx + boxW, by); ctx.lineTo(bx + boxW, by + cl);
            ctx.moveTo(bx + boxW, by + boxH - cl); ctx.lineTo(bx + boxW, by + boxH); ctx.lineTo(bx + boxW - cl, by + boxH);
            ctx.moveTo(bx + cl, by + boxH); ctx.lineTo(bx, by + boxH); ctx.lineTo(bx, by + boxH - cl);
            ctx.stroke();
          }

          if (f.label) {
            ctx.font = '600 11.5px "Microsoft YaHei", sans-serif';
            const tw = ctx.measureText(f.label).width + 16;
            const lx = Math.max(ox + 6, Math.min(bx, ox + dw - tw - 6));
            const ly = by - 26 > oy + 42 ? by - 26 : Math.min(oy + dh - 26, by + boxH + 6);
            ctx.fillStyle = "rgba(255, 255, 255, 0.94)";
            ctx.beginPath(); ctx.roundRect(lx, ly, tw, 22, 5); ctx.fill();
            ctx.fillStyle = col;
            ctx.beginPath(); ctx.roundRect(lx, ly, 4, 22, 2); ctx.fill();
            ctx.fillStyle = "#1b2333";
            ctx.fillText(f.label, lx + 10, ly + 15);
          }
        });
      }
      ctx.restore();
      return;
    }

    // Legacy raw overlay_frames path
    const frames = report.overlay_frames;
    let best = frames[0], bestDiff = 999;
    for (let i = 0; i < frames.length; i++) {
      const diff = Math.abs(frames[i].t - curT);
      if (diff < bestDiff) { bestDiff = diff; best = frames[i]; }
    }
    if (best && bestDiff <= 0.35 && best.matches && best.matches.length) {
      best.matches.forEach((m) => {
        const [x, y, w, h] = m.xywh;
        const bx = ox + x * scale, by = oy + y * scale, boxW = w * scale, boxH = h * scale;
        const col = m.name === "Elon Musk" ? "#ef4444" : "#f59e0b";
        ctx.strokeStyle = col; ctx.lineWidth = 2.2; ctx.strokeRect(bx, by, boxW, boxH);
      });
    }
    ctx.restore();
  }

  // ---------------------------------------------------------------------------
  // Unified Interactive High-DPI Timeline Chart (All 5 Presets + Live Upload)
  // ---------------------------------------------------------------------------
  function renderChartLegend(report) {
    if (!report) return;
    const chips = [];
    if (report.qwen_series) {
      const q = report.qwen_series;
      chips.push({ key: null, label: `Qwen-2B 全片 AI 率 (${(q.full_ai_prob * 100).toFixed(1)}%)`, swatch: "line", col: "#c02a22" });
      chips.push({ key: "elon", label: "Elon Musk 相似度", swatch: "dot", col: "#2b47c9", on: state.chartToggles.elon });
      chips.push({ key: "jensen", label: "Jensen Huang 相似度", swatch: "dot", col: "#237853", on: state.chartToggles.jensen });
      chips.push({ key: null, label: "告警阈值 τ=0.50", swatch: "dashed", col: "#a0640f" });
    } else if (Array.isArray(report.live_series)) {
      const thr = report.threshold || 0.5274;
      chips.push({ key: null, label: "GenD-CLIP 实时平滑曲线", swatch: "line", col: "#c02a22" });
      chips.push({ key: "raw", label: "单帧原始得分", swatch: "dashed", col: "#8b98b0", on: state.chartToggles.raw });
      if (report.has_ref) {
        chips.push({ key: "idCos", label: "ArcFace 身份相似度", swatch: "dot", col: "#2b47c9", on: state.chartToggles.idCos });
      }
      chips.push({ key: null, label: `阈值 τ=${thr.toFixed(2)}`, swatch: "dashed", col: "#a0640f" });
    } else if (Array.isArray(report.chart_series)) {
      const thr = report.threshold || 0.5274;
      chips.push({ key: null, label: "TrackTempoNet 时序校准", swatch: "line", col: "#c02a22" });
      chips.push({ key: "raw", label: "Baseline 0 单帧原分", swatch: "dashed", col: "#8b98b0", on: state.chartToggles.raw });
      chips.push({ key: null, label: "可疑篡改时段", swatch: "band", col: "rgba(192,42,34,0.16)" });
      chips.push({ key: null, label: `阈值 τ=${thr.toFixed(2)}`, swatch: "dashed", col: "#a0640f" });
    }

    el.chartLegend.innerHTML = chips.map((c) => {
      const swCls = c.swatch === "dashed" ? "is-dashed" : c.swatch === "band" ? "is-band" : c.swatch === "dot" ? "is-dot" : "";
      const toggleCls = c.key ? ` is-toggle${c.on === false ? " is-off" : ""}` : "";
      const attrs = c.key ? ` data-toggle="${c.key}" title="点击显示/隐藏该曲线"` : "";
      return `<button type="button" class="legend-chip${toggleCls}"${attrs}><i class="legend-swatch ${swCls}" style="--sw:${c.col}"></i><span>${c.label}</span></button>`;
    }).join("");

    el.chartLegend.querySelectorAll("[data-toggle]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const k = btn.dataset.toggle;
        state.chartToggles[k] = !state.chartToggles[k];
        renderChartLegend(state.activeReport);
        renderInteractiveTimeline();
      });
    });
  }

  function _nearestPoint(arr, t) {
    if (!arr || !arr.length) return null;
    let lo = 0, hi = arr.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (arr[mid].t < t) lo = mid + 1;
      else hi = mid;
    }
    if (lo > 0 && Math.abs(arr[lo - 1].t - t) < Math.abs(arr[lo].t - t)) return arr[lo - 1];
    return arr[lo];
  }

  function renderInteractiveTimeline() {
    const report = state.activeReport;
    const canvas = el.liveTimelineCanvas;
    if (!report || el.liveChartBox.hidden || el.subtabTimeline.hidden) return;
    const rect = el.chartStage.getBoundingClientRect();
    if (rect.width < 40 || rect.height < 40) return;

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

    const pad = { top: 16, right: 16, bottom: 26, left: 42 };
    const pw = Math.max(40, cw - pad.left - pad.right);
    const ph = Math.max(40, ch - pad.top - pad.bottom);

    const isQwen = Boolean(report.qwen_series);
    const isLive = Array.isArray(report.live_series);
    const series = isLive ? report.live_series : (report.chart_series || []);
    const duration = Math.max(
      0.5,
      Number(isQwen ? report.qwen_series.duration_sec : report.duration_sec) ||
        (el.verifyVideo.duration && Number.isFinite(el.verifyVideo.duration) ? el.verifyVideo.duration : 10)
    );
    const curT = Math.max(0, Math.min(duration, el.verifyVideo.currentTime || 0));
    el.chartTimeBadge.textContent = `${fmtSec(curT)} / ${fmtSec(duration)}`;

    const xOf = (t) => pad.left + (Math.max(0, Math.min(duration, t)) / duration) * pw;
    const yOf = (v) => pad.top + (1 - Math.max(0, Math.min(1, v))) * ph;
    const tOfX = (x) => Math.max(0, Math.min(duration, ((x - pad.left) / pw) * duration));
    state.chartGeom = { pad, pw, ph, cw, ch, duration, xOf, yOf, tOfX };

    // Horizontal gridlines & Y labels
    ctx.font = '11px "Cascadia Mono", "Consolas", monospace';
    ctx.textAlign = "right";
    [0, 0.25, 0.5, 0.75, 1.0].forEach((v) => {
      const y = yOf(v);
      ctx.strokeStyle = v === 0 ? "#d9dfea" : "#eef1f6";
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(pad.left, y); ctx.lineTo(pad.left + pw, y); ctx.stroke();
      if (v === 0 || v === 0.5 || v === 1.0) {
        ctx.fillStyle = "#80899c";
        ctx.fillText(`${Math.round(v * 100)}%`, pad.left - 7, y + 3.5);
      }
    });

    // Vertical gridlines & X labels
    const xTicks = 5;
    ctx.textAlign = "center";
    for (let i = 0; i <= xTicks; i++) {
      const t = (duration * i) / xTicks;
      const x = xOf(t);
      if (i > 0 && i < xTicks) {
        ctx.strokeStyle = "#f2f4f8";
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(x, pad.top); ctx.lineTo(x, pad.top + ph); ctx.stroke();
      }
      ctx.fillStyle = "#80899c";
      const lbl = duration >= 60 ? fmtSec(t) : `${t.toFixed(1)}s`;
      const lx = i === 0 ? Math.max(pad.left + 12, x) : i === xTicks ? Math.min(cw - 18, x) : x;
      ctx.fillText(lbl, lx, ch - 8);
    }

    const intervals = (report.tracklets || []).flatMap((tr) => tr.intervals || []);

    if (isQwen) {
      const q = report.qwen_series;
      // Soft crimson wash below Qwen full-AI rate
      const yAi = yOf(q.full_ai_prob);
      const grad = ctx.createLinearGradient(0, yAi, 0, pad.top + ph);
      grad.addColorStop(0, "rgba(192, 42, 34, 0.13)");
      grad.addColorStop(1, "rgba(192, 42, 34, 0.01)");
      ctx.fillStyle = grad;
      ctx.fillRect(pad.left, yAi, pw, pad.top + ph - yAi);

      // Scene cut vertical markers
      (q.cuts || []).forEach((ct) => {
        const cx = xOf(ct);
        ctx.save();
        ctx.setLineDash([2, 3]);
        ctx.strokeStyle = "rgba(148, 163, 184, 0.55)";
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(cx, pad.top); ctx.lineTo(cx, pad.top + ph); ctx.stroke();
        ctx.restore();
      });

      // Threshold line (0.50)
      const yThr = yOf(q.threshold || 0.50);
      ctx.save(); ctx.setLineDash([4, 4]); ctx.strokeStyle = "#a0640f"; ctx.lineWidth = 1.3;
      ctx.beginPath(); ctx.moveTo(pad.left, yThr); ctx.lineTo(pad.left + pw, yThr); ctx.stroke();
      ctx.restore();

      // Qwen full-video AI rate line
      ctx.strokeStyle = "#c02a22"; ctx.lineWidth = 2.0;
      ctx.beginPath(); ctx.moveTo(pad.left, yAi); ctx.lineTo(pad.left + pw, yAi); ctx.stroke();

      // Helper to draw discontinuous shots cleanly (break line if gap > 0.45s)
      const drawTrack = (pts, color, shape) => {
        if (!pts || !pts.length) return;
        ctx.strokeStyle = color; ctx.lineWidth = 1.65;
        ctx.beginPath();
        let prevT = -99;
        pts.forEach((p) => {
          const x = xOf(p.t), y = yOf(p.cos);
          if (p.t - prevT > 0.45) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
          prevT = p.t;
        });
        ctx.stroke();
        ctx.fillStyle = color;
        pts.forEach((p) => {
          const x = xOf(p.t), y = yOf(p.cos);
          if (shape === "square") ctx.fillRect(x - 2.3, y - 2.3, 4.6, 4.6);
          else { ctx.beginPath(); ctx.arc(x, y, 2.4, 0, Math.PI * 2); ctx.fill(); }
        });
      };

      if (state.chartToggles.elon) drawTrack(q.elon, "#2b47c9", "circle");
      if (state.chartToggles.jensen) drawTrack(q.jensen, "#237853", "square");
    } else if (series.length > 1) {
      // Shaded suspicious intervals
      intervals.forEach((iv) => {
        const x1 = xOf(iv.t_start), x2 = xOf(iv.t_end);
        ctx.fillStyle = "rgba(192, 42, 34, 0.11)";
        ctx.fillRect(x1, pad.top, Math.max(2, x2 - x1), ph);
        ctx.strokeStyle = "rgba(192, 42, 34, 0.25)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x1, pad.top); ctx.lineTo(x1, pad.top + ph);
        ctx.moveTo(x2, pad.top); ctx.lineTo(x2, pad.top + ph);
        ctx.stroke();
      });

      // Threshold line
      const thr = report.threshold || 0.5274;
      const yThr = yOf(thr);
      ctx.save(); ctx.setLineDash([4, 4]); ctx.strokeStyle = "#a0640f"; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(pad.left, yThr); ctx.lineTo(pad.left + pw, yThr); ctx.stroke();
      ctx.restore();

      // Baseline 0 / Single-frame raw score (dashed slate)
      if (state.chartToggles.raw) {
        ctx.save();
        ctx.setLineDash([4, 3]);
        ctx.strokeStyle = "rgba(130, 145, 170, 0.78)";
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        series.forEach((pt, i) => {
          const x = xOf(pt.t), y = yOf(pt.raw ?? pt.smooth);
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        });
        ctx.stroke();
        ctx.restore();
      }

      // Optional live ArcFace cosine curve
      if (isLive && report.has_ref && state.chartToggles.idCos) {
        const cosPts = series.filter((pt) => pt.id_cos !== null && pt.id_cos !== undefined);
        if (cosPts.length > 1) {
          ctx.strokeStyle = "#2b47c9"; ctx.lineWidth = 1.65;
          ctx.beginPath();
          cosPts.forEach((pt, i) => {
            const x = xOf(pt.t), y = yOf(Math.max(0, pt.id_cos));
            if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
          });
          ctx.stroke();
          ctx.fillStyle = "#2b47c9";
          cosPts.forEach((pt) => {
            ctx.beginPath(); ctx.arc(xOf(pt.t), yOf(Math.max(0, pt.id_cos)), 2.5, 0, Math.PI * 2); ctx.fill();
          });
        }
      }

      // Soft crimson gradient under primary smooth curve
      const grad = ctx.createLinearGradient(0, pad.top, 0, pad.top + ph);
      grad.addColorStop(0, "rgba(192, 42, 34, 0.14)");
      grad.addColorStop(1, "rgba(192, 42, 34, 0.0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      series.forEach((pt, i) => {
        const x = xOf(pt.t), y = yOf(pt.smooth);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.lineTo(xOf(series[series.length - 1].t), pad.top + ph);
      ctx.lineTo(xOf(series[0].t), pad.top + ph);
      ctx.closePath();
      ctx.fill();

      // Primary smooth curve (TrackTempoNet or Live GenD-CLIP)
      ctx.strokeStyle = "#c02a22";
      ctx.lineWidth = 2.3;
      ctx.lineJoin = "round";
      ctx.beginPath();
      series.forEach((pt, i) => {
        const x = xOf(pt.t), y = yOf(pt.smooth);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.stroke();

      if (isLive) {
        ctx.fillStyle = "#c02a22";
        series.forEach((pt) => {
          ctx.beginPath(); ctx.arc(xOf(pt.t), yOf(pt.smooth), 2.8, 0, Math.PI * 2); ctx.fill();
        });
      }
    }

    // Live Video Playhead Cursor
    const px = xOf(curT);
    ctx.strokeStyle = "#2b47c9";
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(px, pad.top); ctx.lineTo(px, pad.top + ph); ctx.stroke();
    ctx.fillStyle = "#2b47c9";
    ctx.beginPath();
    ctx.moveTo(px - 4.5, pad.top - 1); ctx.lineTo(px + 4.5, pad.top - 1); ctx.lineTo(px, pad.top + 6);
    ctx.closePath(); ctx.fill();

    // Hover Crosshair + Active Point Rings + Floating Tooltip
    if (state.chartHoverX !== null && state.chartHoverX >= pad.left && state.chartHoverX <= pad.left + pw) {
      const ht = tOfX(state.chartHoverX);
      const hx = xOf(ht);
      ctx.save();
      ctx.setLineDash([3, 3]);
      ctx.strokeStyle = "rgba(27, 35, 51, 0.45)";
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(hx, pad.top); ctx.lineTo(hx, pad.top + ph); ctx.stroke();
      ctx.restore();

      const rows = [];
      let inAlert = false;
      if (isQwen) {
        const q = report.qwen_series;
        inAlert = true;
        rows.push({ col: "#c02a22", lbl: "Qwen-2B 全片 AI 率", val: `${(q.full_ai_prob * 100).toFixed(1)}%` });
        const pe = _nearestPoint(q.elon, ht);
        if (pe && Math.abs(pe.t - ht) <= 0.35 && state.chartToggles.elon) {
          ctx.fillStyle = "#fff"; ctx.strokeStyle = "#2b47c9"; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(xOf(pe.t), yOf(pe.cos), 4.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          rows.push({ col: "#2b47c9", lbl: "Elon Musk cos", val: pe.cos.toFixed(3) });
        }
        const pj = _nearestPoint(q.jensen, ht);
        if (pj && Math.abs(pj.t - ht) <= 0.35 && state.chartToggles.jensen) {
          ctx.fillStyle = "#fff"; ctx.strokeStyle = "#237853"; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(xOf(pj.t), yOf(pj.cos), 4.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          rows.push({ col: "#237853", lbl: "Jensen Huang cos", val: pj.cos.toFixed(3) });
        }
        if (rows.length === 1) rows.push({ col: "#80899c", lbl: "当前帧名人匹配", val: "未入镜 / 侧脸" });
      } else if (series.length > 0) {
        const pt = _nearestPoint(series, ht);
        if (pt) {
          const thr = report.threshold || 0.5274;
          inAlert = intervals.some((iv) => ht >= iv.t_start - 0.05 && ht <= iv.t_end + 0.05) || pt.smooth >= thr;
          ctx.fillStyle = "#fff"; ctx.strokeStyle = "#c02a22"; ctx.lineWidth = 2.2;
          ctx.beginPath(); ctx.arc(xOf(pt.t), yOf(pt.smooth), 4.8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          rows.push({ col: "#c02a22", lbl: isLive ? "GenD-CLIP 平滑分" : "TrackTempoNet", val: `${(pt.smooth * 100).toFixed(1)}%` });
          if (state.chartToggles.raw && pt.raw !== undefined) {
            ctx.fillStyle = "#fff"; ctx.strokeStyle = "#8b98b0"; ctx.lineWidth = 1.6;
            ctx.beginPath(); ctx.arc(xOf(pt.t), yOf(pt.raw), 3.6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
            rows.push({ col: "#8b98b0", lbl: isLive ? "单帧原始分" : "Baseline 0", val: `${(pt.raw * 100).toFixed(1)}%` });
          }
          if (isLive && report.has_ref && state.chartToggles.idCos && pt.id_cos !== null && pt.id_cos !== undefined) {
            ctx.fillStyle = "#fff"; ctx.strokeStyle = "#2b47c9"; ctx.lineWidth = 2;
            ctx.beginPath(); ctx.arc(xOf(pt.t), yOf(Math.max(0, pt.id_cos)), 4.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
            rows.push({ col: "#2b47c9", lbl: "ArcFace 相似度", val: `cos ${pt.id_cos.toFixed(3)}` });
          }
        }
      }

      el.chartTooltip.innerHTML = `
        <div class="tt-head">
          <span class="num">${fmtSec(ht)}</span>
          <span class="tt-badge ${inAlert ? "is-alert" : "is-safe"}">${inAlert ? "越界告警" : "正常区间"}</span>
        </div>
        ${rows.map((r) => `<div class="tt-row"><span class="tt-lbl"><i class="tt-dot" style="background:${r.col}"></i>${r.lbl}</span><span class="tt-val num">${r.val}</span></div>`).join("")}
      `;
      el.chartTooltip.hidden = false;
      const ttW = el.chartTooltip.offsetWidth || 180;
      const tx = hx + 14 + ttW > cw - 8 ? Math.max(8, hx - ttW - 14) : hx + 14;
      el.chartTooltip.style.transform = `translate3d(${Math.round(tx)}px, 0, 0)`;
    } else {
      el.chartTooltip.hidden = true;
    }

    ctx.restore();
  }

  function startPlayheadLoop() {
    if (state.rafId !== null) return;
    const step = () => {
      if (state.activeTab === "verify" && state.activeReport) {
        if (!el.liveChartBox.hidden && !el.subtabTimeline.hidden) renderInteractiveTimeline();
        if (!el.overlayCanvas.hidden) renderVideoOverlay(state.activeReport);
      }
      if (!el.verifyVideo.paused && !el.verifyVideo.ended) {
        state.rafId = requestAnimationFrame(step);
      } else {
        state.rafId = null;
      }
    };
    state.rafId = requestAnimationFrame(step);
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
        el.subTabHint.textContent = k === "timeline" ? "悬停读数 · 点击或拖动曲线跳转视频" : k === "heatmap" ? "拖动滑块对比伪造聚焦区" : "来源：仓库 5 组定量实验报告";
        if (k === "timeline") requestAnimationFrame(() => renderInteractiveTimeline());
      });
    });

    // Interactive Chart Mouse Hover + Click/Drag Video Scrubbing
    const seekFromChartClientX = (clientX) => {
      if (!state.chartGeom) return;
      const rect = el.chartStage.getBoundingClientRect();
      const x = clientX - rect.left;
      const targetT = state.chartGeom.tOfX(x);
      el.verifyVideo.currentTime = targetT;
      state.chartHoverX = x;
      renderInteractiveTimeline();
      if (!el.overlayCanvas.hidden) renderVideoOverlay(state.activeReport);
    };
    el.chartStage.addEventListener("pointerdown", (e) => {
      state.chartDragging = true;
      el.chartStage.setPointerCapture(e.pointerId);
      seekFromChartClientX(e.clientX);
    });
    el.chartStage.addEventListener("pointermove", (e) => {
      const rect = el.chartStage.getBoundingClientRect();
      state.chartHoverX = e.clientX - rect.left;
      if (state.chartDragging) {
        seekFromChartClientX(e.clientX);
      } else {
        renderInteractiveTimeline();
      }
    });
    el.chartStage.addEventListener("pointerup", () => { state.chartDragging = false; });
    el.chartStage.addEventListener("pointerleave", () => {
      state.chartDragging = false;
      state.chartHoverX = null;
      el.chartTooltip.hidden = true;
      renderInteractiveTimeline();
    });
    el.btnViewRawTimeline.addEventListener("click", () => {
      if (state.activeReport?.timeline_url) openLightbox(state.activeReport.timeline_url);
    });
    window.addEventListener("resize", () => {
      if (state.activeTab === "verify" && state.activeReport) {
        renderInteractiveTimeline();
        if (!el.overlayCanvas.hidden) renderVideoOverlay(state.activeReport);
      }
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

    // Video <-> Timeline Playhead & Live Overlay Sync
    el.verifyVideo.addEventListener("play", () => startPlayheadLoop());
    el.verifyVideo.addEventListener("timeupdate", () => {
      if (state.activeTab !== "verify" || !state.activeReport) return;
      if (!el.liveChartBox.hidden && !el.subtabTimeline.hidden) renderInteractiveTimeline();
      if (!el.overlayCanvas.hidden) renderVideoOverlay(state.activeReport);
    });
    el.verifyVideo.addEventListener("seeked", () => {
      if (state.activeTab !== "verify" || !state.activeReport) return;
      if (!el.liveChartBox.hidden && !el.subtabTimeline.hidden) renderInteractiveTimeline();
      if (!el.overlayCanvas.hidden) renderVideoOverlay(state.activeReport);
    });
    el.verifyVideo.addEventListener("loadedmetadata", () => {
      if (state.activeTab === "verify" && state.activeReport) {
        renderInteractiveTimeline();
        if (!el.overlayCanvas.hidden) renderVideoOverlay(state.activeReport);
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
      el.verifyBusyText.textContent = "正在调用本机 YuNet + GenD-CLIP + ArcFace ONNX 实时推理…";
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
