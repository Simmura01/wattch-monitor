"""Lapisan database SQLite dan logika evaluasi status untuk WATTCH Monitor."""

from __future__ import annotations

import math
import sqlite3
from contextlib import contextmanager
from datetime import datetime
from pathlib import Path
from typing import Any, Iterator

from config import (
    DB_PATH,
    DEFAULT_POWER_LIMIT_W,
    DEFAULT_TEMP_LIMIT_C,
    DEFAULT_VOLTAGE_MAX_V,
    DEFAULT_VOLTAGE_MIN_V,
)

SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS monitoring_listrik (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    waktu TEXT NOT NULL,
    tegangan REAL NOT NULL,
    arus REAL NOT NULL,
    daya REAL NOT NULL,
    energi REAL NOT NULL,
    pf REAL NOT NULL,
    suhu REAL NOT NULL,
    kelembapan REAL NOT NULL,
    status TEXT NOT NULL
);
"""


@contextmanager
def get_connection(db_path: Path = DB_PATH) -> Iterator[sqlite3.Connection]:
    """Membuka koneksi SQLite, memastikan tabel siap, dan menutup koneksi dengan aman."""
    db_path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(db_path)
    conn.row_factory = sqlite3.Row
    try:
        conn.execute(SCHEMA_SQL)
        conn.commit()
        yield conn
    finally:
        conn.close()


def init_db(db_path: Path = DB_PATH) -> None:
    """Inisialisasi tabel monitoring_listrik."""
    with get_connection(db_path):
        pass


def _parse_float(raw: dict[str, Any], *keys: str, default: float | None = None) -> float:
    for key in keys:
        if key in raw and raw[key] is not None:
            val = float(raw[key])
            if math.isnan(val) or math.isinf(val):
                raise ValueError(f"Nilai tidak valid (NaN/Inf) pada field '{key}'")
            return val
    if default is not None:
        return default
    raise KeyError(f"Field wajib tidak ditemukan: {keys[0]}")


def normalize_reading(raw: dict[str, Any]) -> dict[str, float]:
    """Menormalisasi dan memvalidasi payload JSON dari ESP32 atau MQTTX."""
    return {
        "tegangan": _parse_float(raw, "tegangan", "voltage", "v"),
        "arus": _parse_float(raw, "arus", "current", "a", default=0.0),
        "daya": _parse_float(raw, "daya", "power", "p"),
        "energi": _parse_float(raw, "energi", "energy", "kwh", default=0.0),
        "pf": _parse_float(raw, "pf", "power_factor", default=0.0),
        "suhu": _parse_float(raw, "suhu", "temperature", "t"),
        "kelembapan": _parse_float(raw, "kelembapan", "humidity", "hu", default=0.0),
    }


def evaluate_status(
    reading: dict[str, float],
    power_limit: float = DEFAULT_POWER_LIMIT_W,
    temp_limit: float = DEFAULT_TEMP_LIMIT_C,
    voltage_min: float = DEFAULT_VOLTAGE_MIN_V,
    voltage_max: float = DEFAULT_VOLTAGE_MAX_V,
) -> str:
    """Menentukan status NORMAL / ALARM_* sesuai aturan pada Proposal Bab H."""
    if reading["daya"] > power_limit:
        return "ALARM_DAYA"
    if reading["tegangan"] < voltage_min or reading["tegangan"] > voltage_max:
        return "ALARM_TEGANGAN"
    if reading["suhu"] >= temp_limit:
        return "ALARM_SUHU"
    return "NORMAL"


def insert_reading(
    reading: dict[str, float],
    status: str,
    timestamp_str: str | None = None,
    db_path: Path = DB_PATH,
) -> tuple[int, int]:
    """Menyimpan 1 baris pembacaan ke SQLite. Mengembalikan (row_id, total_rows)."""
    waktu = timestamp_str or datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    with get_connection(db_path) as conn:
        cursor = conn.execute(
            """
            INSERT INTO monitoring_listrik
                (waktu, tegangan, arus, daya, energi, pf, suhu, kelembapan, status)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                waktu,
                round(reading["tegangan"], 2),
                round(reading["arus"], 3),
                round(reading["daya"], 2),
                round(reading["energi"], 4),
                round(reading["pf"], 2),
                round(reading["suhu"], 2),
                round(reading["kelembapan"], 1),
                status,
            ),
        )
        total = conn.execute("SELECT COUNT(*) FROM monitoring_listrik").fetchone()[0]
        conn.commit()
        return int(cursor.lastrowid), int(total)


def fetch_recent_rows(limit: int = 200, db_path: Path = DB_PATH) -> list[dict[str, Any]]:
    """Mengambil N baris terbaru (diurutkan kronologis dari lama ke baru untuk grafik)."""
    with get_connection(db_path) as conn:
        rows = conn.execute(
            """
            SELECT id, waktu, tegangan, arus, daya, energi, pf, suhu, kelembapan, status
            FROM monitoring_listrik
            ORDER BY id DESC
            LIMIT ?
            """,
            (limit,),
        ).fetchall()
    return [dict(row) for row in reversed(rows)]


def get_summary_stats(db_path: Path = DB_PATH) -> dict[str, Any]:
    """Mengambil statistik ringkas seluruh data di database."""
    with get_connection(db_path) as conn:
        row = conn.execute(
            """
            SELECT
                COUNT(*) AS total_rows,
                SUM(CASE WHEN status != 'NORMAL' THEN 1 ELSE 0 END) AS total_alarms,
                MAX(daya) AS max_power,
                MAX(suhu) AS max_temp,
                MIN(tegangan) AS min_voltage,
                MAX(tegangan) AS max_voltage
            FROM monitoring_listrik
            """
        ).fetchone()
    return dict(row) if row else {}
