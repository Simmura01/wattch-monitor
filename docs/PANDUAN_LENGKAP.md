# Panduan Lengkap dari Awal sampai Pengumpulan UAS — WATTCH Monitor

Panduan ini merangkum seluruh tahapan pengerjaan **WATTCH Monitor (ESP32 + PZEM-004T v3.0 + DHT11 → MQTT → Python → SQLite → Web / GitHub Pages)** secara berurutan dari perakitan hardware sampai pengumpulan Google Drive.

---

## Peta Alur Sistem

```text
[PZEM-004T v3.0] ──(UART GPIO 16/17)──┐
                                      ▼
[DHT11] ──────────(1-Wire GPIO 4)──> [ESP32] ──(Wi-Fi Publish JSON / 5 detik)──> [Broker MQTT]
                                                                                     │
         ┌───────────────────────────────────────────────────────────────────────────┴─────────────────────────┐
         ▼ (TCP Port 1883)                                                                                     ▼ (WSS Port 8084)
[Python paho-mqtt] ──> [Evaluasi Alarm & SQLite] ──> [Grafik PNG + laporan_lokal.html]             [Web Dashboard GitHub Pages]
```

> **Catatan Penting Arsitektur:**
> - **Seluruh pengaturan MQTT berada di backend** (`backend/config.py` / argumen CLI `mqtt_subscriber.py`) yang otomatis disinkronkan ke `data/telemetry.json`.
> - **Tampilan web (`index.html`) bersifat User View** — pengunjung tidak perlu mengisi broker atau topik di halaman web.

---

## Tahap 1: Perakitan Hardware (Wiring)

Ikuti skema visual di [wiring-diagram.svg](wiring-diagram.svg) dan detail perhitungan di [WIRING.md](WIRING.md).

### 1.1 Sisi Tegangan Rendah (DC 3.3V / 5V)
| Komponen | Pin Komponen | Perantara | Pin ESP32 DevKit |
| :--- | :--- | :--- | :--- |
| **PZEM-004T v3.0** | `5V` | Langsung | `VIN (5V)` |
| **PZEM-004T v3.0** | `GND` | Langsung | `GND` |
| **PZEM-004T v3.0** | `RX` | Langsung | `GPIO 17 (TX2)` |
| **PZEM-004T v3.0** | `TX` | **Pembagi Tegangan (`R1 = 1 kΩ`, `R2 = 2 kΩ`)** | `GPIO 16 (RX2)` *(~3,33 V)* |
| **DHT11** | `VCC (+)` | Langsung | `3V3` |
| **DHT11** | `DATA` | Pull-up `10 kΩ` ke `3V3` *(khusus 4-pin polos)* | `GPIO 4` |
| **DHT11** | `GND (-)` | Langsung | `GND` |

Skema pembagi tegangan jalur `PZEM TX → GPIO 16`:
```text
PZEM TX (5V) ────[ R1 = 1 kΩ ]────┬────> ESP32 GPIO 16 (RX2) [~3,33 V]
                                  │
                            [ R2 = 2 kΩ ]
                                  │
                                 GND
```

### 1.2 Sisi Tegangan Tinggi (AC 220V) — Wajib Hati-Hati!
1. Pastikan steker **belum dicolokkan ke stopkontak** saat merangkai.
2. Pasang pengaman **MCB atau sekring** pada jalur Fasa (`L`).
3. Hubungkan terminal AC input PZEM (2 sekrup kiri) secara paralel ke `L` dan `N`.
4. Pasang soket **CT Coil 100A** ke 2 sekrup kanan PZEM.
5. **HANYA masukkan 1 kabel saja (kabel Fasa `L`)** melewati lubang CT Coil menuju beban uji (lampu/kipas). Jika `L` dan `N` masuk bersamaan, arus terbaca `0 A`.

---

## Tahap 2: Persiapan Arduino IDE & Uji Sensor via Serial Monitor

### 2.1 Pasang Board & Library Gratis
1. Buka **Arduino IDE** → pastikan board **ESP32** sudah terpasang di *Boards Manager* (pilih **ESP32 Dev Module**).
2. Buka **Library Manager** (`Ctrl + Shift + I`), pasang **3 library berikut**:
   - **`PZEM-004T-v30`** oleh **Jakub Mandula** *(jangan tertukar dengan `PZEM004T` oleh olehs)*
   - **`DHT sensor library`** oleh **Adafruit** *(klik **Install all** agar `Adafruit Unified Sensor` ikut terpasang)*
   - **`PubSubClient`** oleh **Nick O'Leary**

