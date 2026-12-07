# Panduan Lengkap Step-by-Step: MQTTX, Paho MQTT, SQLite, ESP32, hingga Publish ke GitHub Pages

Panduan ini menjelaskan alur lengkap dari **nol hingga data muncul di halaman web yang di-publish di GitHub Pages**, semuanya memakai layanan dan software **100% gratis**.

---

## Mengapa Perlu Broker MQTT Publik untuk GitHub Pages?

GitHub Pages menyajikan halaman web Anda lewat **HTTPS** (`https://username.github.io/wattch-monitor/`).
- Jika Anda hanya memakai **Mosquitto di `localhost`**, browser pengunjung (dan koneksi HTTPS GitHub Pages) **tidak bisa** mengakses `localhost` laptop lain.
- Solusinya: gunakan **EMQX Public MQTT Broker (`broker.emqx.io`)** yang gratis tanpa perlu daftar akun!
  - ESP32 & Python (`paho-mqtt`) & MQTTX terhubung ke `broker.emqx.io` port **`1883`** (TCP).
  - Web Dashboard di GitHub Pages terhubung ke `wss://broker.emqx.io:8084/mqtt` (Secure WebSocket / **WSS**).
- *Catatan:* Untuk pengumpulan tugas offline sesuai proposal, Anda tetap dapat mengganti broker menjadi **Mosquitto lokal (`127.0.0.1`)** kapan saja lewat argumen `--broker 127.0.0.1` pada skrip Python.

> **Penting — Gunakan Topik Unik di Broker Publik:**
> Karena `broker.emqx.io` dipakai bersama secara publik, gunakan topik yang menyertakan NIM Anda agar data tidak bercampur dengan pengguna lain, misalnya:
> `uas/2503321044/listrik/data`

---

## Tahap 1: Uji Coba MQTT Gratis Menggunakan MQTTX (Tanpa Menunggu Hardware)

**MQTTX** adalah aplikasi desktop gratis (Windows/macOS/Linux) untuk menguji kirim (publish) & terima (subscribe) pesan MQTT.

