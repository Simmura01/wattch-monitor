"""Mengemas seluruh berkas wajib pengumpulan UAS ke folder Project_SensorWeb_Jasim_Muhammad_Rafif_2503321044."""

from __future__ import annotations

import shutil
from pathlib import Path

from config import CHART_PATH, DB_PATH, LOCAL_HTML_PATH, PROJECT_ROOT
from database import get_summary_stats
from generate_report import generate_all

SUBMISSION_DIR_NAME = "Project_SensorWeb_Jasim_Muhammad_Rafif_2503321044"


def package_submission(target_parent: Path | None = None) -> Path:
    parent = target_parent or PROJECT_ROOT.parent
    dest = parent / SUBMISSION_DIR_NAME
    if dest.exists():
        shutil.rmtree(dest)

    (dest / "esp32").mkdir(parents=True, exist_ok=True)
    (dest / "python").mkdir(parents=True, exist_ok=True)
    (dest / "database").mkdir(parents=True, exist_ok=True)
    (dest / "html_lokal").mkdir(parents=True, exist_ok=True)
    (dest / "web_github").mkdir(parents=True, exist_ok=True)

    # 1. Kode ESP32 (.ino)
    shutil.copy2(PROJECT_ROOT / "esp32" / "wattch_esp32" / "wattch_esp32.ino", dest / "esp32" / "wattch_esp32.ino")
    shutil.copy2(PROJECT_ROOT / "esp32" / "test_pzem_dht11" / "test_pzem_dht11.ino", dest / "esp32" / "test_pzem_dht11.ino")

    # 2. Kode Python (.py)
    for py_name in ["config.py", "database.py", "mqtt_subscriber.py", "generate_report.py", "test_dummy_data.py", "requirements.txt"]:
        shutil.copy2(PROJECT_ROOT / "backend" / py_name, dest / "python" / py_name)

    # 3. Database contoh (.db) & HTML/Grafik hasil generate Python
    if DB_PATH.exists():
        generate_all(db_path=DB_PATH)
        stats = get_summary_stats(db_path=DB_PATH)
        total_rows = stats.get("total_rows", 0) or 0
        shutil.copy2(DB_PATH, dest / "database" / DB_PATH.name)
        print(f"[PACK] Database disalin ({total_rows} baris).")
        if total_rows < 100:
            print("[PERINGATAN] Jumlah baris database masih < 100 (target proposal: >= 100 baris uji 10 menit).")
    else:
        print("[PERINGATAN] Database SQLite belum ditemukan. Jalankan mqtt_subscriber.py atau test_dummy_data.py terlebih dahulu.")

    if LOCAL_HTML_PATH.exists():
        shutil.copy2(LOCAL_HTML_PATH, dest / "html_lokal" / LOCAL_HTML_PATH.name)
    if CHART_PATH.exists():
        shutil.copy2(CHART_PATH, dest / "html_lokal" / CHART_PATH.name)

    # 4. Salinan Web Dashboard lengkap (GitHub Pages)
    shutil.copy2(PROJECT_ROOT / "index.html", dest / "web_github" / "index.html")
    shutil.copytree(PROJECT_ROOT / "css", dest / "web_github" / "css")
    shutil.copytree(PROJECT_ROOT / "js", dest / "web_github" / "js")
    shutil.copytree(PROJECT_ROOT / "data", dest / "web_github" / "data")

    print(f"[PACK] Folder pengumpulan siap di: {dest}")
    return dest


if __name__ == "__main__":
    package_submission()
