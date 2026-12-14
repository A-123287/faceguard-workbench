/* FaceGuard Studio Edition — Pure 4-Pillar Forensics + Kinetic Motion Engine */
(function () {
  "use strict";

  const STATE_STYLE = {
    TARGET_FORGERY_ALERT: { cls: "alert", color: "#e12d39" },
    TARGET_REAL: { cls: "safe", color: "#16804d" },
    NON_TARGET_FORGERY: { cls: "warn", color: "#c26d0a" },
    UNRELATED_REAL: { cls: "muted", color: "#9aa0aa" },
    LOW_QUALITY_SKIP: { cls: "muted", color: "#9aa0aa" },
    LOW_QUALITY_REVIEW: { cls: "warn", color: "#c26d0a" },
  };

  function fmtSec(sec) {
    const s = Math.max(0, Number(sec) || 0);
    const m = Math.floor(s / 60);
    const rem = (s - m * 60).toFixed(1).padStart(4, "0");
    return `${String(m).padStart(2, "0")}:${rem}`;
  }

  function animateNumber(node, target, fmt, duration = 520) {
    if (!node || !Number.isFinite(target)) return;
    const prev = Number(node.dataset.animVal);
    const from = Number.isFinite(prev) ? prev : 0;
    node.dataset.animVal = String(target);
    const t0 = performance.now();
    const step = (now) => {
      const p = Math.min(1, (now - t0) / duration);
      const e = 1 - Math.pow(1 - p, 3);
      node.textContent = fmt(from + (target - from) * e);
      if (p < 1) requestAnimationFrame(step);
      else node.textContent = fmt(target);
    };
    requestAnimationFrame(step);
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
    curveProgress: 1.0,
    curveAnimId: null,
    rafId: null,
  };

  const $ = (id) => document.getElementById(id);
  const el = {
    brandLink: $("brandLink"),
    mainTabs: $("mainTabs"),
    mainTabGlider: $("mainTabGlider"),
    caseSwitcherWrap: $("caseSwitcherWrap"),
    casePills: $("casePills"),
    caseGlider: $("caseGlider"),
    modeSwitch: $("modeSwitch"),
    btnOpenVerifyModal: $("btnOpenVerifyModal"),
    exportMenuWrap: $("exportMenuWrap"),
    btnExportMenu: $("btnExportMenu"),
    exportMenuPop: $("exportMenuPop"),
    panelVerify: $("panelVerify"),
    panelAttribute: $("panelAttribute"),
    verifyVideoShell: $("verifyVideoShell"),
    bioScanSweep: $("bioScanSweep"),
    metricVerdict: $("metricVerdict"),
    valVerdict: $("valVerdict"),
    verifyVideo: $("verifyVideo"),
    overlayCanvas: $("overlayCanvas"),
    videoSourceToggle: $("videoSourceToggle"),
    verifyBusyOverlay: $("verifyBusyOverlay"),
    verifyBusyText: $("verifyBusyText"),
    evidenceSubTabs: $("evidenceSubTabs"),
    subtabTimeline: $("subtabTimeline"),
    subtabHeatmap: $("subtabHeatmap"),
    chartLegend: $("chartLegend"),
    liveFrameMeter: $("liveFrameMeter"),
    signalBars: $("signalBars"),
    liveFrameProb: $("liveFrameProb"),
    chartTimeBadge: $("chartTimeBadge"),
    chartStage: $("chartStage"),
    liveTimelineCanvas: $("liveTimelineCanvas"),
    chartTooltip: $("chartTooltip"),
    timelineImgBox: $("timelineImgBox"),
    timelineImg: $("timelineImg"),
    hmOriginalImg: $("hmOriginalImg"),
    hmBlendBase: $("hmBlendBase"),
    hmOverlayImg: $("hmOverlayImg"),
    hmPeakCaption: $("hmPeakCaption"),
    hmAlphaSlider: $("hmAlphaSlider"),
    hmAlphaVal: $("hmAlphaVal"),
    globalGauge: $("globalGauge"),
    globalGaugeArc: $("globalGaugeArc"),
    valGlobalProb: $("valGlobalProb"),
    branchGlobalVal: $("branchGlobalVal"),
    branchGlobalDesc: $("branchGlobalDesc"),
    refGallery: $("refGallery"),
    refTargetLabel: $("refTargetLabel"),
    valIdMatch: $("valIdMatch"),
    valIdCos: $("valIdCos"),
    intervalCount: $("intervalCount"),
    intervalList: $("intervalList"),
    valFakeProb: $("valFakeProb"),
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
    toastTimer = setTimeout(() => { el.toastStack.hidden = true; }, 2200);
  }

  function openLightbox(src) {
    if (!src) return;
    el.lightboxImg.src = src;
    el.lightbox.hidden = false;
  }

  // Spring-Physics Sliding Gliders
  function moveGlider(container, glider, activeSelector) {
    if (!container || !glider) return;
    const active = container.querySelector(activeSelector);
    if (!active) { glider.style.opacity = "0"; return; }
    glider.style.opacity = "1";
    glider.style.width = `${active.offsetWidth}px`;
    glider.style.transform = `translate3d(${active.offsetLeft - 3}px, 0, 0)`;
  }

  function triggerBioScan() {
    el.bioScanSweep.classList.remove("is-sweeping");
    void el.bioScanSweep.offsetWidth;
    el.bioScanSweep.classList.add("is-sweeping");
  }

  function triggerCardEntrance() {
    document.querySelectorAll(".rail-column .pillar-card").forEach((c) => {
      c.classList.remove("is-entering");
      void c.offsetWidth;
      c.classList.add("is-entering");
    });
  }

  // Progressive Left-to-Right Curve Draw Animation (640ms cubic ease-out)
  function startCurveReveal() {
    if (state.curveAnimId) cancelAnimationFrame(state.curveAnimId);
    state.curveProgress = 0.02;
    const t0 = performance.now();
    const dur = 640;
    const tick = (now) => {
      const p = Math.min(1, (now - t0) / dur);
      state.curveProgress = 1 - Math.pow(1 - p, 3);
      renderInteractiveTimeline();
      if (p < 1) state.curveAnimId = requestAnimationFrame(tick);
      else state.curveAnimId = null;
    };
    state.curveAnimId = requestAnimationFrame(tick);
  }

  // Update Live 5-Bar Signal Equalizer
  function updateSignalMeter(prob, isHot) {
    el.liveFrameMeter.classList.toggle("is-hot", Boolean(isHot));
    el.liveFrameProb.textContent = Number.isFinite(prob) ? `${(prob * 100).toFixed(1)}%` : "—";
    const bars = el.signalBars.querySelectorAll("i");
    const phase = performance.now() / 160;
    const base = Math.max(0.14, Math.min(1.0, Number.isFinite(prob) ? prob : 0.14));
    bars.forEach((bar, i) => {
      const wave = 0.78 + 0.22 * Math.sin(phase + i * 1.15);
      const h = Math.max(16, Math.min(100, Math.round(base * 100 * wave)));
      bar.style.height = `${h}%`;
    });
  }

  // ---------------------------------------------------------------------------
  // Tab 1 Rendering — The 4 Pillars Only
  // ---------------------------------------------------------------------------
  const SHORT_PILL_LABELS = {
    case_5_qwen: "全片 AI 恶搞",
    case_2: "42s 局部定位",
    case_1: "多人消误报",
    case_3: "FaceShifter",
    case_4: "Celeb-DF",
  };

  function renderCasePills() {
    const btns = state.presets.map((c, idx) => `
      <button type="button" class="case-pill${!state.isLiveReport && c.key === state.activeCaseKey ? " is-active" : ""}" data-case="${c.key}">
        <span class="pill-idx">0${idx + 1}</span>
        <span>${SHORT_PILL_LABELS[c.key] || c.short_title}</span>
      </button>
    `).join("");
    el.casePills.innerHTML = `<span class="case-glider" id="caseGlider" aria-hidden="true"></span>${btns}`;
    el.caseGlider = $("caseGlider");
    el.casePills.querySelectorAll(".case-pill").forEach((btn) => {
      btn.addEventListener("click", () => selectPresetCase(btn.dataset.case));
    });
    requestAnimationFrame(() => moveGlider(el.casePills, el.caseGlider, ".case-pill.is-active"));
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
    triggerBioScan();
    triggerCardEntrance();

    const tracks = report.tracklets || [];
    const primary = tracks.find((t) => t.state === "TARGET_FORGERY_ALERT")
      || tracks.find((t) => t.state === "TARGET_REAL")
      || tracks[0]
      || null;

    const isFullAI = report.engine_kind === "defakerone2_full_ai" || report.engine_kind === "qwen2b_full_ai";
    const lvl = report.verdict_level || "safe";

    // Video Top HUD Verdict Pill
    el.verifyVideoShell.dataset.level = lvl;
    el.metricVerdict.dataset.level = lvl;
    if (lvl === "alert") {
      el.valVerdict.textContent = isFullAI ? "全片 AI 肖像侵权" : (report.has_ref ? "检出肖像侵权" : "检出局部换脸");
    } else if (lvl === "warn") {
      el.valVerdict.textContent = "非目标伪造 · 已隔离";
    } else {
      el.valVerdict.textContent = report.has_ref ? "核验通过 · 本人出镜" : "当前档位核验安全";
    }

    // Video Player Source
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

    // ---- PILLAR 01 (Right Card 1): WHOLE-VIDEO AI PROBABILITY (Animated Radial Gauge) ----
    const db = report.dual_branch || {};
    const gb = db.global || {};
    const CIRC = 226.19;
    if (gb.score !== null && gb.score !== undefined) {
      const pct = Math.max(0, Math.min(1, Number(gb.score)));
      el.globalGauge.dataset.level = gb.alert ? "alert" : "safe";
      el.globalGaugeArc.style.strokeDashoffset = String(CIRC * (1 - pct));
      animateNumber(el.valGlobalProb, pct * 100, (v) => `${v.toFixed(1)}%`);
      el.branchGlobalVal.textContent = gb.alert ? "全片 AI 生成高危" : "全片正常";
      el.branchGlobalVal.className = `gauge-status ${gb.alert ? "is-alert" : "is-safe"}`;
      el.branchGlobalDesc.textContent = "超过 50% 阈值，已同步启动人脸追踪";
    } else {
      // Real-footage local face-swap case: low global AI score (non-full-AI)
      const visualLow = 0.08;
      el.globalGauge.dataset.level = "safe";
      el.globalGaugeArc.style.strokeDashoffset = String(CIRC * (1 - visualLow));
      el.valGlobalProb.dataset.animVal = "";
      el.valGlobalProb.textContent = "实拍";
      el.branchGlobalVal.textContent = "非全片生成底片";
      el.branchGlobalVal.className = "gauge-status is-safe";
      el.branchGlobalDesc.textContent = "局部篡改由人脸时序分支精准定位";
    }

    // ---- PILLAR 02 (Right Card 2): FACE IDENTITY MATCH ----
    if (report.has_ref && state.activeRefs.length > 0) {
      el.refGallery.innerHTML = state.activeRefs.slice(0, 2).map((url, idx) => `
        <div class="ref-thumb" data-zoom="${url}" title="点击查看大图">
          <img src="${url}" alt="目标参考照 ${idx + 1}" />
        </div>
      `).join("");
      el.refGallery.querySelectorAll(".ref-thumb").forEach((box) => {
        box.addEventListener("click", () => openLightbox(box.dataset.zoom));
      });
      el.refTargetLabel.textContent = presetObj?.meta?.target || "目标人物";
      if (primary) {
        animateNumber(el.valIdMatch, primary.id_match_prob * 100, (v) => `${v.toFixed(1)}%`);
        el.valIdCos.textContent = `ArcFace 均值 cos ${primary.id_cosine_mean.toFixed(2)} · 峰值 ${primary.id_cosine_max.toFixed(2)}`;
      }
    } else {
      el.refGallery.innerHTML = `
        <div class="ref-generic-orb" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="12" cy="8" r="4"/><path d="M5 20a7 7 0 0 1 14 0"/></svg>
        </div>
      `;
      el.refTargetLabel.textContent = "无参考照 · 通用多脸";
      el.valIdMatch.dataset.animVal = "";
      el.valIdMatch.textContent = "全员检测";
      el.valIdCos.textContent = "自动对画面所有人脸执行真伪定位";
    }

    // ---- PILLAR 03 (Right Card 3): FAKE TIME INTERVALS ----
    const allIntervals = tracks.flatMap((t) => (t.intervals || []).map((iv) => ({ ...iv, track_id: t.track_id })));
    el.intervalCount.textContent = `${allIntervals.length} 段`;
    if (!allIntervals.length) {
      el.intervalList.innerHTML = `<li class="seg-empty">当前档位未检出越界假脸时段</li>`;
    } else {
      el.intervalList.innerHTML = allIntervals.map((iv) => `
        <li>
          <button type="button" class="seg-item" data-seek="${iv.t_start}">
            <span class="seg-left">
              <span class="seg-play"><svg viewBox="0 0 24 24" width="11" height="11" fill="currentColor"><path d="M8 5v14l11-7z"/></svg></span>
              <span class="seg-main">
                <span class="seg-time num">${fmtSec(iv.t_start)} — ${fmtSec(iv.t_end)}</span>
                <span class="seg-sub">持续 ${iv.duration.toFixed(1)}s · 点击跳转</span>
              </span>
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
        });
      });
    }

    // ---- PILLAR 04 (Right Card 4): PER-PERSON TRACK PEAK ----
    if (primary) {
      animateNumber(el.valFakeProb, primary.track_fake_prob * 100, (v) => `峰值 ${v.toFixed(1)}%`);
    } else {
      el.valFakeProb.textContent = "—";
    }
    el.trackList.innerHTML = tracks.map((t) => {
      const st = STATE_STYLE[t.state] || STATE_STYLE.UNRELATED_REAL;
      const cleanLabel = (t.state_label || t.state).replace(/^[\u{1F534}\u{1F7E2}\u{1F7E0}\u{26AA}\u{1F7E1}\uFE0F\s]+/u, "");
      const pct = Math.min(100, Math.max(4, t.track_fake_prob * 100));
      const name = t.person_name ? `#${t.track_id} ${t.person_name}` : `轨迹 #${t.track_id}`;
      return `
        <li class="track-row">
          <div class="track-top">
            <span class="track-id num">${name}</span>
            <span class="state-chip ${st.cls}">${cleanLabel} · ${(t.track_fake_prob * 100).toFixed(0)}%</span>
          </div>
          <div class="track-bar"><i data-w="${pct.toFixed(1)}" style="width:0%;--c:${st.color}"></i></div>
        </li>
      `;
    }).join("");
    requestAnimationFrame(() => {
      el.trackList.querySelectorAll(".track-bar i").forEach((bar) => { bar.style.width = `${bar.dataset.w}%`; });
    });

    // ---- PILLAR 03 MAIN STAGE: PER-FRAME CURVE + PROGRESSIVE DRAW ANIMATION ----
    const hasInteractiveData = Boolean(
      (Array.isArray(report.chart_series) && report.chart_series.length > 1) ||
      report.qwen_series ||
      (Array.isArray(report.live_series) && report.live_series.length > 0)
    );
    state.chartHoverX = null;
    el.chartTooltip.hidden = true;
    if (hasInteractiveData) {
      el.chartStage.hidden = false;
      el.timelineImgBox.hidden = true;
      renderChartLegend(report);
      startCurveReveal();
    } else if (report.timeline_url) {
      el.chartStage.hidden = true;
      el.timelineImgBox.hidden = false;
      el.timelineImg.src = report.timeline_url;
    }

    // Live YuNet Overlay Canvas (only for live uploaded videos)
    const hasCanvasOverlay = Boolean(Array.isArray(report.live_boxes) && report.live_boxes.length > 0);
    el.overlayCanvas.hidden = !hasCanvasOverlay;
    if (hasCanvasOverlay) requestAnimationFrame(() => renderVideoOverlay(report));

    // Heatmap Subtab assets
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
      el.hmPeakCaption.textContent = `${fmtSec(primary.peak_time_sec)} · ${primary.peak_prob.toFixed(3)}`;
    }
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
      canvas.width = Math.floor(cw * dpr); canvas.height = Math.floor(ch * dpr);
    }
    const ctx = canvas.getContext("2d");
    ctx.save(); ctx.scale(dpr, dpr); ctx.clearRect(0, 0, cw, ch);
    const vw = el.verifyVideo.videoWidth || 1280, vh = el.verifyVideo.videoHeight || 720;
    const scale = Math.min(cw / vw, ch / vh);
    const dw = vw * scale, dh = vh * scale;
    const ox = (cw - dw) / 2, oy = (ch - dh) / 2;
    const curT = el.verifyVideo.currentTime || 0;

    let best = report.live_boxes[0], bestDiff = 999;
    for (const fr of report.live_boxes) {
      const d = Math.abs(fr.t - curT);
      if (d < bestDiff) { bestDiff = d; best = fr; }
    }
    if (best && bestDiff <= 1.2 && Array.isArray(best.faces)) {
      const cols = { alert: "#e12d39", warn: "#c26d0a", safe: "#16804d", other: "#9aa0aa" };
      best.faces.forEach((f) => {
        const [nx, ny, nw, nh] = f.bbox;
        const bx = ox + nx * dw, by = oy + ny * dh, boxW = nw * dw, boxH = nh * dh;
        const col = cols[f.role] || "#9aa0aa";
        ctx.strokeStyle = col; ctx.lineWidth = f.role === "other" ? 1.5 : 2.3;
        ctx.strokeRect(bx, by, boxW, boxH);
        if (f.label) {
          ctx.font = '600 11.5px "Inter", "Microsoft YaHei", sans-serif';
          const tw = ctx.measureText(f.label).width + 16;
          const lx = Math.max(ox + 6, Math.min(bx, ox + dw - tw - 6));
          const ly = by - 26 > oy + 46 ? by - 26 : Math.min(oy + dh - 26, by + boxH + 6);
          ctx.fillStyle = "rgba(17, 19, 23, 0.88)";
          ctx.beginPath(); ctx.roundRect(lx, ly, tw, 22, 6); ctx.fill();
          ctx.fillStyle = "#ffffff";
          ctx.fillText(f.label, lx + 8, ly + 15);
        }
      });
    }
    ctx.restore();
  }

  // ---------------------------------------------------------------------------
  // Museum-Grade Progressive Interactive Curve Engine
  // ---------------------------------------------------------------------------
  function renderChartLegend(report) {
    if (!report) return;
    const chips = [];
    if (report.qwen_series) {
      const q = report.qwen_series;
      chips.push({ key: null, label: `整片 AI ${(q.full_ai_prob * 100).toFixed(1)}%`, swatch: "line", col: "#e12d39" });
      chips.push({ key: "elon", label: "Elon Musk", swatch: "dot", col: "#111317", on: state.chartToggles.elon });
      chips.push({ key: "jensen", label: "Jensen Huang", swatch: "dot", col: "#16804d", on: state.chartToggles.jensen });
    } else if (Array.isArray(report.live_series)) {
      chips.push({ key: null, label: "逐帧假脸概率", swatch: "line", col: "#e12d39" });
      chips.push({ key: "raw", label: "原始得分", swatch: "dashed", col: "#9aa0aa", on: state.chartToggles.raw });
      if (report.has_ref) chips.push({ key: "idCos", label: "身份相似度", swatch: "dot", col: "#111317", on: state.chartToggles.idCos });
    } else if (Array.isArray(report.chart_series)) {
      chips.push({ key: null, label: "FaceGuard 时序曲线", swatch: "line", col: "#e12d39" });
      chips.push({ key: "raw", label: "单帧基线", swatch: "dashed", col: "#9aa0aa", on: state.chartToggles.raw });
      chips.push({ key: null, label: "假的时间段", swatch: "band", col: "rgba(225,45,57,0.16)" });
    }

    el.chartLegend.innerHTML = chips.map((c) => {
      const swCls = c.swatch === "dashed" ? "is-dashed" : c.swatch === "band" ? "is-band" : c.swatch === "dot" ? "is-dot" : "";
      const toggleCls = c.key ? ` is-toggle${c.on === false ? " is-off" : ""}` : "";
      const attrs = c.key ? ` data-toggle="${c.key}"` : "";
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
    if (!report || el.chartStage.hidden || el.subtabTimeline.hidden) return;
    const rect = el.chartStage.getBoundingClientRect();
    if (rect.width < 40 || rect.height < 40) return;

    const dpr = window.devicePixelRatio || 1;
    const cw = Math.floor(rect.width), ch = Math.floor(rect.height);
    if (canvas.width !== Math.floor(cw * dpr) || canvas.height !== Math.floor(ch * dpr)) {
      canvas.width = Math.floor(cw * dpr); canvas.height = Math.floor(ch * dpr);
    }
    const ctx = canvas.getContext("2d");
    ctx.save(); ctx.scale(dpr, dpr); ctx.clearRect(0, 0, cw, ch);

    const pad = { top: 18, right: 16, bottom: 28, left: 40 };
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

    // Clean Swiss Hairline Grid & Labels
    ctx.font = '600 10.5px "SF Mono", "Cascadia Mono", Consolas, monospace';
    ctx.textAlign = "right";
    [0, 0.5, 1.0].forEach((v) => {
      const y = yOf(v);
      ctx.strokeStyle = v === 0 ? "#dcdcd6" : "#efefeb";
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(pad.left, y); ctx.lineTo(pad.left + pw, y); ctx.stroke();
      ctx.fillStyle = "#9499a3";
      ctx.fillText(`${Math.round(v * 100)}%`, pad.left - 8, y + 3.5);
    });

    ctx.textAlign = "center";
    for (let i = 0; i <= 5; i++) {
      const t = (duration * i) / 5;
      const x = xOf(t);
      ctx.fillStyle = "#9499a3";
      const lbl = `${t.toFixed(1)}s`;
      const lx = i === 0 ? Math.max(pad.left + 12, x) : i === 5 ? Math.min(cw - 18, x) : x;
      ctx.fillText(lbl, lx, ch - 8);
    }

    const intervals = (report.tracklets || []).flatMap((tr) => tr.intervals || []);
    const clipW = pad.left + pw * state.curveProgress;
    let liveProb = 0;
    let liveHot = false;
    let liveOrbY = null;
    let liveOrbColor = "#e12d39";

    // Progressive Reveal Clipping Region
    ctx.save();
    ctx.beginPath();
    ctx.rect(pad.left, 0, Math.max(2, clipW - pad.left + 4), ch);
    ctx.clip();

    if (isQwen) {
      const q = report.qwen_series;
      const yAi = yOf(q.full_ai_prob);
      const grad = ctx.createLinearGradient(0, yAi, 0, pad.top + ph);
      grad.addColorStop(0, "rgba(225, 45, 57, 0.13)");
      grad.addColorStop(1, "rgba(225, 45, 57, 0.0)");
      ctx.fillStyle = grad;
      ctx.fillRect(pad.left, yAi, pw, pad.top + ph - yAi);

      // Threshold 0.50
      const yThr = yOf(0.50);
      ctx.save(); ctx.setLineDash([4, 4]); ctx.strokeStyle = "rgba(17, 19, 23, 0.22)"; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(pad.left, yThr); ctx.lineTo(pad.left + pw, yThr); ctx.stroke();
      ctx.restore();

      // Whole-video AI vermilion line
      ctx.strokeStyle = "#e12d39"; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(pad.left, yAi); ctx.lineTo(pad.left + pw, yAi); ctx.stroke();

      const drawTrack = (pts, color) => {
        if (!pts || !pts.length) return;
        ctx.strokeStyle = color; ctx.lineWidth = 2.0; ctx.lineJoin = "round";
        ctx.beginPath();
        let prevT = -99;
        pts.forEach((p) => {
          const x = xOf(p.t), y = yOf(p.cos);
          if (p.t - prevT > 0.45) ctx.moveTo(x, y); else ctx.lineTo(x, y);
          prevT = p.t;
        });
        ctx.stroke();
        ctx.fillStyle = color;
        pts.forEach((p) => { ctx.beginPath(); ctx.arc(xOf(p.t), yOf(p.cos), 2.3, 0, Math.PI * 2); ctx.fill(); });
      };

      if (state.chartToggles.elon) drawTrack(q.elon, "#111317");
      if (state.chartToggles.jensen) drawTrack(q.jensen, "#16804d");

      liveProb = q.full_ai_prob;
      liveHot = true;
      const curE = _nearestPoint(q.elon, curT);
      if (curE && Math.abs(curE.t - curT) <= 0.35) {
        liveOrbY = yOf(curE.cos);
        liveOrbColor = "#111317";
      } else {
        liveOrbY = yAi;
        liveOrbColor = "#e12d39";
      }
    } else if (series.length > 1) {
      // Shaded Vermilion Fake Time Intervals + Clean Bottom Accent Bar
      intervals.forEach((iv) => {
        const x1 = xOf(iv.t_start), x2 = xOf(iv.t_end);
        const w = Math.max(3, x2 - x1);
        ctx.fillStyle = "rgba(225, 45, 57, 0.10)";
        ctx.fillRect(x1, pad.top, w, ph);
        ctx.fillStyle = "#e12d39";
        ctx.fillRect(x1, pad.top + ph - 3, w, 3);
      });

      // Threshold Line
      const thr = report.threshold || 0.5274;
      const yThr = yOf(thr);
      ctx.save(); ctx.setLineDash([4, 4]); ctx.strokeStyle = "rgba(17, 19, 23, 0.24)"; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(pad.left, yThr); ctx.lineTo(pad.left + pw, yThr); ctx.stroke();
      ctx.restore();

      // Single-Frame Baseline (Subtle Dashed Warm Gray)
      if (state.chartToggles.raw) {
        ctx.save(); ctx.setLineDash([3, 3]); ctx.strokeStyle = "rgba(154, 160, 170, 0.65)"; ctx.lineWidth = 1.25;
        ctx.beginPath();
        series.forEach((pt, i) => {
          const x = xOf(pt.t), y = yOf(pt.raw ?? pt.smooth);
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        });
        ctx.stroke(); ctx.restore();
      }

      // Optional Live ArcFace Curve
      if (isLive && report.has_ref && state.chartToggles.idCos) {
        const cosPts = series.filter((pt) => pt.id_cos !== null && pt.id_cos !== undefined);
        if (cosPts.length > 1) {
          ctx.strokeStyle = "#111317"; ctx.lineWidth = 1.8;
          ctx.beginPath();
          cosPts.forEach((pt, i) => (i === 0 ? ctx.moveTo(xOf(pt.t), yOf(Math.max(0, pt.id_cos))) : ctx.lineTo(xOf(pt.t), yOf(Math.max(0, pt.id_cos)))));
          ctx.stroke();
        }
      }

      // Soft Vermilion Fill under Primary Curve
      const grad = ctx.createLinearGradient(0, pad.top, 0, pad.top + ph);
      grad.addColorStop(0, "rgba(225, 45, 57, 0.20)");
      grad.addColorStop(0.7, "rgba(225, 45, 57, 0.04)");
      grad.addColorStop(1, "rgba(225, 45, 57, 0.0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      series.forEach((pt, i) => (i === 0 ? ctx.moveTo(xOf(pt.t), yOf(pt.smooth)) : ctx.lineTo(xOf(pt.t), yOf(pt.smooth))));
      ctx.lineTo(xOf(series[series.length - 1].t), pad.top + ph);
      ctx.lineTo(xOf(series[0].t), pad.top + ph);
      ctx.closePath(); ctx.fill();

      // Primary Per-Frame Vermilion Curve
      ctx.save();
      ctx.shadowColor = "rgba(225, 45, 57, 0.34)";
      ctx.shadowBlur = 10;
      ctx.strokeStyle = "#e12d39"; ctx.lineWidth = 2.8; ctx.lineJoin = "round"; ctx.lineCap = "round";
      ctx.beginPath();
      series.forEach((pt, i) => (i === 0 ? ctx.moveTo(xOf(pt.t), yOf(pt.smooth)) : ctx.lineTo(xOf(pt.t), yOf(pt.smooth))));
      ctx.stroke();
      ctx.restore();

      const curPt = _nearestPoint(series, curT);
      if (curPt) {
        liveProb = curPt.smooth;
        liveHot = curPt.smooth >= thr;
        liveOrbY = yOf(curPt.smooth);
        liveOrbColor = liveHot ? "#e12d39" : "#16804d";
      }
    }
    ctx.restore(); // End progressive clip

    // Update live 5-bar signal equalizer in header
    updateSignalMeter(liveProb, liveHot);

    // Crisp Obsidian Playhead + Riding Pulsing Bead
    const px = xOf(curT);
    ctx.strokeStyle = "#111317"; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(px, pad.top); ctx.lineTo(px, pad.top + ph); ctx.stroke();

    if (liveOrbY !== null && state.curveProgress > 0.85) {
      const pulse = 0.5 + 0.5 * Math.sin(performance.now() / 200);
      ctx.fillStyle = liveOrbColor === "#e12d39" ? `rgba(225, 45, 57, ${0.18 + 0.16 * pulse})` : `rgba(17, 19, 23, ${0.12 + 0.10 * pulse})`;
      ctx.beginPath(); ctx.arc(px, liveOrbY, 8.5 + 3.5 * pulse, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#ffffff"; ctx.strokeStyle = liveOrbColor; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.arc(px, liveOrbY, 4.6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }

    // Hover Crosshair + Dark Studio Glass Tooltip
    if (state.chartHoverX !== null && state.chartHoverX >= pad.left && state.chartHoverX <= pad.left + pw) {
      const ht = tOfX(state.chartHoverX);
      const hx = xOf(ht);
      ctx.save(); ctx.setLineDash([3, 3]); ctx.strokeStyle = "rgba(17, 19, 23, 0.38)"; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(hx, pad.top); ctx.lineTo(hx, pad.top + ph); ctx.stroke();
      ctx.restore();

      const rows = [];
      let inAlert = false;
      if (isQwen) {
        const q = report.qwen_series;
        inAlert = true;
        rows.push({ col: "#e12d39", lbl: "整片 AI 概率", val: `${(q.full_ai_prob * 100).toFixed(1)}%` });
        const pe = _nearestPoint(q.elon, ht);
        if (pe && Math.abs(pe.t - ht) <= 0.35 && state.chartToggles.elon) {
          ctx.fillStyle = "#fff"; ctx.strokeStyle = "#111317"; ctx.lineWidth = 2.2;
          ctx.beginPath(); ctx.arc(xOf(pe.t), yOf(pe.cos), 4.6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          rows.push({ col: "#ffffff", lbl: "Elon Musk", val: `cos ${pe.cos.toFixed(3)}` });
        }
        const pj = _nearestPoint(q.jensen, ht);
        if (pj && Math.abs(pj.t - ht) <= 0.35 && state.chartToggles.jensen) {
          ctx.fillStyle = "#fff"; ctx.strokeStyle = "#16804d"; ctx.lineWidth = 2.2;
          ctx.beginPath(); ctx.arc(xOf(pj.t), yOf(pj.cos), 4.6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          rows.push({ col: "#34d399", lbl: "Jensen Huang", val: `cos ${pj.cos.toFixed(3)}` });
        }
      } else if (series.length > 0) {
        const pt = _nearestPoint(series, ht);
        if (pt) {
          const thr = report.threshold || 0.5274;
          inAlert = intervals.some((iv) => ht >= iv.t_start - 0.05 && ht <= iv.t_end + 0.05) || pt.smooth >= thr;
          ctx.fillStyle = "#fff"; ctx.strokeStyle = "#e12d39"; ctx.lineWidth = 2.4;
          ctx.beginPath(); ctx.arc(xOf(pt.t), yOf(pt.smooth), 5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          rows.push({ col: "#e12d39", lbl: "当前帧假脸概率", val: `${(pt.smooth * 100).toFixed(1)}%` });
          if (state.chartToggles.raw && pt.raw !== undefined) {
            rows.push({ col: "#a6abb5", lbl: "单帧原始基线", val: `${(pt.raw * 100).toFixed(1)}%` });
          }
          if (isLive && report.has_ref && pt.id_cos !== null && pt.id_cos !== undefined) {
            rows.push({ col: "#ffffff", lbl: "人脸相似度", val: `cos ${pt.id_cos.toFixed(3)}` });
          }
        }
      }

      el.chartTooltip.innerHTML = `
        <div class="tt-head">
          <span class="num">${fmtSec(ht)}</span>
          <span class="tt-badge ${inAlert ? "is-alert" : "is-safe"}">${inAlert ? "疑似造假" : "真实帧"}</span>
        </div>
        ${rows.map((r) => `<div class="tt-row"><span class="tt-lbl"><i class="tt-dot" style="background:${r.col}"></i>${r.lbl}</span><span class="tt-val num">${r.val}</span></div>`).join("")}
      `;
      el.chartTooltip.hidden = false;
      const ttW = el.chartTooltip.offsetWidth || 180;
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
        if (!el.chartStage.hidden && !el.subtabTimeline.hidden) renderInteractiveTimeline();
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
  // Tab 2: 1:N Celebrity Gallery Attribution
  // ---------------------------------------------------------------------------
  async function loadGallery(forceRefresh = false) {
    try {
      const res = await fetch(`/api/gallery${forceRefresh ? "?refresh=1" : ""}`);
      const data = await res.json();
      state.galleryItems = data.items || [];
      el.galleryCountText.textContent = `${state.galleryItems.length} 人`;
      renderGalleryGrid();
      if (forceRefresh) showToast(`已热加载 ${state.galleryItems.length} 位人物底库`);
    } catch {
      showToast("底库加载失败");
    }
  }

  function renderGalleryGrid() {
    const q = (el.gallerySearchInput.value || "").trim().toLowerCase();
    const list = q ? state.galleryItems.filter((it) => it.name.toLowerCase().includes(q)) : state.galleryItems;
    el.galleryGrid.innerHTML = list.map((it) => `
      <div class="gal-item" data-zoom="${it.thumb_url}" title="${it.name}">
        <img src="${it.thumb_url}" alt="${it.name}" loading="lazy" />
        <span>${it.name}</span>
      </div>
    `).join("");
    el.galleryGrid.querySelectorAll(".gal-item").forEach((c) => c.addEventListener("click", () => openLightbox(c.dataset.zoom)));
  }

  async function runPresetAttribution(caseKey = "case_4") {
    el.attrMetaNote.textContent = "检索中…";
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
    } catch (e) {
      el.attrMetaNote.textContent = "检索失败";
      showToast(e.message);
    }
  }

  async function runUploadedAttribution(file) {
    el.attrMetaNote.textContent = "特征提取中…";
    const fd = new FormData();
    fd.append("file", file);
    fd.append("operating_mode", state.operatingMode);
    try {
      const res = await fetch("/api/attribute", { method: "POST", body: fd });
      const data = await res.json();
      if (data.error) throw new Error(data.error);
      renderAttributionResult(data);
      state.attrLoaded = true;
    } catch (e) {
      el.attrMetaNote.textContent = "检索失败";
      showToast(e.message);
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
    }
    const trk = (data.track_attributions || [])[0];
    if (!trk) return;
    if (data.peak_face_url) {
      el.attrPeakImg.src = data.peak_face_url;
      el.attrFakeProb.textContent = `${(trk.track_fake_prob * 100).toFixed(1)}%`;
      el.attrQueryCard.hidden = false;
    }
    const ivs = (trk.intervals || []).map((iv) => `${fmtSec(iv.t_start)}–${fmtSec(iv.t_end)}`).join("、") || "全段";
    el.attrMetaNote.textContent = `时段 ${ivs}`;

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
            <div class="match-sub num">ArcFace 峰值 cos ${m.cosine_max.toFixed(4)} · 时段 ${ivs}</div>
            <div class="match-bar"><i data-w="${pct.toFixed(1)}" style="width:0%"></i></div>
          </div>
          <div class="match-score">
            <strong class="num">${(m.id_match_prob * 100).toFixed(1)}%</strong>
            <small>匹配度</small>
          </div>
        </div>
      `;
    }).join("");
    requestAnimationFrame(() => {
      el.attrMatchList.querySelectorAll(".match-bar i").forEach((bar) => { bar.style.width = `${bar.dataset.w}%`; });
    });
    el.attrMatchList.querySelectorAll(".match-avatar").forEach((img) => img.addEventListener("click", () => openLightbox(img.dataset.zoom)));
  }

  // ---------------------------------------------------------------------------
  // Events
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
      el.caseSwitcherWrap.style.visibility = tab === "verify" ? "visible" : "hidden";
      el.mainTabs.querySelectorAll("button").forEach((b) => {
        const on = b.dataset.tab === tab;
        b.classList.toggle("is-active", on);
        b.setAttribute("aria-selected", String(on));
      });
      moveGlider(el.mainTabs, el.mainTabGlider, "button.is-active");
      if (tab === "attribute" && !state.attrLoaded) runPresetAttribution("case_4");
      if (tab === "verify") requestAnimationFrame(() => renderInteractiveTimeline());
    }

    el.modeSwitch.querySelectorAll("button").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.operatingMode = btn.dataset.mode;
        el.modeSwitch.querySelectorAll("button").forEach((b) => b.classList.toggle("is-active", b === btn));
        if (!state.isLiveReport) selectPresetCase(state.activeCaseKey);
        if (state.activeTab === "attribute" && state.attrLoaded) runPresetAttribution("case_4");
      });
    });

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

    el.evidenceSubTabs.querySelectorAll("button").forEach((btn) => {
      btn.addEventListener("click", () => {
        const k = btn.dataset.subtab;
        el.evidenceSubTabs.querySelectorAll("button").forEach((b) => b.classList.toggle("is-active", b === btn));
        el.subtabTimeline.hidden = k !== "timeline";
        el.subtabHeatmap.hidden = k !== "heatmap";
        el.chartLegend.hidden = k !== "timeline";
        el.liveFrameMeter.hidden = k !== "timeline";
        if (k === "timeline") requestAnimationFrame(() => renderInteractiveTimeline());
      });
    });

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

    el.hmAlphaSlider.addEventListener("input", () => {
      const v = Number(el.hmAlphaSlider.value);
      el.hmOverlayImg.style.opacity = String(v / 100);
      el.hmAlphaVal.textContent = `${v}%`;
    });
    el.hmOriginalImg.parentElement.addEventListener("click", () => openLightbox(state.activeReport?.heatmap_pair_url || el.hmOriginalImg.src));
    el.hmOverlayImg.parentElement.addEventListener("click", () => openLightbox(state.activeReport?.heatmap_pair_url || el.hmOverlayImg.src));
    el.btnCloseLightbox.addEventListener("click", () => { el.lightbox.hidden = true; });
    el.lightbox.addEventListener("click", (e) => { if (e.target === el.lightbox) el.lightbox.hidden = true; });

    el.verifyVideo.addEventListener("play", () => { el.verifyVideoShell.classList.add("is-playing"); startPlayheadLoop(); });
    el.verifyVideo.addEventListener("pause", () => el.verifyVideoShell.classList.remove("is-playing"));
    el.verifyVideo.addEventListener("ended", () => el.verifyVideoShell.classList.remove("is-playing"));
    el.verifyVideo.addEventListener("timeupdate", () => {
      if (state.activeTab !== "verify" || !state.activeReport) return;
      if (!el.chartStage.hidden && !el.subtabTimeline.hidden) renderInteractiveTimeline();
      if (!el.overlayCanvas.hidden) renderVideoOverlay(state.activeReport);
    });
    el.verifyVideo.addEventListener("seeked", () => {
      if (state.activeTab !== "verify" || !state.activeReport) return;
      if (!el.chartStage.hidden && !el.subtabTimeline.hidden) renderInteractiveTimeline();
      if (!el.overlayCanvas.hidden) renderVideoOverlay(state.activeReport);
    });
    el.verifyVideo.addEventListener("loadedmetadata", () => {
      if (state.activeTab === "verify" && state.activeReport) renderInteractiveTimeline();
    });

    window.addEventListener("resize", () => {
      moveGlider(el.mainTabs, el.mainTabGlider, "button.is-active");
      moveGlider(el.casePills, el.caseGlider, ".case-pill.is-active");
      if (state.activeTab === "verify" && state.activeReport) {
        renderInteractiveTimeline();
        if (!el.overlayCanvas.hidden) renderVideoOverlay(state.activeReport);
      }
    });

    // Export Menu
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
        const fmt = btn.dataset.export, r = state.activeReport;
        if (!r) return;
        if (fmt === "html" && r.report_html_url) { window.open(r.report_html_url, "_blank"); }
        else if (fmt === "md" && r.report_md_url) { triggerDownload(r.report_md_url, `${state.activeCaseKey}_report.md`); }
        else {
          const blob = new Blob([JSON.stringify(r, null, 2)], { type: "application/json;charset=utf-8" });
          const url = URL.createObjectURL(blob);
          triggerDownload(url, `faceguard_${state.activeCaseKey}.json`);
          setTimeout(() => URL.revokeObjectURL(url), 1000);
        }
      });
    });
    function triggerDownload(href, filename) { const a = document.createElement("a"); a.href = href; a.download = filename; a.click(); }

    // Modals
    document.querySelectorAll("[data-close]").forEach((btn) => btn.addEventListener("click", () => { $(btn.dataset.close).hidden = true; }));
    [el.modalVerify, el.modalAddPerson].forEach((m) => m.addEventListener("click", (e) => { if (e.target === m) m.hidden = true; }));
    window.addEventListener("keydown", (e) => { if (e.key === "Escape") { el.modalVerify.hidden = true; el.modalAddPerson.hidden = true; el.lightbox.hidden = true; } });

    el.btnOpenVerifyModal.addEventListener("click", () => { el.modalVerify.hidden = false; });
    el.liveVideoDrop.addEventListener("click", () => el.liveVideoInput.click());
    el.liveVideoInput.addEventListener("change", () => {
      const f = el.liveVideoInput.files[0];
      if (f) { state.liveVideoFile = f; el.liveVideoLabel.textContent = `已选：${f.name}`; }
    });
    el.liveRefDrop.addEventListener("click", () => el.liveRefInput.click());
    el.liveRefInput.addEventListener("change", () => {
      const fs = Array.from(el.liveRefInput.files || []).slice(0, 3);
      state.liveRefFiles = fs;
      el.liveRefLabel.textContent = fs.length ? `已选 ${fs.length} 张参考照` : "可选：上传 1–3 张目标人物参考照";
    });
    el.btnStartLiveVerify.addEventListener("click", async () => {
      if (!state.liveVideoFile) { showToast("请先选择视频"); return; }
      el.modalVerify.hidden = true;
      switchMainTab("verify");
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
        showToast("实时 ONNX 核查完成");
      } catch (e) {
        showToast(`核查失败：${e.message}`);
      } finally {
        el.verifyBusyOverlay.hidden = true;
      }
    });

    // Tab 2
    el.btnRunPresetAttr.addEventListener("click", () => runPresetAttribution("case_4"));
    el.btnUploadAttr.addEventListener("click", () => el.attrUploadInput.click());
    el.attrUploadInput.addEventListener("change", () => { const f = el.attrUploadInput.files[0]; if (f) runUploadedAttribution(f); });
    el.btnRefreshGallery.addEventListener("click", () => loadGallery(true));
    el.gallerySearchInput.addEventListener("input", renderGalleryGrid);
    el.btnOpenAddPerson.addEventListener("click", () => { el.modalAddPerson.hidden = false; });
    el.newPersonPhotoDrop.addEventListener("click", () => el.newPersonPhotoInput.click());
    el.newPersonPhotoInput.addEventListener("change", () => { const f = el.newPersonPhotoInput.files[0]; if (f) { state.newPersonPhotoFile = f; el.newPersonPhotoLabel.textContent = f.name; } });
    el.btnConfirmAddPerson.addEventListener("click", async () => {
      const name = (el.newPersonName.value || "").trim();
      if (!name || !state.newPersonPhotoFile) { showToast("请填写人物名称并选择照片"); return; }
      const fd = new FormData(); fd.append("name", name); fd.append("photo", state.newPersonPhotoFile);
      try {
        const res = await fetch("/api/gallery/add", { method: "POST", body: fd });
        const data = await res.json();
        if (data.error) throw new Error(data.error);
        state.galleryItems = data.items || [];
        el.galleryCountText.textContent = `${state.galleryItems.length} 人`;
        renderGalleryGrid();
        el.modalAddPerson.hidden = true;
        el.newPersonName.value = "";
        state.newPersonPhotoFile = null;
        showToast(`已入库 ${data.added}`);
      } catch (e) { showToast(e.message); }
    });
  }

  async function init() {
    bindEvents();
    requestAnimationFrame(() => moveGlider(el.mainTabs, el.mainTabGlider, "button.is-active"));
    try {
      const [presetsRes] = await Promise.all([
        fetch("/api/presets").then((r) => r.json()),
        loadGallery(false),
      ]);
      state.presets = presetsRes.cases || [];
      if (state.presets.length) selectPresetCase(state.presets[0].key);
    } catch {
      showToast("无法连接本地服务");
    }
  }

  init();
})();
