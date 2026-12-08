"""Subscriber MQTT (paho-mqtt) yang menyimpan data sensor ke SQLite dan menyinkronkan web snapshot."""

from __future__ import annotations

import argparse
import json
import sys
from datetime import datetime

import paho.mqtt.client as mqtt

from config import (
    DB_PATH,
    DEFAULT_MQTT_BROKER,
    DEFAULT_MQTT_PORT,
    DEFAULT_MQTT_TOPIC,
    DEFAULT_POWER_LIMIT_W,
    DEFAULT_TEMP_LIMIT_C,
    WEB_SNAPSHOT_PATH,
    resolve_ws_url,
)
from database import evaluate_status, fetch_recent_rows, init_db, insert_reading, normalize_reading
from generate_report import export_web_snapshot, generate_all
from supabase_sync import is_supabase_configured, push_single_reading


def build_mqtt_client() -> mqtt.Client:
    """Membuat client paho-mqtt kompatibel untuk versi 2.x maupun 1.x."""
    if hasattr(mqtt, "CallbackAPIVersion"):
        return mqtt.Client(mqtt.CallbackAPIVersion.VERSION2)
    return mqtt.Client()


def main() -> int:
    parser = argparse.ArgumentParser(description="Subscriber paho-mqtt -> SQLite WATTCH Monitor")
    parser.add_argument("--broker", default=DEFAULT_MQTT_BROKER, help="Host broker MQTT (mis. broker.emqx.io atau 127.0.0.1)")
    parser.add_argument("--port", type=int, default=DEFAULT_MQTT_PORT, help="Port TCP broker MQTT (default: 1883)")
    parser.add_argument("--ws-url", default=None, help="Override WebSocket URL untuk sinkronisasi frontend")
    parser.add_argument("--topic", default=DEFAULT_MQTT_TOPIC, help="Topik MQTT (default: uas/listrik/data)")
    parser.add_argument("--power-limit", type=float, default=DEFAULT_POWER_LIMIT_W, help="Batas daya alarm (Watt)")
    parser.add_argument("--temp-limit", type=float, default=DEFAULT_TEMP_LIMIT_C, help="Batas suhu alarm (Celcius)")
    parser.add_argument("--report-every", type=int, default=5, help="Perbarui grafik & HTML setiap N data masuk (0 = hanya saat exit)")
    args = parser.parse_args()

    ws_url = resolve_ws_url(args.broker, args.ws_url)
    init_db(DB_PATH)

    # Sinkronkan pengaturan MQTT backend ke data/telemetry.json sejak awal
    existing_rows = fetch_recent_rows(limit=300, db_path=DB_PATH)
    export_web_snapshot(
        existing_rows,
        WEB_SNAPSHOT_PATH,
        ws_url=ws_url,
        topic=args.topic,
        power_limit=args.power_limit,
        temp_limit=args.temp_limit,
    )

    print(f"[DB] SQLite siap di       : {DB_PATH}")
    print(f"[CLOUD] Supabase          : {'AKTIF' if is_supabase_configured() else 'Nonaktif (isi backend/.env untuk aktifkan)'}")
    print(f"[SYNC] Web snapshot/stream: {WEB_SNAPSHOT_PATH} ({ws_url} | {args.topic})")
    print(f"[CFG] Batas alarm         : Daya > {args.power_limit} W | Suhu >= {args.temp_limit} C | Tegangan 198-231 V")

    client = build_mqtt_client()

    def on_connect(client_obj, userdata, flags, reason_code, properties=None):
        if reason_code == 0:
            print(f"[MQTT] Terhubung ke {args.broker}:{args.port}")
            client_obj.subscribe(args.topic)
            print(f"[MQTT] Subscribe topik: {args.topic}")
            print("[INFO] Menunggu data JSON dari ESP32 / MQTTX... (tekan Ctrl+C untuk berhenti)")
        else:
            print(f"[MQTT] Gagal terhubung, kode={reason_code}")

    def on_message(client_obj, userdata, msg):
        raw_text = msg.payload.decode("utf-8", errors="replace").strip()
        try:
            payload = json.loads(raw_text)
            reading = normalize_reading(payload)
        except Exception as exc:
            print(f"[SKIP] Payload tidak valid ({exc}): {raw_text}")
            return

        status = evaluate_status(
            reading,
            power_limit=args.power_limit,
            temp_limit=args.temp_limit,
        )
        timestamp_str = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        row_id, total_rows = insert_reading(reading, status=status, timestamp_str=timestamp_str, db_path=DB_PATH)

        print(
            f"[{total_rows:03d}] {timestamp_str} | "
            f"V={reading['tegangan']:.1f}V I={reading['arus']:.3f}A "
            f"P={reading['daya']:.1f}W E={reading['energi']:.4f}kWh "
            f"PF={reading['pf']:.2f} T={reading['suhu']:.1f}C RH={reading['kelembapan']:.0f}% "
            f"| {status} (id={row_id})"
        )

        if is_supabase_configured():
            ok, sb_msg = push_single_reading(reading, status=status, timestamp_str=timestamp_str)
            if not ok:
                print(f"[SUPABASE] Gagal sinkron: {sb_msg}")

        if args.report_every > 0 and total_rows % args.report_every == 0:
            generate_all(
                db_path=DB_PATH,
                power_limit=args.power_limit,
                temp_limit=args.temp_limit,
                ws_url=ws_url,
                topic=args.topic,
            )

    client.on_connect = on_connect
    client.on_message = on_message

    try:
        client.connect(args.broker, args.port, keepalive=60)
        client.loop_forever()
    except KeyboardInterrupt:
        print("\n[INFO] Dihentikan oleh pengguna. Membuat laporan akhir...")
        generate_all(
            db_path=DB_PATH,
            power_limit=args.power_limit,
            temp_limit=args.temp_limit,
            ws_url=ws_url,
            topic=args.topic,
        )
        client.disconnect()
        return 0
    except Exception as exc:
        print(f"[ERROR] Tidak dapat terhubung ke broker {args.broker}:{args.port} -> {exc}")
        return 1


if __name__ == "__main__":
    sys.exit(main())
