"""Generator data dummy (120 baris) untuk menguji SQLite, grafik Matplotlib, dan impor web."""

from __future__ import annotations

import random
from datetime import datetime, timedelta

from config import DB_PATH
from database import evaluate_status, init_db, insert_reading
from generate_report import generate_all


def seed_dummy_data(rows_count: int = 120) -> None:
    init_db(DB_PATH)
    start_time = datetime.now() - timedelta(seconds=rows_count * 5)

    voltage = 221.0
    temp = 30.2
    humidity = 62.0
    energy = 0.0

    for idx in range(rows_count):
        # Sisipkan skenario uji beban berlebih (baris 40-52) dan tegangan drop (baris 80-88)
        if 40 <= idx <= 52:
            target_power = 155.0
            target_voltage = 219.0
        elif 80 <= idx <= 88:
            target_power = 62.0
            target_voltage = 191.0
        else:
            target_power = 60.0
            target_voltage = 221.0

        voltage += (target_voltage - voltage) * 0.35 + random.uniform(-1.0, 1.0)
        pf = round(random.uniform(0.84, 0.93), 2)
        power = max(0.0, target_power * random.uniform(0.96, 1.04))
        current = power / (voltage * pf) if voltage > 0 and pf > 0 else 0.0
        temp += (28.0 + power * 0.065 - temp) * 0.14 + random.uniform(-0.15, 0.15)
        humidity = min(85.0, max(35.0, humidity + random.uniform(-0.4, 0.4)))
        energy += (power * 5.0) / 3_600_000.0

        reading = {
            "tegangan": voltage,
            "arus": current,
            "daya": power,
            "energi": energy,
            "pf": pf,
            "suhu": temp,
            "kelembapan": humidity,
        }
        status = evaluate_status(reading)
        ts = (start_time + timedelta(seconds=idx * 5)).strftime("%Y-%m-%d %H:%M:%S")
        insert_reading(reading, status=status, timestamp_str=ts, db_path=DB_PATH)

    print(f"[DUMMY] Berhasil memasukkan {rows_count} baris data uji ke {DB_PATH}")
    generate_all(db_path=DB_PATH)


if __name__ == "__main__":
    seed_dummy_data(120)
