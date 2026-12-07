/**
 * Layanan stream latar belakang WATTCH Monitor.
 * Terhubung otomatis menggunakan konfigurasi yang disinkronkan dari backend.
 */
window.WattchMqttService = (function () {
  let client = null;

  function toNumber(value, fallback = 0) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : fallback;
  }

  /**
   * Menormalisasi payload JSON sensor dari ESP32 atau snapshot SQLite.
   */
  function normalizePayload(raw) {
    if (!raw || typeof raw !== "object") return null;

    const v = toNumber(raw.tegangan ?? raw.voltage ?? raw.v, NaN);
    const a = toNumber(raw.arus ?? raw.current ?? raw.a, NaN);
    const p = toNumber(raw.daya ?? raw.power ?? raw.p, NaN);
    const kwh = toNumber(raw.energi ?? raw.energy ?? raw.kwh, 0);
    const pf = toNumber(raw.pf ?? raw.power_factor, 0);
    const t = toNumber(raw.suhu ?? raw.temperature ?? raw.t, NaN);
    const hu = toNumber(raw.kelembapan ?? raw.humidity ?? raw.hu, 0);

    if (!Number.isFinite(v) || !Number.isFinite(p) || !Number.isFinite(t)) {
      return null;
    }

    return {
      v,
      a: Number.isFinite(a) ? a : 0,
      p,
      kwh,
      pf,
      t,
      hu,
      waktu: typeof raw.waktu === "string" ? raw.waktu : null
    };
  }

  function connect({ wsUrl, topic, onStatus, onReading }) {
    disconnect();

    if (typeof window.mqtt === "undefined" || !wsUrl || !topic) {
      onStatus("offline");
      return;
    }

    const clientId = "wattch_viewer_" + Math.random().toString(16).slice(2, 10);

    try {
      client = window.mqtt.connect(wsUrl.trim(), {
        clientId,
        clean: true,
        connectTimeout: 8000,
        reconnectPeriod: 5000
      });
    } catch (_) {
      onStatus("offline");
      return;
    }

    client.on("connect", function () {
      client.subscribe(topic.trim(), { qos: 0 }, function (err) {
        onStatus(err ? "offline" : "connected");
      });
    });

    client.on("reconnect", function () {
      onStatus("connecting");
    });

    client.on("offline", function () {
      onStatus("offline");
    });

    client.on("error", function () {
      onStatus("offline");
    });

    client.on("message", function (_topic, payloadBuffer) {
      try {
        const parsed = JSON.parse(payloadBuffer.toString());
        const reading = normalizePayload(parsed);
        if (reading) {
          onReading(reading);
        }
      } catch (_) {
        // Abaikan payload non-JSON
      }
    });
  }

  function disconnect() {
    if (client) {
      try {
        client.end(true);
      } catch (_) {}
      client = null;
    }
  }

  return {
    connect,
    disconnect,
    normalizePayload
  };
})();
