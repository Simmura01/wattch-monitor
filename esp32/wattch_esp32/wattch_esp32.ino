/**
 * WATTCH Monitor — Firmware ESP32 + PZEM-004T v3.0 + DHT11
 * Mata Kuliah : TEE-320 Computer Interface
 * Mahasiswa   : Jasim Muhammad Rafif (2503321044) - EC 3D
 *
 * Library wajib (install via Arduino IDE Library Manager):
 *   1. PZEM004Tv30        (oleh Jakub Mandula)
 *   2. DHT sensor library (oleh Adafruit) + Adafruit Unified Sensor
 *   3. PubSubClient       (oleh Nick O'Leary)
 *
 * Pinout Hardware:
 *   - PZEM-004T TX -> Pembagi Tegangan (1k + 2k Ohm) -> ESP32 GPIO 16 (RX2)
 *   - PZEM-004T RX <- ESP32 GPIO 17 (TX2)
 *   - DHT11 DATA   -> ESP32 GPIO 4 (pull-up 10k Ohm ke 3.3V bila sensor 4-pin polos)
 */

#include <WiFi.h>
#include <PubSubClient.h>
#include <PZEM004Tv30.h>
#include <DHT.h>

// ==================== KONFIGURASI PENGGUNA ====================
// 1. Kredensial Wi-Fi (gunakan hotspot HP atau router pribadi jika Wi-Fi kampus memblokir MQTT)
const char* WIFI_SSID     = "Eza";
const char* WIFI_PASSWORD = "asdasdasd007";

// 2. Pengaturan Broker MQTT (harus sama dengan backend/config.py)
//    - Untuk GitHub Pages (Live Web) : gunakan "broker.emqx.io" (port 1883)
//    - Untuk Mosquitto Lokal        : isi IP Laptop Anda, misal "192.168.1.15" (port 1883)
const char* MQTT_BROKER   = "broker.emqx.io";
const int   MQTT_PORT     = 1883;

//    Tip: Jika memakai broker publik (broker.emqx.io), ganti topik agar unik,
//    misalnya: "uas/2503321044/listrik/data"
const char* MQTT_TOPIC    = "uas/2503321044/listrik/data";

// 3. Interval pembacaan & pengiriman data (ms) -> 5000 ms = 5 detik
const unsigned long SAMPLE_INTERVAL_MS = 5000;
// ==============================================================

// Pin Hardware
#define PZEM_RX_PIN 16
#define PZEM_TX_PIN 17
#define DHT_PIN     4
#define DHT_TYPE    DHT11
#define LED_STATUS  2   // LED onboard ESP32

// Inisialisasi objek sensor & jaringan
PZEM004Tv30 pzem(Serial2, PZEM_RX_PIN, PZEM_TX_PIN);
DHT dht(DHT_PIN, DHT_TYPE);
WiFiClient espClient;
PubSubClient mqttClient(espClient);

unsigned long lastSampleMs = 0;
unsigned long lastWifiAttemptMs = 0;
unsigned long lastMqttAttemptMs = 0;

/**
 * Menghubungkan ESP32 ke jaringan Wi-Fi tanpa memblokir loop terus-menerus jika Wi-Fi mati.
 */
void ensureWifiConnected() {
  if (WiFi.status() == WL_CONNECTED) return;

  unsigned long now = millis();
  if (lastWifiAttemptMs != 0 && now - lastWifiAttemptMs < 10000) return;
  lastWifiAttemptMs = now;

  Serial.print(F("[WiFi] Menghubungkan ke "));
  Serial.println(WIFI_SSID);
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);

  unsigned long startAttempt = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - startAttempt < 10000) {
    delay(400);
    Serial.print('.');
  }

  if (WiFi.status() == WL_CONNECTED) {
    Serial.print(F("\n[WiFi] Terhubung! IP ESP32: "));
    Serial.println(WiFi.localIP());
  } else {
    Serial.println(F("\n[WiFi] Gagal terhubung, coba ulang dalam 10 detik..."));
  }
}

/**
 * Menghubungkan kembali ke Broker MQTT tanpa memblokir loop terlalu lama.
 */
bool ensureMqttConnected() {
  if (mqttClient.connected()) return true;

  unsigned long now = millis();
  if (now - lastMqttAttemptMs < 5000) return false;
  lastMqttAttemptMs = now;

  String clientId = "ESP32_WATTCH_" + String((uint32_t)ESP.getEfuseMac(), HEX);
  Serial.print(F("[MQTT] Menghubungkan ke "));
  Serial.print(MQTT_BROKER);
  Serial.print(F(" sebagai "));
  Serial.print(clientId);
  Serial.print(F("... "));

  if (mqttClient.connect(clientId.c_str())) {
    Serial.println(F("BERHASIL"));
    return true;
  } else {
    Serial.print(F("GAGAL (rc="));
    Serial.print(mqttClient.state());
    Serial.println(F(")"));
    return false;
  }
}

