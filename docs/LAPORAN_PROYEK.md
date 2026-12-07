# LAPORAN MINI PROJECT: DARI SENSOR SAMPAI WEB

**Mata Kuliah:** TEE-320 Computer Interface *(Tugas Perorangan Pengganti UAS)*  
**Judul Project:** Monitoring Listrik (Tegangan, Arus, Daya, dan Energi) serta Suhu Berbasis ESP32 dan PZEM-004T ke Halaman Web  

---

## 1. Identitas Mahasiswa

| Item | Keterangan |
| :--- | :--- |
| **Nama** | Jasim Muhammad Rafif |
| **NIM** | 2503321044 |
| **Kelas** | EC 3D |
| **Repositori / Web** | *(Isi link GitHub & GitHub Pages Anda di sini)* |

---

## 2. Blok Diagram Sistem

```mermaid
flowchart LR
    PZEM["PZEM-004T v3.0 (UART + Pembagi Tegangan)"] --> ESP["ESP32 DevKit"]
    DHT["DHT11 (1-Wire GPIO4)"] --> ESP
    ESP -- "Publish JSON / 5s (Wi-Fi)" --> MQTT["Broker MQTT (Mosquitto / EMQX)"]
    MQTT -- "Subscribe" --> PY["Python (paho-mqtt)"]
    PY -- "Evaluasi Status & INSERT" --> DB[("SQLite: monitoring_listrik")]
    DB -- "Generate HTML & PNG" --> OUT["HTML Tabel + Grafik Matplotlib (PNG) + Web"]
```

---

## 3. Foto Rangkaian Hardware

*(Tempelkan 1–2 foto rangkaian asli Anda di sini saat menyusun file Word/PDF:)*
- **Foto 1:** Rangkaian ESP32 + Pembagi Tegangan (`1 kΩ + 2 kΩ`) + DHT11 di breadboard.
- **Foto 2:** Sisi AC 220V (CT Coil pada 1 kabel Fasa `L`, pengaman MCB/sekring, dan beban uji lampu/kipas).

**Ringkasan Koneksi Pin:**
- `PZEM TX (5V)` → Pembagi Tegangan (`1 kΩ` + `2 kΩ`, ~3,33V) → `ESP32 GPIO 16 (RX2)`
- `PZEM RX` ← `ESP32 GPIO 17 (TX2)`
- `DHT11 DATA` → `ESP32 GPIO 4` (`3V3`, `GND`)

---

## 4. Penjelasan Singkat Cara Kerja

ESP32 membaca parameter listrik AC (tegangan, arus, daya, energi, dan faktor daya) dari **PZEM-004T v3.0** melalui komunikasi UART2 (`GPIO 16/17`) serta membaca suhu dan kelembapan dari **DHT11** pada pin `GPIO 4` setiap **5 detik**, lalu menampilkannya ke Serial Monitor. Data yang valid dikemas dalam format **JSON** dan dikirim (*publish*) melalui Wi-Fi ke broker **MQTT** pada topik `uas/listrik/data`. Program **Python (`paho-mqtt`)** yang berlangganan (*subscribe*) pada topik tersebut menerima data, menambahkan waktu pencatatan komputer (`YYYY-MM-DD HH:MM:SS`), menentukan status peringatan (`NORMAL`, `ALARM_DAYA`, `ALARM_SUHU`, atau `ALARM_TEGANGAN`), lalu menyimpannya ke database **SQLite** pada tabel `monitoring_listrik`. Secara berkala, skrip Python membaca database untuk menghasilkan grafik **Matplotlib (PNG)** dan file **HTML** berisi tabel data berwarna, sementara dashboard web (`index.html`) juga dapat memantau data secara real-time.

---

## 5. Cuplikan Kode Penting

### A. ESP32 — Pembacaan PZEM-004T & DHT11 serta Publish JSON (`wattch_esp32.ino`)
```cpp
float voltage = pzem.voltage();
float current = pzem.current();
float power   = pzem.power();
float energy  = pzem.energy();
float pf      = pzem.pf();
float temp    = dht.readTemperature();
float hum     = dht.readHumidity();

snprintf(payload, sizeof(payload),
  "{\"tegangan\":%.1f,\"arus\":%.3f,\"daya\":%.1f,\"energi\":%.4f,\"pf\":%.2f,\"suhu\":%.1f,\"kelembapan\":%.1f}",
  voltage, current, power, energy, pf, temp, hum);
mqttClient.publish(MQTT_TOPIC, payload);
```

### B. Python — Subscriber MQTT, Evaluasi Alarm & Simpan SQLite (`database.py` & `mqtt_subscriber.py`)
```python
def evaluate_status(reading, power_limit=100.0, temp_limit=40.0, voltage_min=198.0, voltage_max=231.0):
    if reading["daya"] > power_limit:
        return "ALARM_DAYA"
    if reading["tegangan"] < voltage_min or reading["tegangan"] > voltage_max:
        return "ALARM_TEGANGAN"
    if reading["suhu"] >= temp_limit:
        return "ALARM_SUHU"
    return "NORMAL"
```

---

## 6. Hasil Uji (End-to-End Minimal 10 Menit / ≥ 100 Baris)

| Parameter Pengujian | Hasil yang Diperoleh *(Isi setelah uji alat)* |
| :--- | :--- |
| Durasi pengujian | `10 menit` (interval 5 detik) |
| Total baris tersimpan di SQLite | `... baris` *(target ≥ 100 baris)* |
| Rentang tegangan terukur | `... V – ... V` |
| Daya beban normal vs uji alarm | `... W` / `... W` |
| Status yang berhasil diuji | `NORMAL`, `ALARM_DAYA`, `...` |

**Lampiran Screenshot (masukkan ke dokumen Word/PDF):**
1. Screenshot **Serial Monitor** Arduino IDE menampilkan pembacaan PZEM-004T, DHT11, dan JSON.
2. Screenshot **DB Browser for SQLite** menampilkan tabel `monitoring_listrik` (≥ 100 baris).
3. Screenshot **Halaman HTML / Web Dashboard** menampilkan tabel status berwarna.
4. Gambar **Grafik Matplotlib (`grafik_monitoring.png`)** daya dan suhu terhadap waktu.

---

## 7. Referensi
1. Jakub Mandula, *PZEM004Tv30 Arduino Library* (`https://github.com/mandulaj/PZEM-004T-v30`).
2. Adafruit, *DHT Sensor Library* (`https://github.com/adafruit/DHT-sensor-library`).
3. Nick O'Leary, *PubSubClient MQTT Library for Arduino* (`https://pubsubclient.knolleary.net/`).
4. Eclipse Foundation, *Eclipse Paho MQTT Python Client* (`https://eclipse.dev/paho/`).
5. EMQX, *MQTTX Client & Public Broker Documentation* (`https://mqttx.app/`).
