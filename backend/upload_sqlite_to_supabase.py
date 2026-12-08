"""Mengunggah seluruh data yang sudah ada di SQLite lokal ke tabel Supabase."""

from __future__ import annotations

import sys

from config import DB_PATH, SUPABASE_URL
from database import fetch_recent_rows
from supabase_sync import is_supabase_configured, push_batch_rows


def main() -> int:
    if not is_supabase_configured():
        print("[ERROR] File backend/.env belum diisi SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY.")
        print("        Salin backend/.env.example menjadi backend/.env lalu isi key Anda.")
        return 1

    rows = fetch_recent_rows(limit=1000, db_path=DB_PATH)
    if not rows:
        print(f"[INFO] Database SQLite kosong: {DB_PATH}")
        return 0

    print(f"[SYNC] Mengunggah {len(rows)} baris dari SQLite ke {SUPABASE_URL}...")
    sent, message = push_batch_rows(rows)
    print(f"[SYNC] Selesai: {sent}/{len(rows)} baris terkirim ({message})")
    return 0 if sent == len(rows) else 1


if __name__ == "__main__":
    sys.exit(main())