/**
 * Membaca seluruh sensor, menampilkan di Serial Monitor, dan mem-publish JSON ke MQTT.
 */
void readAndPublishSensors() {
  // Baca PZEM-004T v3.0
  float voltage = pzem.voltage();
  float current = pzem.current();
  float power   = pzem.power();
  float energy  = pzem.energy();
  float pf      = pzem.pf();

  // Baca DHT11
  float temp = dht.readTemperature();
  float hum  = dht.readHumidity();

  // Validasi NaN agar tidak mengirim JSON rusak
  bool pzemValid = !(isnan(voltage) || isnan(current) || isnan(power) || isnan(energy) || isnan(pf));
  bool dhtValid  = !(isnan(temp) || isnan(hum));

  Serial.println(F("--------------------------------------------------"));
  if (!pzemValid) {
    Serial.println(F("[PERINGATAN] Pembacaan PZEM-004T gagal / NaN (cek kabel TX/RX & suplai AC 220V)."));
  } else {
    Serial.printf("[PZEM]  V=%.1f V | I=%.3f A | P=%.1f W | E=%.4f kWh | PF=%.2f\n",
                  voltage, current, power, energy, pf);
  }

  if (!dhtValid) {
    Serial.println(F("[PERINGATAN] Pembacaan DHT11 gagal / NaN (cek GPIO4 & VCC/GND)."));
  } else {
    Serial.printf("[DHT11] Suhu=%.1f C | Kelembapan=%.1f %%\n", temp, hum);
  }

  if (!pzemValid || !dhtValid) {
    Serial.println(F("[MQTT] Pengiriman dilewati karena data sensor belum lengkap."));
    return;
  }

  // Kemas data dalam format JSON (kunci sesuai kolom SQLite)
  char payload[256];
  snprintf(
    payload,
    sizeof(payload),
    "{\"tegangan\":%.1f,\"arus\":%.3f,\"daya\":%.1f,\"energi\":%.4f,\"pf\":%.2f,\"suhu\":%.1f,\"kelembapan\":%.1f}",
    voltage, current, power, energy, pf, temp, hum
  );

  Serial.print(F("[JSON]  "));
  Serial.println(payload);

  if (mqttClient.connected()) {
    bool ok = mqttClient.publish(MQTT_TOPIC, payload);
    if (ok) {
      Serial.print(F("[MQTT]  Terkirim ke topik: "));
      Serial.println(MQTT_TOPIC);

      // Indikator LED onboard ESP32 (GPIO 2): 3x kedip bila melewati batas, 1x kedip bila normal
      bool isWarning = (power > 100.0f) || (temp >= 40.0f) || (voltage < 198.0f) || (voltage > 231.0f);
      int blinks = isWarning ? 3 : 1;
      for (int i = 0; i < blinks; i++) {
        digitalWrite(LED_STATUS, HIGH);
        delay(60);
        digitalWrite(LED_STATUS, LOW);
        if (i + 1 < blinks) delay(60);
      }
    } else {
      Serial.println(F("[MQTT]  Gagal publish payload!"));
    }
  } else {
    Serial.println(F("[MQTT]  Broker belum terhubung, payload hanya tampil di Serial."));
  }
}

void setup() {
  Serial.begin(115200);
  delay(500);
  Serial.println(F("\n=== WATTCH Monitor — ESP32 + PZEM-004T + DHT11 ==="));

  pinMode(LED_STATUS, OUTPUT);
  digitalWrite(LED_STATUS, LOW);

  dht.begin();
  delay(1500); // Beri waktu inisialisasi sensor DHT11

  ensureWifiConnected();

  mqttClient.setServer(MQTT_BROKER, MQTT_PORT);
  mqttClient.setBufferSize(512);
}

void loop() {
  ensureWifiConnected();

  if (WiFi.status() == WL_CONNECTED) {
    if (!mqttClient.connected()) {
      ensureMqttConnected();
    } else {
      mqttClient.loop();
    }
  }

  unsigned long now = millis();
  if (now - lastSampleMs >= SAMPLE_INTERVAL_MS) {
    lastSampleMs = now;
    readAndPublishSensors();
  }
}
