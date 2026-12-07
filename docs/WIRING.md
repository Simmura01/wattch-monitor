# Panduan Wiring Hardware & Alur Output Peringatan — WATTCH Monitor

Dokumen ini diselaraskan dengan rancangan pada dokumen Word (**Proposal Project TEE-320: Monitoring Listrik & Suhu Berbasis ESP32 dan PZEM-004T**) dengan penyesuaian sensor suhu menggunakan **DHT11**.

---

## 1. Mengapa Tidak Ada Buzzer / Relay / LED Eksternal di Wiring?

Sesuai **Bab E (Ruang Lingkup & Batasan)** dan **Bab G (Daftar Hardware)** pada proposal Word:
- **Tidak mengontrol atau memutus beban (tanpa relay); sistem hanya memantau.**
- **Tidak ada komponen aktuator fisik (buzzer/relay/LCD)** di dalam rangkaian hardware. Komponen hardware hanya terdiri dari:
  1. ESP32 DevKit
  2. PZEM-004T v3.0 (100A + CT Coil)
  3. Sensor DHT11
  4. Resistor `1 kΩ`, `2 kΩ`, `10 kΩ`
  5. Breadboard + kabel jumper
  6. Beban uji AC kecil (lampu/kipas) + pengaman MCB/sekring
  7. Kabel USB / adaptor 5 V
  8. Laptop/PC

**Di mana output peringatannya?**  
Sesuai **Bab F, H, dan I** proposal Word, **output peringatan (alarm)** diproses secara software dan ditampilkan di sisi komputer/web:
1. **ESP32** hanya bertugas membaca sensor tiap 5 detik dan mem-publish JSON via Wi-Fi/MQTT (disertai kedipan LED onboard bawaan ESP32 `GPIO 2` setiap kali publish berhasil).
2. **Python (`paho-mqtt`)** mengevaluasi batas nilai dan menghasilkan status peringatan:
   - `NORMAL` — semua parameter aman
   - `ALARM_DAYA` — `daya > 100 W` *(dapat diubah)*
   - `ALARM_SUHU` — `suhu ≥ 40 °C`
   - `ALARM_TEGANGAN` — `tegangan < 198 V` atau `> 231 V`
3. **SQLite (`monitoring_listrik`)** menyimpan kolom `status` tersebut.
4. **Tampilan Web / HTML (`index.html` & `laporan_lokal.html`)** menampilkan **banner peringatan besar, warna kartu alarm kontras, tabel status berwarna, log peringatan, serta garis batas pada grafik Matplotlib**.

```text
[PZEM-004T v3.0] ──(UART GPIO16/17)──┐
                                     ▼
[DHT11] ──────────(1-Wire GPIO4)──> [ESP32] ──(MQTT Publish)──> [Broker MQTT]
                                                                      │
[Tampilan Web / HTML + Grafik PNG] <── [SQLite (.db)] <── [Python paho-mqtt: Evaluasi ALARM]
```

---

> **PERINGATAN KESELAMATAN AC 220V:**
> 1. Rakit seluruh kabel AC 220V **dalam kondisi steker dicabut / listrik padam**.
> 2. Gunakan **MCB / sekring pengaman** di jalur fasa (`L`) sebelum masuk ke beban uji.
> 3. Gunakan hanya beban uji kecil (lampu/kipas) dan tutup terminal AC PZEM dalam casing/isolasi yang aman.
> 4. **Jangan pernah** menyentuh PCB PZEM-004T saat steker AC terpasang.

---

## 2. Tabel Koneksi Pin (Sisi Tegangan Rendah DC)

### A. PZEM-004T v3.0 ke ESP32
Pin UART pada modul PZEM-004T v3.0 bekerja pada level logika **5V TTL**, sedangkan pin GPIO ESP32 beroperasi pada **3.3V**. Oleh karena itu, jalur **TX PZEM → RX2 ESP32 (`GPIO 16`)** memakai **pembagi tegangan** (`1 kΩ` + `2 kΩ`).

