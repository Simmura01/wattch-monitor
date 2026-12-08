// ==================== FUNGSI KONEKSI WI-FI ====================
void hubungkanWiFi() {
  if (WiFi.status() == WL_CONNECTED) return;

  unsigned long sekarang = millis();
  if (lastWifiAttemptMs != 0 && (sekarang - lastWifiAttemptMs) < 10000) return;
  lastWifiAttemptMs = sekarang;

  Serial.print(F("[WiFi] Menghubungkan ke "));
  Serial.println(WIFI_SSID);
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);

  unsigned long mulai = millis();
  while (WiFi.status() != WL_CONNECTED && (millis() - mulai) < 10000) {
    delay(400);
    Serial.print('.');
  }

  if (WiFi.status() == WL_CONNECTED) {
    Serial.print(F("\n[WiFi] Terhubung! IP ESP32: "));
    Serial.println(WiFi.localIP());
  } else {
    Serial.println(F("\n[WiFi] Gagal terhubung, coba ulang 10 detik lagi..."));
  }
}

// ==================== FUNGSI KONEKSI MQTT ====================
void hubungkanMQTT() {
  if (mqttClient.connected()) return;

  unsigned long sekarang = millis();
  if (lastMqttAttemptMs != 0 && (sekarang - lastMqttAttemptMs) < 5000) return;
  lastMqttAttemptMs = sekarang;

  String clientId = "ESP32_WATTCH_" + String((uint32_t)ESP.getEfuseMac(), HEX);
  Serial.print(F("[MQTT] Menghubungkan ke "));
  Serial.print(MQTT_BROKER);
  Serial.print(F(" sebagai "));
  Serial.print(clientId);
  Serial.print(F("... "));

  if (mqttClient.connect(clientId.c_str())) {
    Serial.println(F("BERHASIL"));
  } else {
    Serial.print(F("GAGAL (rc="));
    Serial.print(mqttClient.state());
    Serial.println(F(")"));
  }
}