1. Unduh dan pasang **MQTTX Desktop** dari situs resmi [mqttx.app](https://mqttx.app/).
2. Buka **MQTTX**, klik tombol **`+ New Connection`**.
3. Isi pengaturan koneksi:
   - **Name**: `WATTCH EMQX`
   - **Client ID**: biarkan acak (otomatis)
   - **Host**: `mqtt://broker.emqx.io` *(jika pakai Mosquitto lokal: `mqtt://127.0.0.1`)*
   - **Port**: `1883`
4. Klik **`Connect`** di pojok kanan atas sampai muncul indikator hijau **Connected**.
5. Klik **`+ New Subscription`**, masukkan Topic:
   ```text
   uas/2503321044/listrik/data
   ```
   lalu klik **Confirm** (QoS `0`).
6. Biarkan jendela MQTTX terbuka — kita akan memakainya untuk tes kirim JSON pada Tahap 2 & Tahap 4.

---

## Tahap 2: Menjalankan Backend Python (`paho-mqtt` + `SQLite` + `Matplotlib`)

Pastikan Python 3 sudah terpasang, lalu buka **PowerShell / Terminal** di folder `wattch-monitor\backend`.

### 1. Install Library Python
```powershell
cd "C:\Jasim\Semester 3\Antarmuka Komputer\project\wattch-monitor\backend"
pip install -r requirements.txt
```

### 2. (Opsional) Uji Pipeline SQLite & Matplotlib dengan Data Dummy
Untuk memastikan database SQLite dan grafik Matplotlib bekerja sebelum alat siap:
```powershell
python test_dummy_data.py
```
Cek hasilnya di folder `backend\output\`:
- `grafik_monitoring.png` (grafik daya & suhu)
- `laporan_lokal.html` (buka di browser — ini memenuhi format HTML + tabel + PNG pada Proposal)
- `data_export.json` (bisa di-impor ke Web Dashboard lewat tombol **Import JSON**)

*(Jika ingin mulai bersih untuk pengambilan data asli, hapus file `backend\data\monitoring_listrik.db` sebelum menjalankan subscriber asli.)*

### 3. Jalankan Subscriber `paho-mqtt`
Jalankan perintah berikut (ganti topik jika Anda memakai NIM):
```powershell
python mqtt_subscriber.py --broker broker.emqx.io --topic uas/2503321044/listrik/data
```
Jika memakai **Mosquitto lokal**:
```powershell
python mqtt_subscriber.py --broker 127.0.0.1 --topic uas/listrik/data
```

Terminal akan menampilkan:
```text
[DB] SQLite siap di: ...\backend\data\monitoring_listrik.db
[MQTT] Terhubung ke broker.emqx.io:1883
[MQTT] Subscribe topik: uas/2503321044/listrik/data
[INFO] Menunggu data JSON dari ESP32 / MQTTX...
```

### 4. Tes Kirim Data dari MQTTX ke Python
Kembali ke aplikasi **MQTTX**:
1. Di bagian bawah kanan, atur **Topic** ke `uas/2503321044/listrik/data` dan format payload ke **`JSON`**.
2. Tempel JSON berikut lalu klik tombol **Send** (ikon pesawat kertas):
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
3. Lihat terminal Python: langsung muncul log `[001] ... | NORMAL (id=1)` dan otomatis tersimpan ke `backend\data\monitoring_listrik.db`.
4. Coba juga kirim data alarm (misalnya `"daya": 145.0`) untuk menguji status `ALARM_DAYA`.
5. Anda dapat membuka file `backend\data\monitoring_listrik.db` menggunakan **DB Browser for SQLite** (gratis) untuk melihat isi tabel `monitoring_listrik`.

---

## Tahap 3: Upload Kode ke ESP32 (Arduino IDE)

1. Rangkai sensor sesuai panduan di [WIRING.md](WIRING.md) (**wajib cek pembagi tegangan `1 kΩ + 2 kΩ` di jalur TX PZEM -> GPIO 16**).
2. Buka Arduino IDE, pastikan board **ESP32 Dev Module** sudah terpasang di Boards Manager.
3. Buka **Library Manager** (`Ctrl+Shift+I`), pasang 3 library gratis berikut:
   - `PZEM004Tv30` (oleh Jakub Mandula)
   - `DHT sensor library` (oleh Adafruit) — klik *Install all* jika diminta memasang `Adafruit Unified Sensor`
   - `PubSubClient` (oleh Nick O'Leary)
4. Buka file `esp32/wattch_esp32/wattch_esp32.ino`.
5. Ubah baris konfigurasi berikut:
   ```cpp
   const char* WIFI_SSID     = "NAMA_WIFI_ANDA";
   const char* WIFI_PASSWORD = "PASSWORD_WIFI_ANDA";
   const char* MQTT_BROKER   = "broker.emqx.io";
   const char* MQTT_TOPIC    = "uas/2503321044/listrik/data";
   ```
6. Upload ke ESP32, lalu buka **Serial Monitor** pada baudrate **`115200`**.
7. Setiap **5 detik**, Serial Monitor akan menampilkan pembacaan PZEM-004T, DHT11, JSON, dan status `[MQTT] Terkirim ke topik: ...`.

---

## Tahap 4: Publish Web Dashboard ke GitHub & GitHub Pages

1. Buat akun GitHub (jika belum punya) dan buat **New Repository** (misalnya bernama `wattch-monitor`, pilih **Public**). Jangan centang *Add README* agar tidak bentrok saat push pertama.
2. Buka PowerShell di folder proyek:
   ```powershell
   cd "C:\Jasim\Semester 3\Antarmuka Komputer\project\wattch-monitor"
   git init
   git add .
   git commit -m "Initial commit: WATTCH Monitor ESP32 PZEM-004T"
   git branch -M main
   git remote add origin https://github.com/USERNAME_ANDA/wattch-monitor.git
   git push -u origin main
   ```
   *(Ganti `USERNAME_ANDA` dengan username GitHub Anda.)*
3. Aktifkan **GitHub Pages**:
   - Buka halaman repository Anda di GitHub.
   - Masuk ke **Settings** -> **Pages** (menu kiri).
   - Pada bagian **Build and deployment** -> **Source**, pilih **Deploy from a branch**.
   - Pilih Branch **`main`** dan folder **`/ (root)`**, lalu klik **Save**.
4. Tunggu sekitar 1–2 menit lalu refresh halaman Settings -> Pages. Link web Anda akan muncul, misalnya:
   `https://USERNAME_ANDA.github.io/wattch-monitor/`

---

## Tahap 5: Melihat Data Live Muncul di Web GitHub Pages

Pengaturan broker dan topik MQTT **dikelola sepenuhnya di sisi backend** (`backend/config.py` dan disinkronkan otomatis ke `data/telemetry.json`), sehingga tampilan web tetap bersih untuk pengguna akhir (**User View**).

1. Pastikan saat menjalankan `mqtt_subscriber.py`, Anda memakai topik yang sama dengan ESP32/MQTTX (misalnya `uas/2503321044/listrik/data`), atau ubah `DEFAULT_MQTT_TOPIC` di `backend/config.py`:
   ```powershell
   python mqtt_subscriber.py --broker broker.emqx.io --topic uas/2503321044/listrik/data
   ```
   Perintah ini otomatis memperbarui `data/telemetry.json` berisi histori SQLite terbaru sekaligus endpoint stream untuk frontend.
2. Push pembaruan `data/telemetry.json` ke GitHub (jika Anda mengubah topik atau ingin menyertakan histori data terkini):
   ```powershell
   git add data/telemetry.json
   git commit -m "Sync backend MQTT config & telemetry snapshot"
   git push
   ```
3. Buka URL GitHub Pages Anda di browser (`https://USERNAME_ANDA.github.io/wattch-monitor/`).
4. Halaman web akan otomatis:
   - Memuat data histori terakhir dari `data/telemetry.json` (jika sudah terisi).
   - Terhubung secara otomatis di latar belakang ke broker MQTT sesuai konfigurasi backend tanpa perlu input manual di frontend.
   - Saat ESP32 atau MQTTX mengirim payload JSON baru, status header berubah menjadi **Live** dan seluruh kartu KPI, grafik, meteran batas aman, tabel riwayat, serta log alarm langsung terbarui real-time.
   - Jika alat belum dinyalakan dan `data/telemetry.json` masih kosong, web otomatis menampilkan **Mode Preview** agar dashboard tetap dapat ditinjau, lalu langsung beralih ke **Live** begitu data asli masuk.
   - Klik **Unduh CSV** di pojok kanan atas kapan saja untuk mengunduh laporan riwayat sesi dalam format `.csv`.
