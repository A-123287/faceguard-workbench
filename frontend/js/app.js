/* 视界哨兵 FaceGuard v6 · 瓷韵光绘双分支交互工作台
   严格对齐仓库：https://github.com/FaceGuard-Lab/FaceGuard */
(function () {
  "use strict";

  const SUBTYPE_ZH = {
    IDENTITY_SWAP: "AI 身份替换冒用",
    EXPRESSION_MANIP: "面部表情 / 口型篡改",
    REENACTMENT: "面部驱动 / 表情篡改",
    FULL_AI_GENERATION: "全画面端到端 AI 生成",
    REAL: "未见篡改",
    UNKNOWN: "疑似生成篡改",
  };

  const STATE_STYLE = {
    TARGET_FORGERY_ALERT: { cls: "alert", card: "st-alert", color: "linear-gradient(90deg, #ef4444, #c92a2a)" },
    TARGET_REAL: { cls: "safe", card: "st-safe", color: "linear-gradient(90deg, #22c55e, #1b7f56)" },
    NON_TARGET_FORGERY: { cls: "warn", card: "st-warn", color: "linear-gradient(90deg, #f59e0b, #b4690e)" },
    UNRELATED_REAL: { cls: "muted", card: "", color: "#94a3b8" },
    LOW_QUALITY_SKIP: { cls: "muted", card: "", color: "#94a3b8" },
    LOW_QUALITY_REVIEW: { cls: "warn", card: "st-warn", color: "linear-gradient(90deg, #f59e0b, #b4690e)" },
  };

  function fmtSec(sec) {
    const s = Math.max(0, Number(sec) || 0);
    const m = Math.floor(s / 60);
    const rem = (s - m * 60).toFixed(1).padStart(4, "0");
    return `${String(m).padStart(2, "0")}:${rem}`;
  }

  function animateValue(node, endVal, formatter, durationMs = 420) {
    if (!node || !Number.isFinite(endVal)) return;
    const prev = Number(node.dataset.animVal);
    const startVal = Number.isFinite(prev) ? prev : 0;
    node.dataset.animVal = String(endVal);
    const t0 = performance.now();
    const tick = (now) => {
      const p = Math.min(1, (now - t0) / durationMs);
      const ease = 1 - Math.pow(1 - p, 3);
      node.textContent = formatter(startVal + (endVal - startVal) * ease);
      if (p < 1) requestAnimationFrame(tick);
      else node.textContent = formatter(endVal);
    };
    requestAnimationFrame(tick);
  }

  const state = {
    activeTab: "verify",
    operatingMode: "balanced_5pct",
    presets: [],
    activeCaseKey: "case_5_qwen",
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
    heroStageCard: $("heroStageCard"),
    verifyVideoShell: $("verifyVideoShell"),
    telemetryRibbon: $("telemetryRibbon"),
    metricVerdict: $("metricVerdict"),
    valVerdict: $("valVerdict"),
    valIntervals: $("valIntervals"),
    valFakeProb: $("valFakeProb"),
    valIdMatch: $("valIdMatch"),
    branchGlobalCard: $("branchGlobalCard"),
    branchGlobalVal: $("branchGlobalVal"),
    branchLocalCard: $("branchLocalCard"),
    branchLocalVal: $("branchLocalVal"),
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
    toastTimer = setTimeout(() => { el.toastStack.hidden = true; }, 2500);
  }

  function openLightbox(src) {
    if (!src) return;
    el.lightboxImg.src = src;
    el.lightbox.hidden = false;
  }

  // ---------------------------------------------------------------------------
  // Tab 1 Rendering (Focused Cinema Stage + Dual-Branch Alignment)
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

    // Trigger subtle reveal animation on hero stage
    el.heroStageCard.classList.remove("is-switching");
    void el.heroStageCard.offsetWidth;
    el.heroStageCard.classList.add("is-switching");

    const tracks = report.tracklets || [];
    const primary = tracks.find((t) => t.state === "TARGET_FORGERY_ALERT")
      || tracks.find((t) => t.state === "TARGET_REAL")
      || tracks[0]
      || null;

    const isFullAI = report.engine_kind === "defakerone2_full_ai" || report.engine_kind === "qwen2b_full_ai";
    const isLiveYuNet = report.engine_kind === "live_yunet_gend_arcface";

    el.modeStatusPill.textContent = isFullAI
      ? "DefakerOne2 全画面 + 人脸并行追踪"
      : isLiveYuNet
      ? "本机 ONNX 实时推理 · YuNet + GenD-CLIP"
      : report.has_ref
      ? "人脸分支 · 定向肖像维权"
      : "人脸分支 · 无参考照通用定位";
    el.modeStatusPill.classList.toggle("is-general", !report.has_ref && !isFullAI);

    // Dual-Branch Right Sidebar Beacons (aligned with FaceGuard-Lab/FaceGuard/src/pipeline.py)
    const db = report.dual_branch || {};
    const gb = db.global || { alert: isFullAI, label: isFullAI ? "全片 AI 高危 · 85.4%" : "非全片生成 · 实拍底片" };
    const lb = db.local || { alert: report.verdict_level === "alert", label: report.verdict_level === "alert" ? "检出局部篡改" : "未越界" };
    el.branchGlobalCard.className = `branch-chip ${gb.alert ? "is-alert" : "is-safe"}`;
    el.branchGlobalVal.textContent = gb.label;
    el.branchLocalCard.className = `branch-chip ${lb.alert ? "is-alert" : "is-safe"}`;
    el.branchLocalVal.textContent = lb.label;
    el.engineStatusText.textContent = state.operatingMode === "strict_1pct" ? "严格 1% FPR" : "均衡 5% FPR";

    // Unified High-Contrast Telemetry Ribbon & Video Glow Aura
    const lvl = report.verdict_level || "safe";
    el.verifyVideoShell.dataset.level = lvl;
    el.telemetryRibbon.dataset.level = lvl;
    el.metricVerdict.classList.remove("is-alert", "is-warn", "is-safe");
    el.metricVerdict.classList.add(`is-${lvl}`);

    if (lvl === "alert") {
      el.valVerdict.textContent = isFullAI ? "全片 AI 肖像侵权告警" : (report.has_ref ? "肖像侵权告警" : "检出 AI 局部换脸");
    } else if (lvl === "warn") {
      el.valVerdict.textContent = "非目标伪造 / 存疑";
    } else {
      el.valVerdict.textContent = report.has_ref ? "本人真实出镜 · 放行" : "当前档位核验安全";
    }

    const allIntervals = tracks.flatMap((t) => (t.intervals || []).map((iv) => ({ ...iv, track_id: t.track_id })));
    if (allIntervals.length === 1) {
      const iv = allIntervals[0];
      el.valIntervals.textContent = `${fmtSec(iv.t_start)}–${fmtSec(iv.t_end)}`;
    } else if (allIntervals.length > 1) {
      const sumD = allIntervals.reduce((a, b) => a + (b.duration || 0), 0);
      el.valIntervals.textContent = `${allIntervals.length} 段 · ${sumD.toFixed(1)}s`;
    } else {
      el.valIntervals.textContent = "无越界时段";
    }

    if (primary) {
      animateValue(el.valFakeProb, primary.track_fake_prob * 100, (v) => `${v.toFixed(1)}%`);
      if (report.has_ref) {
        animateValue(el.valIdMatch, primary.id_match_prob * 100, (v) => `${v.toFixed(1)}% (cos ${primary.id_cosine_mean.toFixed(2)})`);
      } else {
        el.valIdMatch.dataset.animVal = "";
        el.valIdMatch.textContent = "通用模式";
      }
    } else {
      el.valFakeProb.textContent = "—";
      el.valIdMatch.textContent = "—";
    }

    // Video player & Annotated / Source Toggle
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

    // Clean summary note inside Dual-Branch block
    el.headlineBanner.textContent = (report.headline_verdict || "").replace(/^[\u{26A0}\u{1F7E2}\u{1F7E0}\u{1F534}\u{26AA}\uFE0F\s]+/u, "");

    // Subtab 1: Luminous Interactive High-DPI Timeline Curve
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

    const hasCanvasOverlay = Boolean(
      (Array.isArray(report.live_boxes) && report.live_boxes.length > 0) ||
      Array.isArray(report.overlay_frames)
    );
    el.overlayCanvas.hidden = !hasCanvasOverlay;
    if (hasCanvasOverlay) requestAnimationFrame(() => renderVideoOverlay(report));

    // Subtab 2: Spatial Heatmap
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
      el.hmPeakCaption.textContent = `帧 #${primary.peak_frame_idx} · ${fmtSec(primary.peak_time_sec)} · ${primary.peak_prob.toFixed(3)}`;
    }

    // Right Block 2: Reference Portraits
    const targetName = report.has_ref ? (presetObj?.meta?.target || "自定义目标") : "无参考照 · 通用模式";
    el.refTargetLabel.textContent = targetName;
    if (report.has_ref && state.activeRefs.length > 0) {
      el.refGallery.innerHTML = state.activeRefs.map((url, idx) => `
        <div class="ref-thumb" data-zoom="${url}" title="点击查看大图">
          <img src="${url}" alt="受保护参考照 ${idx + 1}" />
        </div>
      `).join("");
      el.refGallery.querySelectorAll(".ref-thumb").forEach((box) => {
        box.addEventListener("click", () => openLightbox(box.dataset.zoom));
      });
    } else {
      el.refGallery.innerHTML = `<div class="ref-empty">通用无参考照模式 · 自动对画面全部人脸轨迹执行时序鉴伪与低清免判。</div>`;
    }

    // Right Block 3: Clickable Intervals
    el.intervalCount.textContent = `${allIntervals.length} 段`;
    if (!allIntervals.length) {
      el.intervalList.innerHTML = `<li class="seg-empty">核验通过 · 当前档位未检出越界篡改时段</li>`;
    } else {
      el.intervalList.innerHTML = allIntervals.map((iv) => `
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
          showToast(`已跳转至可疑时段 ${fmtSec(t)}`);
        });
      });
    }

    // Right Block 4: Concise Scannable Tracklets
    el.trackCount.textContent = `${tracks.length} 条`;
    el.trackList.innerHTML = tracks.map((t) => {
      const st = STATE_STYLE[t.state] || STATE_STYLE.UNRELATED_REAL;
      const cleanLabel = (t.state_label || t.state).replace(/^[\u{1F534}\u{1F7E2}\u{1F7E0}\u{26AA}\u{1F7E1}\uFE0F\s]+/u, "");
      const pct = Math.min(100, Math.max(4, t.track_fake_prob * 100));
      const detailStr = t.abstain_ratio >= 0.7
        ? `低清免判 ${(t.abstain_ratio * 100).toFixed(0)}%`
        : t.matched_frames_full
        ? `全片 ${t.matched_frames_full} 帧 · 峰值 cos ${t.id_cosine_max.toFixed(2)}`
        : report.has_ref
        ? `身份 ${(t.id_match_prob * 100).toFixed(0)}% (cos ${t.id_cosine_mean.toFixed(2)})`
        : (SUBTYPE_ZH[t.forgery_subtype] || "局部篡改");
      const title = t.person_name ? `#${t.track_id} ${t.person_name}` : `人物轨迹 #${t.track_id}`;
      return `
        <li class="track-card ${st.card}">
          <div class="track-top">
            <span class="track-id num">${title}</span>
            <span class="state-chip ${st.cls}">${cleanLabel}</span>
          </div>
          <div class="track-bar"><i style="width:${pct.toFixed(1)}%;--c:${st.color}"></i></div>
          <div class="track-foot">
            <span>${detailStr}</span>
            <strong class="num">${(t.track_fake_prob * 100).toFixed(1)}%</strong>
          </div>
        </li>
      `;
    }).join("");
  }

  // ---------------------------------------------------------------------------
  // Live YuNet ONNX Bounding-Box Overlay (for uploaded videos)
  // ---------------------------------------------------------------------------
  function renderVideoOverlay(report) {
    const canvas = el.overlayCanvas;
    if (!report || canvas.hidden || !Array.isArray(report.live_boxes) || !report.live_boxes.length) return;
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

    const badge = "YuNet + GenD-CLIP · 本机实时 ONNX";
    ctx.font = '600 12px "Microsoft YaHei", sans-serif';
    const bw = ctx.measureText(badge).width + 24;
    ctx.fillStyle = "rgba(15, 23, 42, 0.80)";
    ctx.beginPath(); ctx.roundRect(ox + 12, oy + 12, bw, 26, 7); ctx.fill();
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
        const bx = ox + nx * dw, by = oy + ny * dh, boxW = nw * dw, boxH = nh * dh;
        const col = roleColors[f.role] || "#94a3b8";
        ctx.strokeStyle = col;
        ctx.lineWidth = f.role === "other" ? 1.5 : 2.3;
        ctx.strokeRect(bx, by, boxW, boxH);
        if (f.role !== "other") {
          const cl = Math.min(16, boxW * 0.22, boxH * 0.22);
          ctx.lineWidth = 3.6;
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
          ctx.fillStyle = "#121a2b";
          ctx.fillText(f.label, lx + 10, ly + 15);
        }
      });
    }
    ctx.restore();
  }

  // ---------------------------------------------------------------------------
  // Luminous High-DPI Interactive Timeline Chart Engine
  // ---------------------------------------------------------------------------
  let stripePatternCache = null;
  function getAlertStripePattern(ctx) {
    if (stripePatternCache) return stripePatternCache;
    const pCanvas = document.createElement("canvas");
    pCanvas.width = 12; pCanvas.height = 12;
    const pctx = pCanvas.getContext("2d");
    pctx.fillStyle = "rgba(220, 38, 38, 0.085)";
    pctx.fillRect(0, 0, 12, 12);
    pctx.strokeStyle = "rgba(220, 38, 38, 0.14)";
    pctx.lineWidth = 1.2;
    pctx.beginPath();
    pctx.moveTo(-2, 14); pctx.lineTo(14, -2);
    pctx.stroke();
    stripePatternCache = ctx.createPattern(pCanvas, "repeat");
    return stripePatternCache;
  }

  function renderChartLegend(report) {
    if (!report) return;
    const chips = [];
    if (report.qwen_series) {
      const q = report.qwen_series;
      chips.push({ key: null, label: `DefakerOne2 全片 AI (${(q.full_ai_prob * 100).toFixed(1)}%)`, swatch: "line", col: "#dc2626" });
      chips.push({ key: "elon", label: "Elon Musk 相似度", swatch: "dot", col: "#2b47c9", on: state.chartToggles.elon });
      chips.push({ key: "jensen", label: "Jensen Huang 相似度", swatch: "dot", col: "#0ea5a4", on: state.chartToggles.jensen });
      chips.push({ key: null, label: "阈值 0.50", swatch: "dashed", col: "#b4690e" });
    } else if (Array.isArray(report.live_series)) {
      const thr = report.threshold || 0.5274;
      chips.push({ key: null, label: "GenD-CLIP 实时曲线", swatch: "line", col: "#dc2626" });
      chips.push({ key: "raw", label: "单帧原分", swatch: "dashed", col: "#8b98b0", on: state.chartToggles.raw });
      if (report.has_ref) {
        chips.push({ key: "idCos", label: "ArcFace 相似度", swatch: "dot", col: "#2b47c9", on: state.chartToggles.idCos });
      }
      chips.push({ key: null, label: `阈值 τ=${thr.toFixed(2)}`, swatch: "dashed", col: "#b4690e" });
    } else if (Array.isArray(report.chart_series)) {
      const thr = report.threshold || 0.5274;
      chips.push({ key: null, label: "BiGRU 时序校准主线", swatch: "line", col: "#dc2626" });
      chips.push({ key: "raw", label: "单帧旧基线 (Baseline 0)", swatch: "dashed", col: "#8b98b0", on: state.chartToggles.raw });
      chips.push({ key: null, label: "可疑篡改区间", swatch: "band", col: "rgba(220,38,38,0.16)" });
      chips.push({ key: null, label: `阈值 τ=${thr.toFixed(2)}`, swatch: "dashed", col: "#b4690e" });
    }

    el.chartLegend.innerHTML = chips.map((c) => {
      const swCls = c.swatch === "dashed" ? "is-dashed" : c.swatch === "band" ? "is-band" : c.swatch === "dot" ? "is-dot" : "";
      const toggleCls = c.key ? ` is-toggle${c.on === false ? " is-off" : ""}` : "";
      const attrs = c.key ? ` data-toggle="${c.key}" title="点击显隐曲线"` : "";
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

    const pad = { top: 20, right: 18, bottom: 26, left: 42 };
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

    // Clean Horizontal Gridlines & Y labels
    ctx.font = '600 11px "Cascadia Mono", "Consolas", monospace';
    ctx.textAlign = "right";
    [0, 0.25, 0.5, 0.75, 1.0].forEach((v) => {
      const y = yOf(v);
      ctx.strokeStyle = v === 0 ? "#d2dce9" : "#edf2f9";
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(pad.left, y); ctx.lineTo(pad.left + pw, y); ctx.stroke();
      if (v === 0 || v === 0.5 || v === 1.0) {
        ctx.fillStyle = "#7c889e";
        ctx.fillText(`${Math.round(v * 100)}%`, pad.left - 8, y + 3.5);
      }
    });

    // Vertical Time Gridlines & X Labels
    const xTicks = 5;
    ctx.textAlign = "center";
    for (let i = 0; i <= xTicks; i++) {
      const t = (duration * i) / xTicks;
      const x = xOf(t);
      if (i > 0 && i < xTicks) {
        ctx.strokeStyle = "#f1f5fb";
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(x, pad.top); ctx.lineTo(x, pad.top + ph); ctx.stroke();
      }
      ctx.fillStyle = "#7c889e";
      const lbl = duration >= 60 ? fmtSec(t) : `${t.toFixed(1)}s`;
      const lx = i === 0 ? Math.max(pad.left + 12, x) : i === xTicks ? Math.min(cw - 18, x) : x;
      ctx.fillText(lbl, lx, ch - 8);
    }

    const intervals = (report.tracklets || []).flatMap((tr) => tr.intervals || []);
    let liveOrbY = null;
    let liveOrbVal = null;
    let liveOrbColor = "#dc2626";

    if (isQwen) {
      const q = report.qwen_series;
      const yAi = yOf(q.full_ai_prob);
      const grad = ctx.createLinearGradient(0, yAi, 0, pad.top + ph);
      grad.addColorStop(0, "rgba(220, 38, 38, 0.16)");
      grad.addColorStop(1, "rgba(220, 38, 38, 0.01)");
      ctx.fillStyle = grad;
      ctx.fillRect(pad.left, yAi, pw, pad.top + ph - yAi);

      // Scene cut ticks
      (q.cuts || []).forEach((ct) => {
        const cx = xOf(ct);
        ctx.save(); ctx.setLineDash([2, 3]); ctx.strokeStyle = "rgba(148, 163, 184, 0.55)"; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(cx, pad.top); ctx.lineTo(cx, pad.top + ph); ctx.stroke();
        ctx.restore();
      });

      // Threshold 0.50
      const yThr = yOf(q.threshold || 0.50);
      ctx.save(); ctx.setLineDash([5, 4]); ctx.strokeStyle = "rgba(180, 105, 14, 0.78)"; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(pad.left, yThr); ctx.lineTo(pad.left + pw, yThr); ctx.stroke();
      ctx.restore();

      // DefakerOne2 Full-AI glowing line
      ctx.save();
      ctx.shadowColor = "rgba(220, 38, 38, 0.45)";
      ctx.shadowBlur = 10;
      ctx.strokeStyle = "#dc2626"; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(pad.left, yAi); ctx.lineTo(pad.left + pw, yAi); ctx.stroke();
      ctx.restore();

      const drawTrack = (pts, color, glow, shape) => {
        if (!pts || !pts.length) return;
        ctx.save();
        ctx.shadowColor = glow;
        ctx.shadowBlur = 7;
        ctx.strokeStyle = color; ctx.lineWidth = 2.0; ctx.lineJoin = "round";
        ctx.beginPath();
        let prevT = -99;
        pts.forEach((p) => {
          const x = xOf(p.t), y = yOf(p.cos);
          if (p.t - prevT > 0.45) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
          prevT = p.t;
        });
        ctx.stroke();
        ctx.restore();
        ctx.fillStyle = color;
        pts.forEach((p) => {
          const x = xOf(p.t), y = yOf(p.cos);
          if (shape === "square") ctx.fillRect(x - 2.3, y - 2.3, 4.6, 4.6);
          else { ctx.beginPath(); ctx.arc(x, y, 2.5, 0, Math.PI * 2); ctx.fill(); }
        });
      };

      if (state.chartToggles.elon) drawTrack(q.elon, "#2b47c9", "rgba(43, 71, 201, 0.35)", "circle");
      if (state.chartToggles.jensen) drawTrack(q.jensen, "#0ea5a4", "rgba(14, 165, 164, 0.35)", "square");

      // Riding orb tracks Elon cos when present, else full AI line
      const curElon = _nearestPoint(q.elon, curT);
      if (curElon && Math.abs(curElon.t - curT) <= 0.35) {
        liveOrbY = yOf(curElon.cos);
        liveOrbVal = `Elon cos ${curElon.cos.toFixed(2)}`;
        liveOrbColor = "#2b47c9";
      } else {
        liveOrbY = yAi;
        liveOrbVal = `AI ${(q.full_ai_prob * 100).toFixed(1)}%`;
        liveOrbColor = "#dc2626";
      }
    } else if (series.length > 1) {
      // Shaded forensic diagonal stripe alert intervals
      const pat = getAlertStripePattern(ctx);
      intervals.forEach((iv) => {
        const x1 = xOf(iv.t_start), x2 = xOf(iv.t_end);
        ctx.fillStyle = pat || "rgba(220, 38, 38, 0.11)";
        ctx.fillRect(x1, pad.top, Math.max(3, x2 - x1), ph);
        ctx.strokeStyle = "rgba(220, 38, 38, 0.38)";
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(x1, pad.top); ctx.lineTo(x1, pad.top + ph);
        ctx.moveTo(x2, pad.top); ctx.lineTo(x2, pad.top + ph);
        ctx.stroke();
      });

      // Threshold line
      const thr = report.threshold || 0.5274;
      const yThr = yOf(thr);
      ctx.save(); ctx.setLineDash([5, 4]); ctx.strokeStyle = "rgba(180, 105, 14, 0.80)"; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(pad.left, yThr); ctx.lineTo(pad.left + pw, yThr); ctx.stroke();
      ctx.restore();

      // Baseline 0 / Single-frame dashed slate curve
      if (state.chartToggles.raw) {
        ctx.save();
        ctx.setLineDash([4, 3]);
        ctx.strokeStyle = "rgba(130, 148, 174, 0.72)";
        ctx.lineWidth = 1.35;
        ctx.beginPath();
        series.forEach((pt, i) => {
          const x = xOf(pt.t), y = yOf(pt.raw ?? pt.smooth);
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        });
        ctx.stroke();
        ctx.restore();
      }

      // Optional Live ArcFace similarity curve
      if (isLive && report.has_ref && state.chartToggles.idCos) {
        const cosPts = series.filter((pt) => pt.id_cos !== null && pt.id_cos !== undefined);
        if (cosPts.length > 1) {
          ctx.save();
          ctx.shadowColor = "rgba(43, 71, 201, 0.35)"; ctx.shadowBlur = 6;
          ctx.strokeStyle = "#2b47c9"; ctx.lineWidth = 1.9;
          ctx.beginPath();
          cosPts.forEach((pt, i) => {
            const x = xOf(pt.t), y = yOf(Math.max(0, pt.id_cos));
            if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
          });
          ctx.stroke();
          ctx.restore();
        }
      }

      // Rich Crimson Gradient Fill under Main Curve
      const grad = ctx.createLinearGradient(0, pad.top, 0, pad.top + ph);
      grad.addColorStop(0, "rgba(220, 38, 38, 0.22)");
      grad.addColorStop(0.65, "rgba(220, 38, 38, 0.06)");
      grad.addColorStop(1, "rgba(220, 38, 38, 0.0)");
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

      // Luminous Multi-Layer Primary Smooth Curve
      ctx.save();
      ctx.shadowColor = "rgba(220, 38, 38, 0.45)";
      ctx.shadowBlur = 11;
      ctx.strokeStyle = "#dc2626";
      ctx.lineWidth = 2.8;
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      ctx.beginPath();
      series.forEach((pt, i) => {
        const x = xOf(pt.t), y = yOf(pt.smooth);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.stroke();
      ctx.restore();

      const curPt = _nearestPoint(series, curT);
      if (curPt) {
        liveOrbY = yOf(curPt.smooth);
        liveOrbVal = `${(curPt.smooth * 100).toFixed(1)}%`;
        liveOrbColor = curPt.smooth >= thr ? "#dc2626" : "#1b7f56";
      }
    }

    // Playhead Luminous Light-Beam + Pulsing Orb + Attached Live Readout Pill
    const px = xOf(curT);
    const beamGrad = ctx.createLinearGradient(px - 18, 0, px + 18, 0);
    beamGrad.addColorStop(0, "rgba(43, 71, 201, 0)");
    beamGrad.addColorStop(0.5, "rgba(43, 71, 201, 0.14)");
    beamGrad.addColorStop(1, "rgba(43, 71, 201, 0)");
    ctx.fillStyle = beamGrad;
    ctx.fillRect(px - 18, pad.top, 36, ph);

    ctx.strokeStyle = "#2b47c9";
    ctx.lineWidth = 1.9;
    ctx.beginPath(); ctx.moveTo(px, pad.top); ctx.lineTo(px, pad.top + ph); ctx.stroke();

    // Top diamond cap on playhead
    ctx.fillStyle = "#2b47c9";
    ctx.beginPath();
    ctx.moveTo(px - 5, pad.top - 1); ctx.lineTo(px + 5, pad.top - 1); ctx.lineTo(px, pad.top + 6);
    ctx.closePath(); ctx.fill();

    // Glowing Orb riding directly on the active curve!
    if (liveOrbY !== null) {
      const pulse = 0.5 + 0.5 * Math.sin(performance.now() / 220);
      ctx.save();
      ctx.fillStyle = liveOrbColor === "#dc2626" ? `rgba(239, 68, 68, ${0.18 + 0.16 * pulse})` : `rgba(43, 71, 201, ${0.18 + 0.14 * pulse})`;
      ctx.beginPath(); ctx.arc(px, liveOrbY, 9 + 3 * pulse, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.strokeStyle = liveOrbColor;
      ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.arc(px, liveOrbY, 4.6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

      // Tiny live value tag right beside the riding orb (only when user is not hovering tooltip)
      if (state.chartHoverX === null && liveOrbVal) {
        ctx.font = '700 11px "Cascadia Mono", "Consolas", monospace';
        const tw = ctx.measureText(liveOrbVal).width + 14;
        const tx = px + 12 + tw > cw - pad.right ? Math.max(pad.left + 4, px - tw - 12) : px + 12;
        const ty = Math.max(pad.top + 4, Math.min(pad.top + ph - 22, liveOrbY - 10));
        ctx.fillStyle = "rgba(18, 26, 43, 0.88)";
        ctx.beginPath(); ctx.roundRect(tx, ty, tw, 20, 6); ctx.fill();
        ctx.fillStyle = "#ffffff";
        ctx.textAlign = "left";
        ctx.fillText(liveOrbVal, tx + 7, ty + 13.5);
      }
      ctx.restore();
    }

    // Hover Crosshair + Floating Porcelain Glass Tooltip
    if (state.chartHoverX !== null && state.chartHoverX >= pad.left && state.chartHoverX <= pad.left + pw) {
      const ht = tOfX(state.chartHoverX);
      const hx = xOf(ht);
      ctx.save();
      ctx.setLineDash([3, 3]);
      ctx.strokeStyle = "rgba(18, 26, 43, 0.45)";
      ctx.lineWidth = 1.1;
      ctx.beginPath(); ctx.moveTo(hx, pad.top); ctx.lineTo(hx, pad.top + ph); ctx.stroke();
      ctx.restore();

      const rows = [];
      let inAlert = false;
      if (isQwen) {
        const q = report.qwen_series;
        inAlert = true;
        rows.push({ col: "#dc2626", lbl: "DefakerOne2 全片 AI", val: `${(q.full_ai_prob * 100).toFixed(1)}%` });
        const pe = _nearestPoint(q.elon, ht);
        if (pe && Math.abs(pe.t - ht) <= 0.35 && state.chartToggles.elon) {
          ctx.fillStyle = "#fff"; ctx.strokeStyle = "#2b47c9"; ctx.lineWidth = 2.2;
          ctx.beginPath(); ctx.arc(xOf(pe.t), yOf(pe.cos), 4.6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          rows.push({ col: "#2b47c9", lbl: "Elon Musk cos", val: pe.cos.toFixed(3) });
        }
        const pj = _nearestPoint(q.jensen, ht);
        if (pj && Math.abs(pj.t - ht) <= 0.35 && state.chartToggles.jensen) {
          ctx.fillStyle = "#fff"; ctx.strokeStyle = "#0ea5a4"; ctx.lineWidth = 2.2;
          ctx.beginPath(); ctx.arc(xOf(pj.t), yOf(pj.cos), 4.6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          rows.push({ col: "#0ea5a4", lbl: "Jensen Huang cos", val: pj.cos.toFixed(3) });
        }
        if (rows.length === 1) rows.push({ col: "#8c98ae", lbl: "当前帧名人匹配", val: "未入镜 / 侧脸" });
      } else if (series.length > 0) {
        const pt = _nearestPoint(series, ht);
        if (pt) {
          const thr = report.threshold || 0.5274;
          inAlert = intervals.some((iv) => ht >= iv.t_start - 0.05 && ht <= iv.t_end + 0.05) || pt.smooth >= thr;
          ctx.fillStyle = "#fff"; ctx.strokeStyle = "#dc2626"; ctx.lineWidth = 2.4;
          ctx.beginPath(); ctx.arc(xOf(pt.t), yOf(pt.smooth), 5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          rows.push({ col: "#dc2626", lbl: isLive ? "GenD-CLIP 实时分" : "BiGRU 时序校准", val: `${(pt.smooth * 100).toFixed(1)}%` });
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
      const ttW = el.chartTooltip.offsetWidth || 184;
      const tx = hx + 16 + ttW > cw - 8 ? Math.max(8, hx - ttW - 16) : hx + 16;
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
    const list = q ? state.galleryItems.filter((it) => it.name.toLowerCase().includes(q)) : state.galleryItems;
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
    el.attrMetaNote.textContent = "正在运行 YuNet + ArcFace ONNX 1:N 检索…";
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
      showToast("1:N 人物库换脸溯源检索完成");
    } catch (e) {
      el.attrMetaNote.textContent = "检索失败";
      showToast(`溯源失败：${e.message}`);
    }
  }

  async function runUploadedAttribution(file) {
    el.attrMetaNote.textContent = "正在提取 5 点对齐特征并检索…";
    const fd = new FormData();
    fd.append("file", file);
    fd.append("operating_mode", state.operatingMode);
    try {
      const res = await fetch("/api/attribute", { method: "POST", body: fd });
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      renderAttributionResult(data);
      state.attrLoaded = true;
      showToast(`已完成 ${file.name} 的 1:N 溯源`);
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
      el.attrPlaceholder.innerHTML = `<p>已完成单张截图的 <strong>YuNet + GenD-CLIP + ArcFace</strong> 实时 1:N 溯源检索。</p>`;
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
    el.attrMetaNote.textContent = `轨迹 #${trk.track_id} · 时段 ${ivs}`;

    el.attrMatchList.innerHTML = (trk.top_matches || []).map((m, idx) => {
      const isTop1 = idx === 0;
      const pct = Math.min(100, Math.max(5, m.id_match_prob * 100));
      return `
        <div class="match-card${isTop1 ? " is-top1" : ""}">
          <img class="match-avatar" src="${m.thumb_url}" alt="${m.person_name}" data-zoom="${m.thumb_url}" />
          <div class="match-info">
            <div class="match-head">
              <span class="rank-badge">Top-${idx + 1}${isTop1 ? " · 疑似被冒用" : ""}</span>
              <span class="match-name">${m.person_name}</span>
            </div>
            <div class="match-sub num">ArcFace 峰值 cos ${m.cosine_max.toFixed(4)} · 均值 ${m.cosine_mean.toFixed(4)} · 时段 ${ivs}</div>
            <div class="match-bar"><i data-w="${pct.toFixed(1)}" style="width:0%"></i></div>
          </div>
          <div class="match-score">
            <strong class="num">${(m.id_match_prob * 100).toFixed(1)}%</strong>
            <small>匹配度</small>
          </div>
        </div>
      `;
    }).join("");

    // Smooth animated score bar entrance
    requestAnimationFrame(() => {
      el.attrMatchList.querySelectorAll(".match-bar i").forEach((bar) => {
        bar.style.width = `${bar.dataset.w}%`;
      });
    });

    el.attrMatchList.querySelectorAll(".match-avatar").forEach((img) => {
      img.addEventListener("click", () => openLightbox(img.dataset.zoom));
    });
  }

  // ---------------------------------------------------------------------------
  // Event Binding
  // ---------------------------------------------------------------------------
  function bindEvents() {
    el.brandLink.addEventListener("click", (e) => { e.preventDefault(); switchMainTab("verify"); });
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
      if (tab === "attribute" && !state.attrLoaded) runPresetAttribution("case_4");
      if (tab === "verify") requestAnimationFrame(() => renderInteractiveTimeline());
    }

    // Operating Mode Switch
    el.modeSwitch.querySelectorAll("button").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.operatingMode = btn.dataset.mode;
        el.modeSwitch.querySelectorAll("button").forEach((b) => b.classList.toggle("is-active", b === btn));
        if (!state.isLiveReport) selectPresetCase(state.activeCaseKey);
        if (state.activeTab === "attribute" && state.attrLoaded) runPresetAttribution("case_4");
        showToast(state.operatingMode === "strict_1pct" ? "已切至严格 1% FPR 档位（更严控误报）" : "已切至均衡 5% FPR 档位（兼顾召回）");
      });
    });

    // Annotated / Source Video Toggle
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

    // Evidence Sub-Tabs
    el.evidenceSubTabs.querySelectorAll("button").forEach((btn) => {
      btn.addEventListener("click", () => {
        const k = btn.dataset.subtab;
        el.evidenceSubTabs.querySelectorAll("button").forEach((b) => b.classList.toggle("is-active", b === btn));
        el.subtabTimeline.hidden = k !== "timeline";
        el.subtabHeatmap.hidden = k !== "heatmap";
        el.subtabArch.hidden = k !== "arch";
        el.subTabHint.textContent = k === "timeline"
          ? "悬停读数 · 点击曲线秒级跳帧"
          : k === "heatmap"
          ? "拖动滑块对比 GenD-CLIP 聚焦区"
          : "数据来源：FaceGuard-Lab/FaceGuard 实测报告";
        if (k === "timeline") requestAnimationFrame(() => renderInteractiveTimeline());
      });
    });

    // Interactive Chart Hover + Click/Drag Scrubbing
    const seekFromChartClientX = (clientX) => {
      if (!state.chartGeom) return;
      const rect = el.chartStage.getBoundingClientRect();
      const x = clientX - rect.left;
      el.verifyVideo.currentTime = state.chartGeom.tOfX(x);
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
      if (state.chartDragging) seekFromChartClientX(e.clientX);
      else renderInteractiveTimeline();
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

    // Heatmap Blend & Lightbox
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

    // Video <-> Playhead, Scan Beam & Overlay Sync
    el.verifyVideo.addEventListener("play", () => {
      el.verifyVideoShell.classList.add("is-playing");
      startPlayheadLoop();
    });
    el.verifyVideo.addEventListener("pause", () => el.verifyVideoShell.classList.remove("is-playing"));
    el.verifyVideo.addEventListener("ended", () => el.verifyVideoShell.classList.remove("is-playing"));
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
          showToast("已在新标签打开完整 HTML 报告");
        } else if (fmt === "md" && r.report_md_url) {
          triggerDownload(r.report_md_url, `${state.activeCaseKey}_report.md`);
          showToast("已下载 Markdown 核验报告");
        } else {
          const blob = new Blob([JSON.stringify(r, null, 2)], { type: "application/json;charset=utf-8" });
          const url = URL.createObjectURL(blob);
          triggerDownload(url, `faceguard_${state.activeCaseKey}_${state.operatingMode}.json`);
          setTimeout(() => URL.revokeObjectURL(url), 1000);
          showToast("已导出 JSON 核验数据");
        }
      });
    });

    function triggerDownload(href, filename) {
      const a = document.createElement("a");
      a.href = href; a.download = filename; a.click();
    }

    // Modals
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
      el.liveRefLabel.textContent = fs.length ? `已选 ${fs.length} 张参考照` : "可选：上传 1–3 张受保护人物参考照";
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

  async function init() {
    bindEvents();
    try {
      const [presetsRes] = await Promise.all([
        fetch("/api/presets").then((r) => r.json()),
        loadGallery(false),
      ]);
      state.presets = presetsRes.cases || [];
      if (state.presets.length) {
        selectPresetCase(state.presets[0].key);
      }
    } catch {
      showToast("无法连接到本地服务，请确认 server.py 正在运行");
    }
  }

  init();
})();
