/**
 * Konfigurasi internal frontend WATTCH Monitor.
 * Pengaturan MQTT utama dikelola dari backend (backend/config.py -> data/telemetry.json).
 */
window.WATTCH_CONFIG = {
  // Sumber sinkronisasi dari backend (dihasilkan otomatis oleh mqtt_subscriber.py / generate_report.py)
  snapshotUrl: "data/telemetry.json",

  // Fallback endpoint stream jika snapshot belum tersedia
  stream: {
    wsUrl: "wss://broker.emqx.io:8084/mqtt",
    topic: "uas/2503321044/listrik/data"
  },

  // Pengaturan Supabase (isi dengan Project URL & Anon Key yang aman untuk publik/read-only)
  supabase: {
    url: "https://yigzxjbkgcxjacquppsh.supabase.co/rest/v1/",
    anonKey: "sb_publishable_NHrmt-BdwhkB-eugetAPEg_u-FHg2gf",
    table: "monitoring_listrik"
  },

  // Batas aman default sesuai Proposal TEE-320
  thresholds: {
    powerMax: 100,
    tempMax: 40,
    voltageMin: 198,
    voltageMax: 231
  },

  // Kapasitas tampilan
  limits: {
    chartPoints: 40,
    historyMaxRows: 500,
    tableVisibleRows: 12,
    alarmLogMax: 8,
    targetRows: 100,
    previewFallbackDelayMs: 3500,
    previewIntervalMs: 3000
  },

  // Definisi 7 kartu KPI sensor
  tiles: [
    { key: "v", label: "Tegangan", unit: "V", decimals: 1, min: 180, max: 260, type: "ring" },
    { key: "a", label: "Arus", unit: "A", decimals: 3, min: 0, max: 1.5, type: "ring" },
    { key: "p", label: "Daya", unit: "W", decimals: 1, min: 0, max: 250, type: "ring" },
    { key: "kwh", label: "Energi", unit: "kWh", decimals: 4, type: "bars" },
    { key: "pf", label: "Faktor daya", unit: "", decimals: 2, min: 0, max: 1, type: "ring" },
    { key: "t", label: "Suhu", unit: "°C", decimals: 1, min: 20, max: 50, type: "ring" },
    { key: "hu", label: "Kelembapan", unit: "%RH", decimals: 0, min: 0, max: 100, type: "ring" }
  ],

  // Definisi tab grafik
  chartMetrics: {
    p: { label: "Daya", unit: "W", min: 0, max: 250, decimals: 1 },
    v: { label: "Tegangan", unit: "V", min: 180, max: 250, decimals: 1 },
    a: { label: "Arus", unit: "A", min: 0, max: 1.5, decimals: 3 },
    t: { label: "Suhu", unit: "°C", min: 20, max: 50, decimals: 1 },
    hu: { label: "Kelembapan", unit: "%RH", min: 0, max: 100, decimals: 0 }
  }
};
