/**
 * Controller utama tampilan pengguna (User View) WATTCH Monitor.
 * Tidak menampilkan konfigurasi teknis MQTT; seluruh koneksi berjalan otomatis di latar belakang.
 */
(function () {
  const CFG = window.WATTCH_CONFIG;
  const RING_CIRCUMFERENCE = 2 * Math.PI * 44;
  const ESP_OFFLINE_TIMEOUT_MS = 15000; // 3x interval ESP32 (5 detik)
  const RESTART_GAP_MS = 30000;         // Jeda > 30 detik dianggap ESP32 baru dinyalakan ulang
  const $ = (selector) => document.querySelector(selector);
  const $$ = (selector) => Array.from(document.querySelectorAll(selector));
  const pad2 = (num) => String(num).padStart(2, "0");

  const state = {
    dataMode: "connecting", // "connecting" | "live" | "cloud" | "snapshot" | "preview"
    metricKey: "p",
    historyFilter: "all",   // "all" | "normal" | "alarm"
    historyStatus: "all",   // "all" | "NORMAL" | "ALARM_DAYA" | "ALARM_SUHU" | "ALARM_TEGANGAN"
    historySearch: "",
    thresholds: { ...CFG.thresholds },
    streamConfig: { ...CFG.stream },
    chartHistory: [],
    allRows: [],
    alarmLogs: [],
    totalCount: 0,
    lastStatus: "NORMAL",
    lastEspHeartbeatMs: 0,
    startTimeMs: Date.now()
  };

  const animatedNumbers = {};
  const previewEngine = window.WattchSimulator.createSimulator();
  let chart = null;
  let previewTimer = null;
  let hasRealData = false;

  function formatTime(dateObj) {
    return `${pad2(dateObj.getHours())}:${pad2(dateObj.getMinutes())}:${pad2(dateObj.getSeconds())}`;
  }

  function setConnectionBadge(isOnline, text) {
    const pill = $("#connStatus");
    if (!pill) return;
    pill.classList.toggle("offline", !isOnline);
    pill.classList.toggle("live", isOnline);
    const connText = $("#connText");
    if (connText) connText.textContent = text;
  }

  function parseTimestampMs(waktuStr) {
    if (!waktuStr || typeof waktuStr !== "string") return null;
    const normalized = waktuStr.trim().replace(" ", "T");
    const ms = Date.parse(normalized);
    return Number.isFinite(ms) ? ms : null;
  }

  function updateEspStatusUI() {
    const pill = $("#espStatus");
    const textEl = $("#espStatusText");
    if (!pill || !textEl) return;

    const isEspOnline =
      state.lastEspHeartbeatMs > 0 &&
      Date.now() - state.lastEspHeartbeatMs <= ESP_OFFLINE_TIMEOUT_MS;

    pill.classList.toggle("online", isEspOnline);
    pill.classList.toggle("offline", !isEspOnline);
    textEl.textContent = isEspOnline ? "ESP32: ONLINE" : "ESP32: OFFLINE";
  }

  function animateValue(key, targetValue, decimals) {
    const el = $("#num_" + key);
    if (!el) return;
    const startValue = animatedNumbers[key] ?? targetValue;
    const startTs = performance.now();
    animatedNumbers[key] = targetValue;

    function frame(now) {
      const progress = Math.min(1, (now - startTs) / 650);
      const eased = 1 - Math.pow(1 - progress, 3);
      el.textContent = (startValue + (targetValue - startValue) * eased).toFixed(decimals);
      if (progress < 1) requestAnimationFrame(frame);
    }

    requestAnimationFrame(frame);
  }

  function evaluateStatus(reading) {
    const { powerMax, tempMax, voltageMin, voltageMax } = state.thresholds;
    const flags = {
      p: reading.p > powerMax,
      t: reading.t >= tempMax,
      v: reading.v < voltageMin || reading.v > voltageMax
    };

    let status = "NORMAL";
    let detail = "Semua parameter berada dalam batas aman operasional";

    if (flags.p) {
      status = "ALARM_DAYA";
      detail = `Daya terukur ${reading.p.toFixed(1)} W melebihi batas aman ${powerMax} W`;
    } else if (flags.v) {
      status = "ALARM_TEGANGAN";
      detail = `Tegangan ${reading.v.toFixed(1)} V berada di luar rentang aman ${voltageMin}–${voltageMax} V`;
    } else if (flags.t) {
      status = "ALARM_SUHU";
      detail = `Suhu lingkungan ${reading.t.toFixed(1)} °C mencapai batas ${tempMax} °C`;
    }

    return { status, detail, flags };
  }

  function renderTilesStructure() {
    $("#tilesGrid").innerHTML = CFG.tiles
      .map((tile, index) => {
        const visual =
          tile.type === "ring"
            ? `<svg viewBox="0 0 100 100" aria-hidden="true">
                 <circle class="ring-bg" cx="50" cy="50" r="44"></circle>
                 <circle class="ring-fg" cx="50" cy="50" r="44" stroke-dasharray="${RING_CIRCUMFERENCE}" stroke-dashoffset="${RING_CIRCUMFERENCE}"></circle>
               </svg>`
            : `<div class="spark-bars" id="energyBars" aria-hidden="true">${"<i></i>".repeat(16)}</div>`;

        return `
          <article class="tile" id="tile_${tile.key}" style="--i:${index}">
            <span class="mono">${tile.label}</span>
            ${visual}
            <strong><span id="num_${tile.key}">0</span> <small class="mono">${tile.unit}</small></strong>
          </article>
        `;
      })
      .join("");
  }

  function renderChartTabs() {
    $("#metricTabs").innerHTML = Object.entries(CFG.chartMetrics)
      .map(
        ([key, meta], idx) =>
          `<button type="button" class="chip${idx === 0 ? " active" : ""}" data-metric="${key}" role="tab">${meta.label}</button>`
      )
      .join("");
  }

  function updateThresholdLabels() {
    const { powerMax, tempMax, voltageMin, voltageMax } = state.thresholds;
    $("#limitPowerLabel").textContent = powerMax + " W";
    $("#limitTempLabel").textContent = tempMax + " °C";
    $("#limitVoltLabel").textContent = `${voltageMin} – ${voltageMax} V`;
  }

  function updateStatusBanner(status, detail) {
    const banner = $("#statusBanner");
    const heading = $("#statusHeading");
    const subtitle = $("#statusSubtitle");
    const isAlarm = status !== "NORMAL";

    banner.classList.toggle("alarm", isAlarm);
    if (heading.dataset.status !== status) {
      heading.dataset.status = status;
      heading.textContent = status.replace("_", " ");
      heading.style.animation = "none";
      void heading.offsetWidth;
      heading.style.animation = "";
    }
    subtitle.textContent = detail;
  }

  function updateSafetyMeters(row, flags) {
    const { powerMax, tempMax } = state.thresholds;

    const powerPct = Math.min(100, Math.max(0, (row.p / powerMax) * 100));
    $("#meterPowerText").textContent = `${row.p.toFixed(1)} / ${powerMax} W`;
    $("#meterPowerBar").style.width = powerPct + "%";

    const tempPct = Math.min(100, Math.max(0, (row.t / tempMax) * 100));
    $("#meterTempText").textContent = `${row.t.toFixed(1)} / ${tempMax} °C`;
    $("#meterTempBar").style.width = tempPct + "%";

    $("#meterVoltText").textContent = `${row.v.toFixed(1)} V`;
    const voltBadge = $("#voltStatusBadge");
    voltBadge.textContent = flags.v ? "TIDAK STABIL" : "AMAN";
    voltBadge.classList.toggle("alarm", flags.v);
  }

  /**
   * Menyaring pembacaan awal saat sensor baru menyala (startup/inrush spike)
   * agar tidak mengacaukan angka Daya rata-rata dan Daya puncak.
   */
  function getSteadyPowerRows(rowsDesc) {
    const chronological = [...rowsDesc].reverse();
    if (chronological.length < 4) return chronological;

    const initialSkip = chronological.length >= 6 ? 3 : 2;
    let cooldownAfterRestart = 0;
    const filtered = [];

    for (let i = 0; i < chronological.length; i++) {
      const curr = chronological[i];
      const prev = i > 0 ? chronological[i - 1] : null;

      if (
        prev &&
        Number.isFinite(curr.timestampMs) &&
        Number.isFinite(prev.timestampMs) &&
        curr.timestampMs - prev.timestampMs > RESTART_GAP_MS
      ) {
        cooldownAfterRestart = 2;
      }

      if (i < initialSkip) continue;
      if (cooldownAfterRestart > 0) {
        cooldownAfterRestart -= 1;
        continue;
      }
      filtered.push(curr);
    }

    if (filtered.length < 5) {
      return filtered.length > 0 ? filtered : chronological;
    }

    // Abaikan lonjakan 1-sampel terisolasi (glitch awal sensor) sambil tetap menjaga beban puncak nyata (>= 2 sampel)
    const sortedPowers = filtered.map((r) => r.p).sort((a, b) => a - b);
    const medianPower = sortedPowers[Math.floor(sortedPowers.length / 2)] || 0;
    const spikeThreshold = Math.max(medianPower * 2.2, 100);

    const steady = filtered.filter((row, idx) => {
      if (row.p <= spikeThreshold) return true;
      const prevElevated = idx > 0 && filtered[idx - 1].p > spikeThreshold * 0.75;
      const nextElevated = idx < filtered.length - 1 && filtered[idx + 1].p > spikeThreshold * 0.75;
      return prevElevated || nextElevated;
    });

    return steady.length > 0 ? steady : filtered;
  }

  function updateSessionStats() {
    if (state.allRows.length === 0) return;

    const powerRows = getSteadyPowerRows(state.allRows);
    let sumPower = 0;
    let peakPower = 0;

    powerRows.forEach((r) => {
      sumPower += r.p;
      if (r.p > peakPower) peakPower = r.p;
    });

    let peakTemp = -Infinity;
    state.allRows.forEach((r) => {
      if (r.t > peakTemp) peakTemp = r.t;
    });

    $("#statAvgPower").textContent = (sumPower / powerRows.length).toFixed(1) + " W";
    $("#statPeakPower").textContent = peakPower.toFixed(1) + " W";
    $("#statPeakTemp").textContent = peakTemp.toFixed(1) + " °C";
  }

  function matchesHistoryFilters(row) {
    if (state.historyFilter === "normal" && row.status !== "NORMAL") return false;
    if (state.historyFilter === "alarm" && row.status === "NORMAL") return false;
    if (state.historyStatus !== "all" && row.status !== state.historyStatus) return false;

    const query = state.historySearch.trim().toLowerCase();
    if (!query) return true;

    const haystack = [
      row.time,
      row.v.toFixed(1),
      row.a.toFixed(3),
      row.p.toFixed(1),
      row.kwh.toFixed(4),
      row.pf.toFixed(2),
      row.t.toFixed(1),
      row.hu.toFixed(0),
      row.status
    ]
      .join(" ")
      .toLowerCase();

    return haystack.includes(query);
  }

  function renderHistoryTable(flashFirstRow = false) {
    const filtered = state.allRows.filter(matchesHistoryFilters);

    const countEl = $("#historyCountLabel");
    if (countEl) {
      countEl.textContent =
        filtered.length === state.allRows.length
          ? `${state.allRows.length} entri`
          : `${filtered.length} / ${state.allRows.length} entri`;
    }

    const tbody = $("#historyBody");
    if (!tbody) return;
    if (filtered.length === 0) {
      tbody.innerHTML = `<tr><td colspan="9" class="muted">Tidak ada data yang cocok dengan filter/pencarian</td></tr>`;
      return;
    }

    tbody.innerHTML = filtered
      .map(
        (row, idx) => `
        <tr class="${flashFirstRow && idx === 0 ? "new-row" : ""}">
          <td>${row.time}</td>
          <td>${row.v.toFixed(1)}</td>
          <td>${row.a.toFixed(3)}</td>
          <td>${row.p.toFixed(1)}</td>
          <td>${row.kwh.toFixed(4)}</td>
          <td>${row.pf.toFixed(2)}</td>
          <td>${row.t.toFixed(1)}</td>
          <td>${row.hu.toFixed(0)}</td>
          <td><span class="status-tag mono ${row.status === "NORMAL" ? "" : "alarm"}">${row.status}</span></td>
        </tr>
      `
      )
      .join("");
  }

  function renderAlarmLogs() {
    const list = $("#alarmLogList");
    if (state.alarmLogs.length === 0) {
      list.innerHTML = `<li class="muted">Belum ada peringatan tercatat</li>`;
      return;
    }

    list.innerHTML = state.alarmLogs
      .map(
        (item) => `
        <li>
          <span class="mono">${item.time}</span>
          <span class="alarm-log-detail">
            <b class="mono">${item.status}</b><br>
            <small class="muted">${item.detail}</small>
          </span>
        </li>
      `
      )
      .join("");
  }

  function updateCounterUI(lastTime) {
    const rowCountEl = $("#rowCount");
    if (rowCountEl) rowCountEl.textContent = state.totalCount;

    const statusEl = $("#recordingStatus");
    if (statusEl) {
      const modeText = {
        live: "Live · Merekam data sensor terbaru",
        cloud: "Tersimpan di Cloud Supabase",
        snapshot: "Data tersimpan dari snapshot lokal",
        preview: "Mode Preview (menunggu sensor aktif)",
        connecting: "Menghubungkan sumber data..."
      };
      statusEl.textContent = modeText[state.dataMode] || "Data sensor tercatat";
    }

    const lastSyncEl = $("#lastSyncHeader");
    if (lastSyncEl) lastSyncEl.textContent = "Diperbarui: " + (lastTime || "–");
  }

  function updateVisualsFromRow(row, flags) {
    CFG.tiles.forEach((tile) => {
      const value = row[tile.key];
      animateValue(tile.key, value, tile.decimals);
      if (tile.type === "ring") {
        const ratio = Math.min(1, Math.max(0, (value - tile.min) / (tile.max - tile.min)));
        const ringEl = $("#tile_" + tile.key + " .ring-fg");
        if (ringEl) ringEl.style.strokeDashoffset = RING_CIRCUMFERENCE * (1 - ratio);
      }
    });

    ["v", "p", "t"].forEach((key) => {
      const tileEl = $("#tile_" + key);
      if (tileEl) tileEl.classList.toggle("alarm", Boolean(flags[key]));
    });

    const maxPower = Math.max(50, ...state.chartHistory.map((item) => item.p));
    $$("#energyBars i").forEach((barEl, idx) => {
      const point = state.chartHistory[state.chartHistory.length - 16 + idx];
      barEl.style.height = point ? Math.max(2, (point.p / maxPower) * 100) + "%" : "2%";
    });

    updateCounterUI(row.time);
    updateSafetyMeters(row, flags);
    updateSessionStats();
    renderHistoryTable(true);

    chart.update({
      history: state.chartHistory,
      metricKey: state.metricKey,
      thresholds: state.thresholds
    });
  }

  function resetBuffers() {
    state.chartHistory = [];
    state.allRows = [];
    state.alarmLogs = [];
    state.totalCount = 0;
    state.lastStatus = "NORMAL";
  }

  function ingestReading(reading, { timestampText = null, timestampMs = null, explicitStatus = null, silent = false } = {}) {
    const timeStr = timestampText || formatTime(new Date());
    const evaluated = evaluateStatus(reading);
    const status = explicitStatus || evaluated.status;
    const detail =
      status === evaluated.status
        ? evaluated.detail
        : status === "NORMAL"
          ? "Semua parameter berada dalam batas aman operasional"
          : `Status tercatat: ${status}`;
    const flags = evaluated.flags;

    const row = {
      time: timeStr,
      timestampMs: Number.isFinite(timestampMs) ? timestampMs : Date.now(),
      v: reading.v,
      a: reading.a,
      p: reading.p,
      kwh: reading.kwh,
      pf: reading.pf,
      t: reading.t,
      hu: reading.hu,
      status
    };

    state.chartHistory.push(row);
    if (state.chartHistory.length > CFG.limits.chartPoints) state.chartHistory.shift();

    state.allRows.unshift(row);
    if (state.allRows.length > CFG.limits.historyMaxRows) state.allRows.pop();

    state.totalCount += 1;

    if (status !== state.lastStatus && status !== "NORMAL") {
      state.alarmLogs.unshift({ time: timeStr, status, detail });
      state.alarmLogs = state.alarmLogs.slice(0, CFG.limits.alarmLogMax);
      renderAlarmLogs();
    }
    state.lastStatus = status;

    if (!silent) {
      updateStatusBanner(status, detail);
      updateVisualsFromRow(row, flags);
    }
  }

  function stopPreviewStream() {
    if (previewTimer) {
      clearInterval(previewTimer);
      previewTimer = null;
    }
  }

  function startPreviewStream() {
    if (hasRealData || previewTimer) return;

    state.dataMode = "preview";
    setConnectionBadge(false, "Mode Preview");
    resetBuffers();
    renderAlarmLogs();

    const now = Date.now();
    for (let i = 10; i > 0; i--) {
      const sample = previewEngine.step(3);
      ingestReading(sample, {
        timestampText: formatTime(new Date(now - i * 3000)),
        silent: true
      });
    }
    ingestReading(previewEngine.step(3));

    previewTimer = setInterval(function () {
      if (!hasRealData) {
        ingestReading(previewEngine.step(3));
      }
    }, CFG.limits.previewIntervalMs);
  }

  function startBackgroundStream() {
    window.WattchMqttService.connect({
      wsUrl: state.streamConfig.wsUrl,
      topic: state.streamConfig.topic,
      onStatus(status) {
        if (hasRealData && status === "connected") {
          setConnectionBadge(true, "Live");
        } else if (status === "connected" && state.dataMode === "connecting") {
          setConnectionBadge(true, "Siap · Menunggu Sensor");
        }
      },
      onReading(reading) {
        if (!hasRealData) {
          hasRealData = true;
          stopPreviewStream();
          if (state.dataMode === "preview") {
            resetBuffers();
            renderAlarmLogs();
          }
        }

        state.dataMode = "live";
        state.lastEspHeartbeatMs = Date.now();
        updateEspStatusUI();
        setConnectionBadge(true, "Live");
        const ts = reading.waktu ? reading.waktu.slice(-8) : formatTime(new Date());
        ingestReading(reading, { timestampText: ts, timestampMs: state.lastEspHeartbeatMs });
      }
    });
  }

  async function loadBackendSnapshot() {
    try {
      const response = await fetch(CFG.snapshotUrl, { cache: "no-store" });
      if (!response.ok) return false;

      const snapshot = await response.json();
      if (snapshot.thresholds) {
        state.thresholds = { ...state.thresholds, ...snapshot.thresholds };
        updateThresholdLabels();
      }
      if (snapshot.stream && snapshot.stream.wsUrl && snapshot.stream.topic) {
        state.streamConfig = { ...snapshot.stream };
      }

      const items = Array.isArray(snapshot.rows) ? snapshot.rows : [];
      if (items.length === 0) return false;

      state.dataMode = "snapshot";
      return applyRowsBatch(items, "Data Terkini");
    } catch (_) {
      return false;
    }
  }

  function applyRowsBatch(items, badgeText, exactTotalRows = null) {
    if (!Array.isArray(items) || items.length === 0) return false;

    hasRealData = true;
    stopPreviewStream();
    resetBuffers();
    renderAlarmLogs();

    items.forEach((raw, idx) => {
      const normalized = window.WattchMqttService.normalizePayload(raw);
      if (!normalized) return;
      const ts = raw.waktu ? String(raw.waktu).slice(-8) : formatTime(new Date());
      const parsedMs = parseTimestampMs(raw.waktu);
      ingestReading(normalized, {
        timestampText: ts,
        timestampMs: parsedMs,
        explicitStatus: typeof raw.status === "string" && raw.status.trim() ? raw.status.trim() : null,
        silent: idx < items.length - 1
      });
    });

    const newest = state.allRows[0];
    if (newest && Number.isFinite(newest.timestampMs) && Date.now() - newest.timestampMs <= 20000) {
      state.lastEspHeartbeatMs = newest.timestampMs;
    }
    updateEspStatusUI();

    if (Number.isFinite(exactTotalRows) && exactTotalRows > state.totalCount) {
      state.totalCount = exactTotalRows;
      const lastItem = state.allRows[0];
      updateCounterUI(lastItem ? lastItem.time : "–");
    }

    setConnectionBadge(true, badgeText);
    return state.totalCount > 0;
  }

  async function loadSupabaseHistory() {
    if (!window.WattchSupabaseService || !window.WattchSupabaseService.isConfigured(CFG.supabase)) {
      return false;
    }
    try {
      const result = await window.WattchSupabaseService.fetchRecentRows(CFG.supabase, CFG.limits.historyMaxRows);
      if (result && result.rows && result.rows.length > 0) {
        state.dataMode = "cloud";
        return applyRowsBatch(result.rows, "Cloud · Supabase", result.totalRows);
      }
      return false;
    } catch (_) {
      return false;
    }
  }

  function exportCsv() {
    if (state.allRows.length === 0) {
      alert("Belum ada data untuk diunduh.");
      return;
    }

    const header = ["waktu", "tegangan_V", "arus_A", "daya_W", "energi_kWh", "pf", "suhu_C", "kelembapan_RH", "status"];
    const lines = [
      header.join(","),
      ...state.allRows.map((r) =>
        [r.time, r.v.toFixed(2), r.a.toFixed(3), r.p.toFixed(2), r.kwh.toFixed(4), r.pf.toFixed(2), r.t.toFixed(2), r.hu.toFixed(1), r.status].join(",")
      )
    ];

    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `wattch_laporan_${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  function applyStoredTheme() {
    try {
      const savedTheme = localStorage.getItem("wattch_theme");
      if (savedTheme === "dark" || savedTheme === "light") {
        document.documentElement.dataset.theme = savedTheme;
      }
    } catch (_) {}
  }

  function bindEvents() {
    $("#themeToggle").addEventListener("click", function () {
      const root = document.documentElement;
      const systemDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
      const current = root.dataset.theme || (systemDark ? "dark" : "light");
      const next = current === "dark" ? "light" : "dark";
      root.dataset.theme = next;
      try {
        localStorage.setItem("wattch_theme", next);
      } catch (_) {}
      chart.redraw();
    });

    $$("#metricTabs .chip").forEach((btn) => {
      btn.addEventListener("click", function () {
        $$("#metricTabs .chip").forEach((el) => el.classList.remove("active"));
        btn.classList.add("active");
        state.metricKey = btn.dataset.metric;
        chart.update({
          history: state.chartHistory,
          metricKey: state.metricKey,
          thresholds: state.thresholds
        });
      });
    });

    $$("[data-filter]").forEach((btn) => {
      btn.addEventListener("click", function () {
        $$("[data-filter]").forEach((el) => el.classList.remove("active"));
        btn.classList.add("active");
        state.historyFilter = btn.dataset.filter;
        const statusSelect = $("#historyStatusSelect");
        if (statusSelect && state.historyFilter !== "all") {
          statusSelect.value = "all";
          state.historyStatus = "all";
        }
        renderHistoryTable(false);
      });
    });

    const statusSelect = $("#historyStatusSelect");
    if (statusSelect) {
      statusSelect.addEventListener("change", function (event) {
        state.historyStatus = event.target.value;
        if (state.historyStatus !== "all") {
          $$("[data-filter]").forEach((el) => el.classList.toggle("active", el.dataset.filter === "all"));
          state.historyFilter = "all";
        }
        renderHistoryTable(false);
      });
    }

    const searchInput = $("#historySearch");
    if (searchInput) {
      searchInput.addEventListener("input", function (event) {
        state.historySearch = event.target.value || "";
        renderHistoryTable(false);
      });
    }

    $("#btnExportCsv").addEventListener("click", exportCsv);
  }

  async function init() {
    applyStoredTheme();
    renderTilesStructure();
    renderChartTabs();
    renderAlarmLogs();
    updateThresholdLabels();

    chart = window.WattchChart.createChart(
      $("#trendCanvas"),
      $("#chartTooltip"),
      CFG.chartMetrics,
      CFG.limits.chartPoints
    );

    bindEvents();

    const loadedSnapshot = await loadBackendSnapshot();
    const loadedCloud = await loadSupabaseHistory();
    startBackgroundStream();

    if (!loadedSnapshot && !loadedCloud) {
      setTimeout(function () {
        if (!hasRealData) {
          startPreviewStream();
        }
      }, CFG.limits.previewFallbackDelayMs);
    }

    if (window.WattchSupabaseService && window.WattchSupabaseService.isConfigured(CFG.supabase)) {
      setInterval(function () {
        if (state.dataMode !== "live") {
          loadSupabaseHistory();
        }
      }, 15000);
    }

    setInterval(function () {
      const elapsedSec = Math.floor((Date.now() - state.startTimeMs) / 1000);
      $("#uptimeLabel").textContent = `${pad2(Math.floor(elapsedSec / 60))}:${pad2(elapsedSec % 60)}`;
      updateEspStatusUI();
    }, 1000);
  }

  document.addEventListener("DOMContentLoaded", init);
})();