| Pin PZEM-004T | Komponen Perantara | Pin ESP32 DevKit | Keterangan |
| :--- | :--- | :--- | :--- |
| **5V** | Langsung | **VIN (5V)** | Catu daya sisi DC PZEM dari USB ESP32 |
| **GND** | Langsung | **GND** | Ground bersama (juga terhubung ke R2 pembagi tegangan) |
| **RX** | Langsung | **GPIO 17 (TX2)** | Sinyal 3.3V dari ESP32 aman langsung ke RX PZEM |
| **TX** | **Pembagi Tegangan (`1 kΩ` + `2 kΩ`)** | **GPIO 16 (RX2)** | Menurunkan 5V menjadi ~3.33V agar pin ESP32 aman |

#### Skema Pembagi Tegangan (Jalur TX PZEM → GPIO 16)

```text
PZEM TX (5V) ────[ R1 = 1 kΩ ]────┬────> ESP32 GPIO 16 (RX2) [~3.33 V]
                                  │
                            [ R2 = 2 kΩ ]
                                  │
                                 GND
```

Perhitungan:
$$V_{out} = V_{in} \times \frac{R_2}{R_1 + R_2} = 5\text{ V} \times \frac{2\text{ k}\Omega}{1\text{ k}\Omega + 2\text{ k}\Omega} = 3{,}33\text{ V}$$

*(Uji terlebih dahulu tegangan pada titik tengah pembagi tegangan menggunakan multimeter sebelum mencolokkannya ke GPIO 16 ESP32.)*

---

### B. Sensor DHT11 ke ESP32

| Pin DHT11 | Pin ESP32 DevKit | Keterangan |
| :--- | :--- | :--- |
| **VCC (+)** | **3V3** | Catu daya 3.3V (modul DHT11 3-pin umum bekerja baik pada 3.3V maupun 5V) |
| **DATA (OUT)** | **GPIO 4** | Jalur komunikasi 1-wire |
| **GND (-)** | **GND** | Ground |

> **Catatan Pull-up 10 kΩ:**
> - Jika menggunakan **DHT11 modul 3-pin (PCB biru/hitam)**, resistor pull-up biasanya sudah terpasang di PCB sehingga langsung hubungkan `DATA -> GPIO 4`.
> - Jika menggunakan **DHT11 sensor polos 4-pin**, pasang resistor **10 kΩ** antara pin `DATA` dan `3V3`.

---

## 3. Koneksi Sisi AC 220V & CT Coil (PZEM-004T)

Pada modul PZEM-004T v3.0 terdapat 4 terminal sekrup di sisi AC:
1. **2 terminal kiri (AC Voltage Input)**: hubungkan secara paralel ke jalur **L (Fasa)** dan **N (Netral)** dari sumber PLN (setelah MCB/sekring pengaman).
2. **2 terminal kanan (CT Coil)**: pasang soket **CT Coil 100A** ke terminal CT tersebut.
3. **Pemasangan CT Coil**:
   - **HANYA masukkan 1 kabel saja (kabel Fasa / `L`)** melewati lubang tengah CT Coil menuju beban uji.
   - Jangan memasukkan kedua kabel (`L` dan `N` bersamaan), karena medan magnet akan saling meniadakan dan arus terbaca `0 A`.

```text
Steker PLN ──[MCB/Sekring]──┬──(L)──[Lewati CT Coil]──> Beban Uji (Lampu/Kipas)
                            │                              ▲
                            ├──(L)──> Terminal AC PZEM     │
                            └──(N)──> Terminal AC PZEM ────┘
```

---

## 4. Daftar Periksa Sebelum Menyalakan (Pre-Flight Check)
1. Kabel `L` dan `N` tidak bersentuhan dan terminal sekrup kencang.
2. Hanya 1 kabel (`L`) yang melewati lubang CT Coil.
3. Jalur `TX PZEM -> GPIO 16` sudah melewati pembagi tegangan `1 kΩ + 2 kΩ`.
4. GND ESP32, GND PZEM, GND DHT11, dan sisi bawah `R2 (2 kΩ)` terhubung menjadi satu ground bersama.
5. Colokkan kabel USB ke ESP32, upload sketch uji `esp32/test_pzem_dht11/test_pzem_dht11.ino`, dan buka **Serial Monitor (115200 baud)** untuk memastikan kedua sensor terbaca sebelum menjalankan `wattch_esp32.ino`, `mqtt_subscriber.py`, dan web dashboard.