### 2.2 Uji Pembacaan Sensor (Tanpa Wi-Fi & MQTT)
1. Buka file [test_pzem_dht11.ino](../esp32/test_pzem_dht11/test_pzem_dht11.ino).
2. Pilih Board & Port COM ESP32 → klik **Upload**.
3. Buka **Serial Monitor** pada baudrate **`115200`**.
4. Pastikan `[PZEM-004T] STATUS: OK` dan `[DHT11] STATUS: OK` muncul.
   - *Jika PZEM masih `NaN`:* pastikan terminal AC PZEM sudah tersambung ke AC 220V (jika hanya lewat USB, chip ukur PZEM tidak aktif sehingga selalu `NaN`) dan cek pembagi tegangan di `GPIO 16`.
   - *Jika DHT11 masih `NaN`:* cek `GPIO 4`, `3V3`, `GND`, dan resistor pull-up `10 kΩ` bila memakai sensor 4-pin polos.

---

## Tahap 3: Setup Backend Python (`paho-mqtt` + `SQLite` + `Matplotlib`)

Buka PowerShell di folder `backend`:
```powershell
cd "C:\Jasim\Semester 3\Antarmuka Komputer\project\wattch-monitor\backend"
pip install -r requirements.txt
```

### 3.1 Uji Pipeline Database & Grafik (Pakai Data Dummy)
Untuk memastikan SQLite, Matplotlib PNG, dan HTML lokal berjalan mulus sebelum uji alat:
```powershell
python test_dummy_data.py
```
Cek hasil yang otomatis dibuat di `backend\output\`:
- `grafik_monitoring.png` — grafik Daya & Suhu + titik merah/oranye penanda alarm.
- `laporan_lokal.html` — buka di Chrome/Edge untuk melihat tabel status berwarna (auto-refresh 5 detik).
- `data_export.json` — ekspor data mentah.

> **Penting:** Sebelum melakukan pengambilan data asli dengan ESP32, hapus database dummy agar data bersih dari baris 1:
> ```powershell
> Remove-Item "C:\Jasim\Semester 3\Antarmuka Komputer\project\wattch-monitor\backend\data\monitoring_listrik.db" -ErrorAction SilentlyContinue
> ```

### 3.2 Jalankan Subscriber `paho-mqtt`
Pilih salah satu mode broker:
- **Mode Broker Publik Gratis (`broker.emqx.io` — disarankan untuk GitHub Pages Live):**
  ```powershell
  python mqtt_subscriber.py --broker broker.emqx.io --topic uas/2503321044/listrik/data
  ```
- **Mode Broker Lokal Mosquitto (sesuai skenario offline penuh di proposal):**
  ```powershell
  python mqtt_subscriber.py --broker 127.0.0.1 --topic uas/listrik/data
  ```

Saat perintah ini berjalan, backend otomatis menyinkronkan konfigurasi stream (`wsUrl` & `topic`) dan data terbaru ke file `data/telemetry.json`.

---

## Tahap 4: Uji Coba Alur MQTT Gratis Menggunakan MQTTX

Sebelum atau sesudah menyalakan ESP32, Anda bisa menguji alur MQTT → Python → SQLite → Web memakai **MQTTX Desktop** (gratis di [mqttx.app](https://mqttx.app/)):

1. Buka **MQTTX** → klik **`+ New Connection`**.
2. Isi:
   - **Name**: `WATTCH Test`
   - **Host**: `mqtt://broker.emqx.io` *(atau `mqtt://127.0.0.1` jika Mosquitto lokal)*
   - **Port**: `1883`
3. Klik **`Connect`**.
4. Klik **`+ New Subscription`**, masukkan topik **`uas/2503321044/listrik/data`** → **Confirm**.
5. Di panel kanan bawah MQTTX, atur **Topic** ke `uas/2503321044/listrik/data` dan format payload ke **`JSON`**.
6. Kirim data normal:
   ```json
   {
     "tegangan": 221.4,
     "arus": 0.315,
     "daya": 62.5,
     "energi": 0.0142,
     "pf": 0.90,
     "suhu": 31.2,
     "kelembapan": 63.0
   }
   ```
   Cek terminal `mqtt_subscriber.py` — data akan langsung tercetak dengan status `NORMAL` dan tersimpan ke SQLite.
7. Kirim data uji alarm (ubah `"daya": 145.0`) → pastikan Python mencatat `ALARM_DAYA` dan web menampilkan status `ALARM DAYA`.

---

## Tahap 5: Upload Firmware Utama ke ESP32

