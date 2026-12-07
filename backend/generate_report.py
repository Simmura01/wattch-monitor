"""Generator grafik Matplotlib (PNG), laporan HTML lokal, dan ekspor JSON dari SQLite."""

from __future__ import annotations

import argparse
import html
import json
from datetime import datetime
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import matplotlib.dates as mdates

from config import (
    CHART_PATH,
    DB_PATH,
    DEFAULT_MQTT_BROKER,
    DEFAULT_MQTT_TOPIC,
    DEFAULT_POWER_LIMIT_W,
    DEFAULT_TEMP_LIMIT_C,
    DEFAULT_VOLTAGE_MAX_V,
    DEFAULT_VOLTAGE_MIN_V,
    JSON_EXPORT_PATH,
    LOCAL_HTML_PATH,
    WEB_SNAPSHOT_PATH,
    resolve_ws_url,
)
from database import fetch_recent_rows, get_summary_stats


def build_matplotlib_chart(
    rows: list[dict],
    output_path: Path = CHART_PATH,
    power_limit: float = DEFAULT_POWER_LIMIT_W,
    temp_limit: float = DEFAULT_TEMP_LIMIT_C,
) -> Path:
    """Membuat grafik PNG daya (W) dan suhu (C) terhadap waktu lengkap dengan penanda alarm."""
    output_path.parent.mkdir(parents=True, exist_ok=True)

    times = [datetime.strptime(r["waktu"], "%Y-%m-%d %H:%M:%S") for r in rows]
    powers = [r["daya"] for r in rows]
    temps = [r["suhu"] for r in rows]

    alarm_power_t = [t for t, r in zip(times, rows) if r["status"] == "ALARM_DAYA"]
    alarm_power_v = [r["daya"] for r in rows if r["status"] == "ALARM_DAYA"]
    alarm_temp_t = [t for t, r in zip(times, rows) if r["status"] == "ALARM_SUHU"]
    alarm_temp_v = [r["suhu"] for r in rows if r["status"] == "ALARM_SUHU"]
    total_alarms = sum(1 for r in rows if r["status"] != "NORMAL")

    fig, (ax1, ax2) = plt.subplots(2, 1, figsize=(11, 6.8), sharex=True, dpi=140)
    fig.patch.set_facecolor("#eeece8")

    # Subplot 1: Daya (W)
    ax1.set_facecolor("#ffffff")
    ax1.plot(times, powers, color="#0b0b0b", linewidth=1.8, label="Daya Aktif (W)")
    if alarm_power_t:
        ax1.scatter(alarm_power_t, alarm_power_v, color="#c62828", zorder=5, s=36, label="Titik ALARM_DAYA")
    ax1.axhline(power_limit, color="#c62828", linestyle="--", linewidth=1.2, label=f"Batas Daya ({power_limit:.0f} W)")
    ax1.set_ylabel("Daya (W)", fontweight="bold")
    ax1.set_title(
        f"WATTCH Monitor — Daya Listrik & Suhu terhadap Waktu ({len(rows)} sampel, {total_alarms} alarm)",
        fontsize=12,
        fontweight="bold",
        pad=10,
    )
    ax1.grid(True, linestyle=":", alpha=0.5)
    ax1.legend(loc="upper left", frameon=True)

    # Subplot 2: Suhu (C)
    ax2.set_facecolor("#ffffff")
    ax2.plot(times, temps, color="#1565c0", linewidth=1.8, label="Suhu DHT11 (°C)")
    if alarm_temp_t:
        ax2.scatter(alarm_temp_t, alarm_temp_v, color="#ef6c00", zorder=5, s=36, label="Titik ALARM_SUHU")
    ax2.axhline(temp_limit, color="#ef6c00", linestyle="--", linewidth=1.2, label=f"Batas Suhu ({temp_limit:.0f} °C)")
    ax2.set_ylabel("Suhu (°C)", fontweight="bold")
    ax2.set_xlabel("Waktu Pencatatan", fontweight="bold")
    ax2.grid(True, linestyle=":", alpha=0.5)
    ax2.legend(loc="upper left", frameon=True)

    ax2.xaxis.set_major_formatter(mdates.DateFormatter("%H:%M:%S"))
    fig.autofmt_xdate()
    plt.tight_layout()
    fig.savefig(output_path)
    plt.close(fig)
    return output_path


