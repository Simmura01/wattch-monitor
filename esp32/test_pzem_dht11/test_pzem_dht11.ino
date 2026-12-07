/**
 * WATTCH Monitor — Sketch Uji Hardware PZEM-004T v3.0 & DHT11 via Serial Monitor
 * Mata Kuliah : TEE-320 Computer Interface
 * Mahasiswa   : Jasim Muhammad Rafif (2503321044) - EC 3D
 *
 * Tujuan file ini:
 *   Menguji pembacaan sensor PZEM-004T dan DHT11 langsung di Serial Monitor (115200 baud)
 *   TANPA memerlukan koneksi Wi-Fi atau broker MQTT terlebih dahulu.
 *
 * Library wajib (install via Arduino IDE Library Manager):
 *   1. PZEM004Tv30        (oleh Jakub Mandula)
 *   2. DHT sensor library (oleh Adafruit) + Adafruit Unified Sensor
 *
 * Pinout Hardware:
 *   - PZEM-004T 5V   -> VIN (5V) ESP32
 *   - PZEM-004T GND  -> GND ESP32
 *   - PZEM-004T TX   -> Pembagi Tegangan (1k + 2k Ohm) -> ESP32 GPIO 16 (RX2)
 *   - PZEM-004T RX   <- ESP32 GPIO 17 (TX2)
 *   - DHT11 VCC      -> 3V3 ESP32
 *   - DHT11 DATA     -> ESP32 GPIO 4 (tambahkan pull-up 10k Ohm ke 3V3 bila sensor 4-pin polos)
 *   - DHT11 GND      -> GND ESP32
 */

#include <PZEM004Tv30.h>
#include <DHT.h>

// Definisi Pin & Tipe Sensor
#define PZEM_RX_PIN 16
#define PZEM_TX_PIN 17
#define DHT_PIN     4
#define DHT_TYPE    DHT11

// Interval pembacaan Serial Monitor (DHT11 butuh jeda minimal ~2 detik)
const unsigned long READ_INTERVAL_MS = 2500;

PZEM004Tv30 pzem(Serial2, PZEM_RX_PIN, PZEM_TX_PIN);
DHT dht(DHT_PIN, DHT_TYPE);

unsigned long lastReadMs = 0;
unsigned long sampleCount = 0;

void readAndPrintTest() {
  sampleCount++;

  // 1. Baca seluruh parameter PZEM-004T v3.0
  float voltage   = pzem.voltage();
  float current   = pzem.current();
  float power     = pzem.power();
  float energy    = pzem.energy();
  float frequency = pzem.frequency();
  float pf        = pzem.pf();

  // 2. Baca suhu & kelembapan DHT11
  float temp = dht.readTemperature();
  float hum  = dht.readHumidity();

  bool pzemOk = !(isnan(voltage) || isnan(current) || isnan(power) || isnan(energy) || isnan(pf));
  bool dhtOk  = !(isnan(temp) || isnan(hum));

  Serial.printf("\n========== SAMPEL #%lu ==========\n", sampleCount);

  // Tampilkan hasil PZEM-004T
  if (pzemOk) {
    Serial.println(F("[PZEM-004T] STATUS: OK"));
    Serial.printf("  Tegangan   : %.1f V\n", voltage);
    Serial.printf("  Arus       : %.3f A\n", current);
    Serial.printf("  Daya       : %.1f W\n", power);
    Serial.printf("  Energi     : %.4f kWh\n", energy);
    Serial.printf("  Frekuensi  : %.1f Hz\n", isnan(frequency) ? 0.0 : frequency);
    Serial.printf("  Faktor Daya: %.2f\n", pf);
  } else {
    Serial.println(F("[PZEM-004T] STATUS: GAGAL / NaN"));
    Serial.println(F("  Tips cek:"));
    Serial.println(F("  1) Terminal AC PZEM wajib terhubung ke listrik AC 220V (jika hanya USB, hasilnya NaN)."));
    Serial.println(F("  2) Pastikan TX PZEM -> pembagi tegangan -> GPIO16, dan RX PZEM -> GPIO17."));
    Serial.println(F("  3) Pastikan 5V dan GND PZEM terhubung ke ESP32."));
  }

  // Tampilkan hasil DHT11
  if (dhtOk) {
    Serial.println(F("[DHT11]     STATUS: OK"));
    Serial.printf("  Suhu       : %.1f C\n", temp);
    Serial.printf("  Kelembapan : %.1f %%\n", hum);
  } else {
    Serial.println(F("[DHT11]     STATUS: GAGAL / NaN"));
    Serial.println(F("  Tips cek:"));
    Serial.println(F("  1) Pastikan pin DATA masuk ke GPIO 4 dan tipe sensor adalah DHT11."));
    Serial.println(F("  2) Cek VCC (3V3) dan GND tidak terbalik."));
    Serial.println(F("  3) Jika DHT11 polos 4-pin, pasang resistor pull-up 10k Ohm antara DATA & 3V3."));
  }

  // Pratinjau JSON jika kedua sensor sudah terbaca normal
  if (pzemOk && dhtOk) {
    Serial.printf(
      "[JSON PREVIEW] {\"tegangan\":%.1f,\"arus\":%.3f,\"daya\":%.1f,\"energi\":%.4f,\"pf\":%.2f,\"suhu\":%.1f,\"kelembapan\":%.1f}\n",
      voltage, current, power, energy, pf, temp, hum
    );
  }
}

void setup() {
  Serial.begin(115200);
  delay(500);

  Serial.println(F("\n=================================================="));
  Serial.println(F("  TEST HARDWARE: ESP32 + PZEM-004T v3.0 + DHT11"));
  Serial.println(F("  Baud Rate: 115200 | Tanpa Wi-Fi & MQTT"));
  Serial.println(F("=================================================="));

  dht.begin();
  delay(2000); // Waktu pemanasan awal DHT11 setelah power-on
  readAndPrintTest();
  lastReadMs = millis();
}

void loop() {
  unsigned long now = millis();
  if (now - lastReadMs >= READ_INTERVAL_MS) {
    lastReadMs = now;
    readAndPrintTest();
  }
}
