// ==================== PENGATURAN WI-FI ====================
const char* WIFI_SSID     = "Redmi";
const char* WIFI_PASSWORD = "00000000";

// ==================== PENGATURAN MQTT ====================
// - Untuk GitHub Pages (Live Web) : "broker.emqx.io"
// - Untuk Mosquitto Lokal        : isi IP laptop Anda (mis. "192.168.1.15")
const char* MQTT_BROKER = "broker.emqx.io";
const int   MQTT_PORT   = 1883;
const char* MQTT_TOPIC  = "uas/2503321044/listrik/data";

// ==================== PENGATURAN INTERVAL ====================
// 5000 ms = baca dan kirim data setiap 5 detik
const unsigned long SAMPLE_INTERVAL_MS = 5000;

// ==================== PIN HARDWARE ESP32 ====================
#define PZEM_RX_PIN 16
#define PZEM_TX_PIN 17
#define DHT_PIN     4
#define DHT_TYPE    DHT11
#define LED_STATUS  2