def _status_css_class(status: str) -> str:
    if status == "ALARM_DAYA":
        return "alarm-power"
    if status == "ALARM_SUHU":
        return "alarm-temp"
    if status == "ALARM_TEGANGAN":
        return "alarm-volt"
    return "normal"


def build_local_html(
    rows: list[dict],
    stats: dict,
    chart_filename: str,
    output_path: Path = LOCAL_HTML_PATH,
) -> Path:
    """Membuat file HTML lokal berisi tabel SQLite berwarna + grafik Matplotlib PNG (auto-refresh 5s)."""
    output_path.parent.mkdir(parents=True, exist_ok=True)
    recent_rows = list(reversed(rows))[:50]

    table_rows_html = "\n".join(
        f"""
        <tr>
          <td>{r['id']}</td>
          <td>{html.escape(r['waktu'])}</td>
          <td>{r['tegangan']:.1f}</td>
          <td>{r['arus']:.3f}</td>
          <td>{r['daya']:.1f}</td>
          <td>{r['energi']:.4f}</td>
          <td>{r['pf']:.2f}</td>
          <td>{r['suhu']:.1f}</td>
          <td>{r['kelembapan']:.0f}</td>
          <td><span class="badge {_status_css_class(r['status'])}">{html.escape(r['status'])}</span></td>
        </tr>"""
        for r in recent_rows
    )

    min_v = stats.get("min_voltage") or 0
    max_v = stats.get("max_voltage") or 0

    html_doc = f"""<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta http-equiv="refresh" content="5">
  <title>Laporan Lokal SQLite — WATTCH Monitor</title>
  <style>
    body {{ font-family: system-ui, -apple-system, sans-serif; background: #eeece8; color: #0b0b0b; margin: 0; padding: 28px 4vw; }}
    h1 {{ margin: 0 0 6px; font-size: 26px; }}
    .meta {{ color: #555; font-size: 13px; margin-bottom: 20px; }}
    .cards {{ display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 12px; margin-bottom: 22px; }}
    .card {{ background: #fff; border: 1px solid rgba(11,11,11,.18); padding: 14px; }}
    .card span {{ display: block; font-size: 11px; text-transform: uppercase; letter-spacing: .08em; color: #666; }}
    .card strong {{ font-size: 22px; }}
    .panel {{ background: #fff; border: 1px solid rgba(11,11,11,.18); padding: 18px; margin-bottom: 22px; }}
    img {{ max-width: 100%; height: auto; display: block; }}
    .table-wrap {{ overflow-x: auto; }}
    table {{ width: 100%; border-collapse: collapse; font-size: 13px; }}
    th, td {{ padding: 9px 8px; border-bottom: 1px solid #ddd; text-align: left; white-space: nowrap; }}
    th {{ background: #f5f3ef; }}
    .badge {{ padding: 3px 8px; font-size: 11px; font-weight: 700; border-radius: 3px; display: inline-block; }}
    .badge.normal {{ background: #e8f5e9; color: #1b5e20; border: 1px solid #81c784; }}
    .badge.alarm-power {{ background: #ffebee; color: #b71c1c; border: 1px solid #e57373; }}
    .badge.alarm-temp {{ background: #fff3e0; color: #e65100; border: 1px solid #ffb74d; }}
    .badge.alarm-volt {{ background: #fff8e1; color: #f57f17; border: 1px solid #ffd54f; }}
  </style>
</head>
<body>
  <h1>Laporan Monitoring Listrik &amp; Suhu (SQLite)</h1>
  <p class="meta">Jasim Muhammad Rafif (2503321044) · EC 3D · Diperbarui: {datetime.now().strftime('%Y-%m-%d %H:%M:%S')} (auto-refresh 5 detik)</p>

  <section class="cards">
    <div class="card"><span>Total Baris SQLite</span><strong>{stats.get('total_rows', 0)}</strong></div>
    <div class="card"><span>Total Kejadian Alarm</span><strong>{stats.get('total_alarms', 0) or 0}</strong></div>
    <div class="card"><span>Daya Maksimum</span><strong>{(stats.get('max_power') or 0):.1f} W</strong></div>
    <div class="card"><span>Suhu Maksimum</span><strong>{(stats.get('max_temp') or 0):.1f} °C</strong></div>
    <div class="card"><span>Rentang Tegangan</span><strong>{min_v:.1f} – {max_v:.1f} V</strong></div>
  </section>

  <section class="panel">
    <h2>Grafik Matplotlib (Daya &amp; Suhu)</h2>
    <img src="{html.escape(chart_filename)}" alt="Grafik Daya dan Suhu">
  </section>

  <section class="panel">
    <h2>50 Data Terbaru dari Tabel monitoring_listrik</h2>
    <div class="table-wrap">
      <table>
        <thead>
          <tr><th>ID</th><th>Waktu</th><th>V</th><th>A</th><th>W</th><th>kWh</th><th>PF</th><th>°C</th><th>%RH</th><th>Status</th></tr>
        </thead>
        <tbody>
          {table_rows_html}
        </tbody>
      </table>
    </div>
  </section>
</body>
</html>
"""
    output_path.write_text(html_doc, encoding="utf-8")
    return output_path


