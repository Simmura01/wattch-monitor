/**
 * Modul grafik Canvas HiDPI untuk menampilkan tren metrik sensor & garis batas alarm.
 */
window.WattchChart = (function () {
  function createChart(canvasEl, tooltipEl, metricsConfig, maxPoints) {
    let hoverIndex = -1;
    let currentHistory = [];
    let currentMetricKey = "p";
    let currentThresholds = { powerMax: 100, tempMax: 40, voltageMin: 198, voltageMax: 231 };

    function getThresholdLines(metricKey) {
      if (metricKey === "p") return [currentThresholds.powerMax];
      if (metricKey === "t") return [currentThresholds.tempMax];
      if (metricKey === "v") return [currentThresholds.voltageMin, currentThresholds.voltageMax];
      return [];
    }

    function draw() {
      const rect = canvasEl.getBoundingClientRect();
      if (!rect.width || !rect.height) return;

      const dpr = window.devicePixelRatio || 1;
      canvasEl.width = Math.round(rect.width * dpr);
      canvasEl.height = Math.round(rect.height * dpr);

      const ctx = canvasEl.getContext("2d");
      ctx.scale(dpr, dpr);

      const width = rect.width;
      const height = rect.height;
      const pad = 26;

      const rootStyle = getComputedStyle(document.documentElement);
      const fg = rootStyle.getPropertyValue("--fg").trim() || "#0b0b0b";
      const ln = rootStyle.getPropertyValue("--ln").trim() || "rgba(11,11,11,.16)";
      const mut = rootStyle.getPropertyValue("--mut").trim() || "#74726d";

      const metric = metricsConfig[currentMetricKey];
      const lo = metric.min;
      const hi = metric.max;

      const mapY = (val) => {
        const clamped = Math.min(hi, Math.max(lo, val));
        return height - pad - ((clamped - lo) / (hi - lo)) * (height - 2 * pad);
      };

      const span = Math.max(1, maxPoints - 1);
      const mapX = (idx) => width - ((currentHistory.length - 1 - idx) / span) * width;

      ctx.font = "11px 'JetBrains Mono', monospace";
      ctx.textBaseline = "bottom";

      // Grid horizontal & label sumbu Y
      for (let i = 0; i <= 4; i++) {
        const y = pad + ((height - 2 * pad) * i) / 4;
        ctx.strokeStyle = ln;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();

        const tickVal = (hi - ((hi - lo) * i) / 4).toFixed(hi < 5 ? 1 : 0);
        ctx.fillStyle = mut;
        ctx.fillText(tickVal, 4, y - 2);
      }

      // Garis batas alarm (putus-putus)
      getThresholdLines(currentMetricKey).forEach((limitVal) => {
        const yLimit = mapY(limitVal);
        ctx.save();
        ctx.setLineDash([4, 6]);
        ctx.strokeStyle = fg;
        ctx.globalAlpha = 0.55;
        ctx.beginPath();
        ctx.moveTo(0, yLimit);
        ctx.lineTo(width, yLimit);
        ctx.stroke();
        ctx.restore();
      });

      if (currentHistory.length === 0) {
        tooltipEl.style.display = "none";
        return;
      }

      // Kurva utama
      ctx.beginPath();
      currentHistory.forEach((point, idx) => {
        const px = mapX(idx);
        const py = mapY(point[currentMetricKey]);
        if (idx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.strokeStyle = fg;
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // Area bawah kurva
      ctx.lineTo(mapX(currentHistory.length - 1), height - pad);
      ctx.lineTo(mapX(0), height - pad);
      ctx.save();
      ctx.globalAlpha = 0.08;
      ctx.fillStyle = fg;
      ctx.fill();
      ctx.restore();

      // Titik aktif / hover
      const activeIdx =
        hoverIndex >= 0
          ? Math.min(currentHistory.length - 1, Math.max(0, hoverIndex))
          : currentHistory.length - 1;
      const activePoint = currentHistory[activeIdx];
      const activeX = mapX(activeIdx);
      const activeY = mapY(activePoint[currentMetricKey]);

      if (hoverIndex >= 0) {
        ctx.strokeStyle = fg;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(activeX, pad / 2);
        ctx.lineTo(activeX, height - pad);
        ctx.stroke();
      }

      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.arc(activeX, activeY, 5, 0, Math.PI * 2);
      ctx.fill();

      if (hoverIndex >= 0) {
        tooltipEl.style.display = "block";
        tooltipEl.textContent = `${activePoint.time} · ${activePoint[currentMetricKey].toFixed(metric.decimals)} ${metric.unit}`.trim();
        tooltipEl.style.left = Math.min(width - 170, Math.max(0, activeX - 60)) + "px";
        tooltipEl.style.top = "0px";
      } else {
        tooltipEl.style.display = "none";
      }
    }

    canvasEl.addEventListener("mousemove", function (event) {
      if (currentHistory.length === 0) return;
      const rect = canvasEl.getBoundingClientRect();
      const span = Math.max(1, maxPoints - 1);
      const rawIndex = currentHistory.length - 1 - ((rect.width - (event.clientX - rect.left)) / rect.width) * span;
      hoverIndex = Math.round(rawIndex);
      draw();
    });

    canvasEl.addEventListener("mouseleave", function () {
      hoverIndex = -1;
      draw();
    });

    window.addEventListener("resize", draw);

    return {
      update({ history, metricKey, thresholds }) {
        currentHistory = history;
        currentMetricKey = metricKey;
        currentThresholds = thresholds;
        draw();
      },
      redraw: draw
    };
  }

  return { createChart };
})();