1. Buka [wattch_esp32.ino](../esp32/wattch_esp32/wattch_esp32.ino) di Arduino IDE.
2. Ubah bagian konfigurasi agar **sama persis** dengan Python (`mqtt_subscriber.py`):
   ```cpp
   const char* WIFI_SSID     = "NAMA_WIFI_ANDA";
   const char* WIFI_PASSWORD = "PASSWORD_WIFI_ANDA";
   const char* MQTT_BROKER   = "broker.emqx.io";
   const int   MQTT_PORT     = 1883;
   const char* MQTT_TOPIC    = "uas/2503321044/listrik/data";
   ```
   *(Tip: Jika Wi-Fi kampus memblokir port `1883`, gunakan hotspot HP atau Mosquitto lokal dengan mengisi `MQTT_BROKER` = IP laptop Anda.)*
3. Klik **Upload**, buka **Serial Monitor (`115200 baud`)**.
4. Setiap **5 detik**, ESP32 membaca PZEM-004T & DHT11, menampilkan JSON di Serial Monitor, mem-publish ke MQTT, dan mengedipkan LED onboard `GPIO 2` (1x jika normal, 3x jika melewati batas alarm).

---

## Tahap 6: Publish Web Dashboard ke GitHub & GitHub Pages

1. Pastikan Anda sudah menjalankan `mqtt_subscriber.py` minimal sekali (atau mengedit [telemetry.json](../data/telemetry.json)) sehingga `stream.topic` sesuai dengan topik ESP32 Anda (`uas/2503321044/listrik/data`).
2. Buat repository baru **Public** di GitHub (misalnya `wattch-monitor`), tanpa mencentang *Add a README file*.
3. Jalankan di PowerShell:
   ```powershell
   cd "C:\Jasim\Semester 3\Antarmuka Komputer\project\wattch-monitor"
   git init
   git add .
   git commit -m "Initial commit: WATTCH Monitor ESP32 PZEM-004T DHT11"
   git branch -M main
   git remote add origin https://github.com/USERNAME_ANDA/wattch-monitor.git
   git push -u origin main
   ```
4. Di GitHub, buka **Settings → Pages**:
   - **Source**: `Deploy from a branch`
   - **Branch**: `main` | **Folder**: `/ (root)` → klik **Save**.
5. Setelah 1–2 menit, buka URL GitHub Pages Anda (`https://USERNAME_ANDA.github.io/wattch-monitor/`).
6. Web dashboard akan otomatis membaca `data/telemetry.json` dan terhubung di latar belakang ke MQTT WebSocket. Saat ESP32 atau MQTTX mengirim data, indikator pojok kiri atas berubah menjadi **Live** dan seluruh kartu KPI, grafik, meter batas aman, serta tabel riwayat langsung bergerak real-time.

---

## Tahap 7: Uji End-to-End 10 Menit & Pengumpulan UAS ke Google Drive

1. Hapus database uji jika masih ada, lalu jalankan `mqtt_subscriber.py` bersama ESP32 dan beban uji kecil selama **minimal 10 menit** hingga terkumpul **≥ 100 baris** di `monitoring_listrik.db`.
2. Di pertengahan uji, lakukan variasi beban (atau dekatkan sumber panas ke DHT11 secara aman) agar tercatat data `NORMAL` dan `ALARM_*`.
3. Ambil seluruh **foto rangkaian** dan **screenshot** untuk laporan (Serial Monitor, terminal Python, DB Browser for SQLite, `laporan_lokal.html`, `grafik_monitoring.png`, dan Web GitHub Pages).
4. Kemas seluruh berkas proyek otomatis ke folder wajib pengumpulan dengan perintah:
   ```powershell
   cd "C:\Jasim\Semester 3\Antarmuka Komputer\project\wattch-monitor\backend"
   python siapkan_pengumpulan.py
   ```
   Perintah ini membuat folder `Project_SensorWeb_Jasim_Muhammad_Rafif_2503321044` berisi kode `.ino`, `.py`, `.db`, `laporan_lokal.html`, `grafik_monitoring.png`, dan salinan web.
5. Susun **Laporan PDF/Word (3–6 halaman)** memakai kerangka di [LAPORAN_PROYEK.md](LAPORAN_PROYEK.md) dan rekam **Video Demo Singkat (1–3 menit)** sesuai skrip di [CHECKLIST_UAS.md](CHECKLIST_UAS.md).
6. Upload folder, laporan PDF/Word, dan video demo ke **Google Drive** sesuai ketentuan dosen.
