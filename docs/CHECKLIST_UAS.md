# Checklist Pengumpulan Proyek Akhir & UAS — TEE-320

Dokumen ini disusun berdasarkan **Pengumuman Tugas Project: Mini Project Dari Sensor sampai Web** agar seluruh komponen nilai (100%) terpenuhi sebelum dikumpulkan ke Google Drive.

---

## 1. Pemetaan Kriteria Penilaian

| Aspek Penilaian | Bobot | Status Implementasi di Proyek Ini |
| :--- | :---: | :--- |
| **Fungsi end-to-end (sensor → web berjalan)** | **35%** | ESP32 (`wattch_esp32.ino`) → MQTT (`broker.emqx.io` / Mosquitto) → Python (`mqtt_subscriber.py`) → SQLite → HTML lokal & GitHub Pages (`index.html`). |
| **Kualitas kode & struktur** | **20%** | Terpisah rapi: `esp32/`, `backend/`, `css/`, `js/`, `docs/`, dengan validasi `NaN`, auto-reconnect, dan komentar jelas. |
| **Database & kelengkapan data** | **15%** | Tabel SQLite `monitoring_listrik` (kolom: `id, waktu, tegangan, arus, daya, energi, pf, suhu, kelembapan, status`). Target uji: **≥ 100 baris**. |
| **Tampilan HTML / visualisasi** | **15%** | Tersedia **dua** tampilan: `backend/output/laporan_lokal.html` + `grafik_monitoring.png` (Matplotlib dengan titik alarm) **dan** Web Dashboard `index.html` di GitHub Pages. |
| **Laporan & dokumentasi** | **15%** | Draf siap isi di `docs/LAPORAN_PROYEK.md`, diagram wiring `docs/wiring-diagram.svg`, dan panduan lengkap di `docs/`. |

---

## 2. Daftar Periksa Sebelum Upload ke Google Drive

Format nama folder Google Drive wajib:
`Project_SensorWeb_Jasim_Muhammad_Rafif_2503321044`

Jalankan perintah berikut untuk otomatis mengumpulkan kode `.ino`, `.py`, `.db`, `.html`, `.png`, dan web ke folder tersebut:
```powershell
cd "C:\Jasim\Semester 3\Antarmuka Komputer\project\wattch-monitor\backend"
python siapkan_pengumpulan.py
```

Pastikan sebelum dikumpulkan Anda sudah melengkapi:
- [ ] **Uji 10 menit nyata** dengan beban uji kecil sehingga `monitoring_listrik.db` berisi **minimal 100 baris** data sensor asli.
- [ ] **Simpan file Laporan PDF/Word (3–6 halaman)** menggunakan template `docs/LAPORAN_PROYEK.md` yang sudah diisi foto rangkaian & screenshot asli.
- [ ] **Rekam Video Demo Singkat (1–3 menit)** dan masukkan ke folder Google Drive.

---

## 3. Skrip Video Demo Singkat (1–3 Menit)

1. **0:00 – 0:25 (Perkenalan & Rangkaian):** Sebutkan Nama, NIM, Kelas, dan tunjukkan rangkaian fisik (ESP32, pembagi tegangan `1 kΩ + 2 kΩ`, PZEM-004T v3.0 + CT coil di kabel fasa, dan DHT11).
2. **0:25 – 0:55 (ESP32 & Serial Monitor):** Tunjukkan Serial Monitor (115200 baud) membaca nilai tegangan, arus, daya, energi, PF, suhu, kelembapan, dan mengirim JSON lewat MQTT.
3. **0:55 – 1:30 (Python & SQLite):** Tunjukkan terminal `mqtt_subscriber.py` menerima data dan memperlihatkan isi tabel `monitoring_listrik` di DB Browser for SQLite.
4. **1:30 – 2:15 (Simulasi Alarm & Web/Grafik):** Tunjukkan perubahan beban uji hingga status berubah menjadi `ALARM_DAYA` (atau uji batas suhu/tegangan), lalu buka `laporan_lokal.html`, `grafik_monitoring.png`, dan Web Dashboard GitHub Pages.
5. **2:15 – 2:30 (Penutup):** Ringkas alur end-to-end dan ucapkan terima kasih.
