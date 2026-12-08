// ==================== FUNGSI BACA SENSOR & KIRIM MQTT ====================
void bacaSensorDanKirim() {
  // 1. Baca PZEM-004T v3.0
  float voltage = pzem.voltage();
  float current = pzem.current();
  float power   = pzem.power();
  float energy  = pzem.energy();
  float pf      = pzem.pf();

  // 2. Baca DHT11
  float temp = dht.readTemperature();
  float hum  = dht.readHumidity();

  // 3. Cek validitas data (abaikan jika NaN agar JSON tidak rusak)
  bool pzemValid = !(isnan(voltage) || isnan(current) || isnan(power) || isnan(energy) || isnan(pf));
  bool dhtValid  = !(isnan(temp) || isnan(hum));

  Serial.println(F("--------------------------------------------------"));
  if (!pzemValid) {
    Serial.println(F("[PERINGATAN] PZEM-004T gagal / NaN (cek kabel TX/RX & AC 220V)."));
  } else {
    Serial.printf("[PZEM]  V=%.1f V | I=%.3f A | P=%.1f W | E=%.4f kWh | PF=%.2f\n",
                  voltage, current, power, energy, pf);
  }

  if (!dhtValid) {
    Serial.println(F("[PERINGATAN] DHT11 gagal / NaN (cek GPIO4 & VCC/GND)."));
  } else {
    Serial.printf("[DHT11] Suhu=%.1f C | Kelembapan=%.1f %%\n", temp, hum);
  }

  if (!pzemValid || !dhtValid) {
    Serial.println(F("[MQTT] Pengiriman dilewati karena data sensor belum lengkap."));
    return;
  }

  // 4. Kemas ke format JSON
  char payload[256];
  snprintf(
    payload,
    sizeof(payload),
    "{\"tegangan\":%.1f,\"arus\":%.3f,\"daya\":%.1f,\"energi\":%.4f,\"pf\":%.2f,\"suhu\":%.1f,\"kelembapan\":%.1f}",
    voltage, current, power, energy, pf, temp, hum
  );

  Serial.print(F("[JSON]  "));
  Serial.println(payload);

  // 5. Kirim (publish) ke Broker MQTT
  if (mqttClient.connected()) {
    bool terkirim = mqttClient.publish(MQTT_TOPIC, payload);
    if (terkirim) {
      Serial.print(F("[MQTT]  Terkirim ke topik: "));
      Serial.println(MQTT_TOPIC);

      // LED onboard kedip 3x jika melewati batas peringatan, 1x jika normal
      bool adaPeringatan = (power > 100.0f) || (temp >= 40.0f) || (voltage < 198.0f) || (voltage > 231.0f);
      kedipkanLED(adaPeringatan ? 3 : 1);
    } else {
      Serial.println(F("[MQTT]  Gagal publish payload!"));
    }
  } else {
    Serial.println(F("[MQTT]  Broker belum terhubung, payload hanya tampil di Serial."));
  }
}

// ==================== FUNGSI INDIKATOR LED ONBOARD ====================
void kedipkanLED(int jumlah) {
  for (int i = 0; i < jumlah; i++) {
    digitalWrite(LED_STATUS, HIGH);
    delay(60);
    digitalWrite(LED_STATUS, LOW);
    if (i + 1 < jumlah) delay(60);
  }
}
