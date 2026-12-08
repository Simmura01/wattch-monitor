"""Sinkronisasi data sensor ke Supabase REST API (menggunakan library bawaan Python)."""

from __future__ import annotations

import json
import urllib.error
import urllib.request
from typing import Any

from config import SUPABASE_SERVICE_ROLE_KEY, SUPABASE_TABLE, SUPABASE_URL


def is_supabase_configured() -> bool:
    return bool(SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY and "PROJECT_ID_ANDA" not in SUPABASE_URL)


def _build_row_payload(reading: dict[str, Any], status: str, timestamp_str: str) -> dict[str, Any]:
    return {
        "waktu": timestamp_str,
        "tegangan": round(float(reading["tegangan"]), 2),
        "arus": round(float(reading["arus"]), 3),
        "daya": round(float(reading["daya"]), 2),
        "energi": round(float(reading["energi"]), 4),
        "pf": round(float(reading["pf"]), 2),
        "suhu": round(float(reading["suhu"]), 2),
        "kelembapan": round(float(reading["kelembapan"]), 1),
        "status": status,
    }


def _post_rows(rows: list[dict[str, Any]]) -> tuple[bool, str]:
    if not is_supabase_configured():
        return False, "Supabase belum dikonfigurasi di backend/.env"

    endpoint = f"{SUPABASE_URL}/rest/v1/{SUPABASE_TABLE}"
    body = json.dumps(rows).encode("utf-8")
    headers = {
        "apikey": SUPABASE_SERVICE_ROLE_KEY,
        "Content-Type": "application/json",
        "Prefer": "return=minimal",
    }
    if SUPABASE_SERVICE_ROLE_KEY.startswith("eyJ"):
        headers["Authorization"] = f"Bearer {SUPABASE_SERVICE_ROLE_KEY}"

    req = urllib.request.Request(
        endpoint,
        data=body,
        method="POST",
        headers=headers,
    )

    try:
        with urllib.request.urlopen(req, timeout=8) as resp:
            if 200 <= resp.status < 300:
                return True, f"OK ({len(rows)} baris)"
            return False, f"HTTP {resp.status}"
    except urllib.error.HTTPError as exc:
        detail = exc.read().decode("utf-8", errors="replace")
        return False, f"HTTP {exc.code}: {detail}"
    except Exception as exc:
        return False, str(exc)


def push_single_reading(reading: dict[str, Any], status: str, timestamp_str: str) -> tuple[bool, str]:
    """Mengirim 1 baris pembacaan sensor terbaru ke Supabase."""
    row = _build_row_payload(reading, status=status, timestamp_str=timestamp_str)
    return _post_rows([row])


def push_batch_rows(rows: list[dict[str, Any]], chunk_size: int = 100) -> tuple[int, str]:
    """Mengirim banyak baris (misalnya dari SQLite) ke Supabase secara bertahap."""
    if not rows:
        return 0, "Tidak ada data untuk diunggah."

    sent = 0
    for idx in range(0, len(rows), chunk_size):
        chunk = [
            _build_row_payload(r, status=r["status"], timestamp_str=r["waktu"])
            for r in rows[idx : idx + chunk_size]
        ]
        ok, msg = _post_rows(chunk)
        if not ok:
            return sent, msg
        sent += len(chunk)
    return sent, "Semua data berhasil diunggah."
