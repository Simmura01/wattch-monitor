"""Konfigurasi terpusat untuk backend dan sinkronisasi frontend WATTCH Monitor."""

from __future__ import annotations

import os
import re
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = BASE_DIR.parent
DATA_DIR = BASE_DIR / "data"
OUTPUT_DIR = BASE_DIR / "output"

DB_PATH = DATA_DIR / "monitoring_listrik.db"
CHART_PATH = OUTPUT_DIR / "grafik_monitoring.png"
LOCAL_HTML_PATH = OUTPUT_DIR / "laporan_lokal.html"
JSON_EXPORT_PATH = OUTPUT_DIR / "data_export.json"

# File snapshot & konfigurasi stream yang dibaca otomatis oleh Web Frontend (GitHub Pages)
WEB_SNAPSHOT_PATH = PROJECT_ROOT / "data" / "telemetry.json"


def _load_env_file(env_path: Path) -> None:
    """Membaca variabel dari backend/.env secara ringan tanpa library tambahan."""
    if not env_path.exists():
        return
    for raw_line in env_path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        key = key.strip()
        value = value.strip().strip('"').strip("'")
        if key and key not in os.environ:
            os.environ[key] = value


_load_env_file(BASE_DIR / ".env")

# Pengaturan Supabase (opsional; diisi di backend/.env)
_raw_supabase_url = os.environ.get("SUPABASE_URL", "").strip().rstrip("/")
SUPABASE_URL = re.sub(r"/rest/v1/?$", "", _raw_supabase_url)
SUPABASE_SERVICE_ROLE_KEY = os.environ.get("SUPABASE_SERVICE_ROLE_KEY", "").strip()
SUPABASE_TABLE = "monitoring_listrik"

# Pengaturan Broker MQTT (dikelola terpusat di backend)
DEFAULT_MQTT_BROKER = "broker.emqx.io"
DEFAULT_MQTT_PORT = 1883
DEFAULT_MQTT_WS_URL = "wss://broker.emqx.io:8084/mqtt"
DEFAULT_MQTT_TOPIC = "uas/listrik/data"

# Batas Alarm Default (Proposal Bab H)
DEFAULT_POWER_LIMIT_W = 100.0
DEFAULT_TEMP_LIMIT_C = 40.0
DEFAULT_VOLTAGE_MIN_V = 198.0
DEFAULT_VOLTAGE_MAX_V = 231.0


def resolve_ws_url(broker_host: str, explicit_ws_url: str | None = None) -> str:
    """Menentukan URL WebSocket MQTT untuk frontend berdasarkan broker backend."""
    if explicit_ws_url:
        return explicit_ws_url
    host = broker_host.strip().lower()
    if host in {"127.0.0.1", "localhost"}:
        return "ws://localhost:9001"
    if "hivemq" in host:
        return "wss://broker.hivemq.com:8884/mqtt"
    return f"wss://{host}:8084/mqtt"
