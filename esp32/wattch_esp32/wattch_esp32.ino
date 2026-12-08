/**
 * WATTCH Monitor — ESP32 + PZEM-004T v3.0 + DHT11
 * File Utama (setup & loop). Fungsi lainnya dipisah per tab agar mudah dibaca:
 *   - config.h             : Pengaturan Wi-Fi, MQTT, pin, dan interval
 *   - fungsi_wifi_mqtt.ino : Fungsi koneksi Wi-Fi & broker MQTT
 *   - fungsi_sensor.ino    : Fungsi baca PZEM-004T, DHT11, format JSON, & kirim
 */

#include <WiFi.h>
#include <PubSubClient.h>
#include <PZEM004Tv30.h>
#include <DHT.h>
#include "config.h"

// Objek global sensor & jaringan (dipakai bersama oleh tab .ino lainnya)
PZEM004Tv30 pzem(Serial2, PZEM_RX_PIN, PZEM_TX_PIN);
DHT dht(DHT_PIN, DHT_TYPE);
WiFiClient espClient;
PubSubClient mqttClient(espClient);

unsigned long lastSampleMs = 0;
unsigned long lastWifiAttemptMs = 0;
unsigned long lastMqttAttemptMs = 0;

void setup() {
  Serial.begin(115200);
  delay(500);
  Serial.println(F("\n=== WATTCH Monitor — ESP32 + PZEM-004T + DHT11 ==="));

  pinMode(LED_STATUS, OUTPUT);
  digitalWrite(LED_STATUS, LOW);

  dht.begin();
  delay(1500); 

  hubungkanWiFi();
  mqttClient.setServer(MQTT_BROKER, MQTT_PORT);
  mqttClient.setBufferSize(512);
}

void loop() {
  hubungkanWiFi();

  if (WiFi.status() == WL_CONNECTED) {
    if (!mqttClient.connected()) {
      hubungkanMQTT();
    } else {
      mqttClient.loop();
    }
  }

  // Jalankan pembacaan sensor setiap 5 detik tanpa memblokir loop
  unsigned long sekarang = millis();
  if (sekarang - lastSampleMs >= SAMPLE_INTERVAL_MS) {
    lastSampleMs = sekarang;
    bacaSensorDanKirim();
  }
}
