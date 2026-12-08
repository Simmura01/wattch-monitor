# WATTCH Monitor — ESP32, PZEM-004T v3.0 & DHT11

Sistem monitoring parameter listrik AC (**Tegangan, Arus, Daya, Energi, Faktor Daya**) dan kondisi lingkungan (**Suhu & Kelembapan**) berbasis **ESP32**, **MQTT**, **Python (`paho-mqtt` + `SQLite` + `Matplotlib`)**, dan **Web Dashboard** yang siap di-deploy ke **GitHub Pages**.

> **Mata Kuliah:** TEE-320 Computer Interface — Tugas Perorangan Pengganti UAS  
> **Mahasiswa:** Jasim Muhammad Rafif (`2503321044`) · Kelas EC 3D

---

## Arsitektur Sistem

```mermaid
flowchart LR
    PZEM["PZEM-004T v3.0 (UART)"] --> ESP["ESP32 DevKit"]
    DHT["DHT11 (1-Wire GPIO4)"] --> ESP
    ESP -- "MQTT Publish (JSON / 5s)" --> BROKER["Broker MQTT (EMQX / Mosquitto)"]
    BROKER -- "Subscribe (TCP 1883)" --> PY["Python paho-mqtt"]
    PY -- "INSERT + Alarm Status" --> DB[("SQLite monitoring_listrik.db")]
    DB -- "Matplotlib + HTML" --> REP["Grafik PNG & Laporan Lokal"]
    BROKER -- "Subscribe (WSS 8084)" --> WEB["Web Dashboard (GitHub Pages)"]
```

---

## Struktur Proyek

```text
wattch-monitor/
├── index.html                  # Halaman utama Web Dashboard User View (siap GitHub Pages)
├── data/
│   └── telemetry.json          # Snapshot & konfigurasi stream yang disinkronkan dari backend
├── css/
│   └── styles.css              # Stylesheet modular (Light/Dark theme, responsive)
├── js/
│   ├── config.js               # Konfigurasi internal frontend & definisi metrik
│   ├── mqtt-service.js         # Koneksi stream latar belakang (tanpa UI konfigurasi teknis)
│   ├── simulator.js            # Engine fallback Mode Preview saat hardware offline
│   ├── chart.js                # Renderer grafik Canvas HiDPI + garis batas + tooltip
│   └── app.js                  # State management, KPI cards, meter batas aman, tabel & CSV
├── esp32/
│   ├── test_pzem_dht11/
│   │   └── test_pzem_dht11.ino # Sketch uji cepat PZEM-004T & DHT11 via Serial Monitor
│   └── wattch_esp32/
│       ├── wattch_esp32.ino     # File utama: library, pin, setup(), loop()
│       ├── config.h             # Pengaturan Wi-Fi, broker MQTT, topik, & interval
│       ├── fungsi_wifi_mqtt.ino # Fungsi koneksi Wi-Fi & broker MQTT
│       └── fungsi_sensor.ino    # Fungsi baca PZEM-004T, DHT11, & kirim JSON
├── backend/
│   ├── requirements.txt        # Dependensi Python (paho-mqtt, matplotlib)
│   ├── config.py               # Pusat konfigurasi database, MQTT, & sinkronisasi frontend
│   ├── database.py             # Skema SQLite `monitoring_listrik` & evaluator status
│   ├── mqtt_subscriber.py      # Subscriber paho-mqtt -> SQLite -> sinkron data/telemetry.json
│   ├── generate_report.py      # Generator grafik Matplotlib PNG, HTML lokal, & snapshot JSON
│   ├── test_dummy_data.py      # Generator 120 data uji untuk simulasi backend
│   └── siapkan_pengumpulan.py  # Kemas folder pengumpulan UAS Google Drive otomatis
└── docs/
    ├── wiring-diagram.svg      # Diagram wiring & alur output peringatan
    ├── WIRING.md               # Tabel pin, pembagi tegangan 5V->3.3V, keselamatan AC
    ├── PANDUAN_LENGKAP.md      # Panduan master end-to-end (Wiring -> Test -> MQTT -> GitHub -> UAS)
    ├── PANDUAN_MQTT_GITHUB.md  # Panduan detail MQTTX, Paho MQTT, ESP32 & GitHub Pages
    ├── LAPORAN_PROYEK.md       # Draf laporan proyek akhir (3-6 halaman)
    └── CHECKLIST_UAS.md        # Checklist pengumpulan Google Drive & skrip video demo
```

---

## Quick Start

1. **Rangkai Hardware:** Ikuti panduan di [docs/WIRING.md](docs/WIRING.md) dan [docs/wiring-diagram.svg](docs/wiring-diagram.svg).
2. **Jalankan Backend Python (Pengaturan MQTT terpusat di backend):**
   ```bash
   cd backend
   pip install -r requirements.txt
   python mqtt_subscriber.py --broker broker.emqx.io --topic uas/2503321044/listrik/data
   ```
3. **Uji Tanpa Alat (MQTTX / Dummy Data):**
   - Uji database & grafik: `python test_dummy_data.py`
   - Uji kirim MQTT live: ikuti panduan **MQTTX** di [docs/PANDUAN_MQTT_GITHUB.md](docs/PANDUAN_MQTT_GITHUB.md).
4. **Buka Dashboard Web:**
   - Buka `index.html` atau publish ke **GitHub Pages** — dashboard otomatis memuat `data/telemetry.json` dan mendengarkan stream latar belakang tanpa pengaturan teknis di frontend.