def export_json(rows: list[dict], output_path: Path = JSON_EXPORT_PATH) -> Path:
    """Mengekspor data SQLite ke JSON mentah."""
    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_text(json.dumps(rows, indent=2), encoding="utf-8")
    return output_path


def export_web_snapshot(
    rows: list[dict],
    output_path: Path = WEB_SNAPSHOT_PATH,
    ws_url: str | None = None,
    topic: str = DEFAULT_MQTT_TOPIC,
    power_limit: float = DEFAULT_POWER_LIMIT_W,
    temp_limit: float = DEFAULT_TEMP_LIMIT_C,
) -> Path:
    """Menulis snapshot data & konfigurasi stream backend ke data/telemetry.json untuk frontend."""
    output_path.parent.mkdir(parents=True, exist_ok=True)
    payload = {
        "generated_at": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
        "thresholds": {
            "powerMax": power_limit,
            "tempMax": temp_limit,
            "voltageMin": DEFAULT_VOLTAGE_MIN_V,
            "voltageMax": DEFAULT_VOLTAGE_MAX_V,
        },
        "stream": {
            "wsUrl": ws_url or resolve_ws_url(DEFAULT_MQTT_BROKER),
            "topic": topic,
        },
        "rows": rows,
    }
    output_path.write_text(json.dumps(payload, indent=2), encoding="utf-8")
    return output_path


def generate_all(
    db_path: Path = DB_PATH,
    limit: int = 300,
    power_limit: float = DEFAULT_POWER_LIMIT_W,
    temp_limit: float = DEFAULT_TEMP_LIMIT_C,
    ws_url: str | None = None,
    topic: str = DEFAULT_MQTT_TOPIC,
) -> bool:
    """Menjalankan pembuatan grafik PNG, laporan HTML lokal, dan snapshot web JSON."""
    rows = fetch_recent_rows(limit=limit, db_path=db_path)
    if not rows:
        print("[REPORT] Database masih kosong, belum ada grafik yang dibuat.")
        return False

    stats = get_summary_stats(db_path=db_path)
    chart_file = build_matplotlib_chart(rows, CHART_PATH, power_limit=power_limit, temp_limit=temp_limit)
    html_file = build_local_html(rows, stats, chart_filename=chart_file.name, output_path=LOCAL_HTML_PATH)
    json_file = export_json(rows, JSON_EXPORT_PATH)
    web_file = export_web_snapshot(
        rows,
        WEB_SNAPSHOT_PATH,
        ws_url=ws_url,
        topic=topic,
        power_limit=power_limit,
        temp_limit=temp_limit,
    )

    print(f"[REPORT] Grafik PNG    : {chart_file}")
    print(f"[REPORT] Laporan HTML  : {html_file}")
    print(f"[REPORT] Ekspor JSON   : {json_file}")
    print(f"[REPORT] Snapshot Web  : {web_file}")
    return True


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Buat grafik Matplotlib & laporan HTML dari SQLite.")
    parser.add_argument("--limit", type=int, default=300, help="Jumlah baris terbaru yang ditampilkan")
    parser.add_argument("--power-limit", type=float, default=DEFAULT_POWER_LIMIT_W, help="Garis batas daya (W)")
    parser.add_argument("--temp-limit", type=float, default=DEFAULT_TEMP_LIMIT_C, help="Garis batas suhu (C)")
    args = parser.parse_args()

    generate_all(limit=args.limit, power_limit=args.power_limit, temp_limit=args.temp_limit)
