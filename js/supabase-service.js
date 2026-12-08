/**
 * Layanan baca-saja (Read-Only) ke Supabase REST API untuk Web GitHub Pages.
 * Hanya memakai anon/publishable key dengan RLS SELECT publik.
 */
window.WattchSupabaseService = (function () {
  function isConfigured(cfg) {
    return Boolean(
      cfg &&
        cfg.url &&
        cfg.anonKey &&
        !cfg.url.includes("PROJECT_ID_ANDA") &&
        !cfg.anonKey.includes("ANON_KEY_ANDA")
    );
  }

  async function fetchRecentRows(cfg, limit = 200) {
    if (!isConfigured(cfg)) return null;

    const baseUrl = cfg.url.trim().replace(/\/+$/, "").replace(/\/rest\/v1$/i, "");
    const table = cfg.table || "monitoring_listrik";
    const endpoint =
      `${baseUrl}/rest/v1/${encodeURIComponent(table)}` +
      `?select=id,waktu,tegangan,arus,daya,energi,pf,suhu,kelembapan,status&order=id.desc&limit=${limit}`;

    const headers = {
      apikey: cfg.anonKey,
      Prefer: "count=exact"
    };
    if (cfg.anonKey.trim().startsWith("eyJ")) {
      headers.Authorization = "Bearer " + cfg.anonKey.trim();
    }

    const response = await fetch(endpoint, {
      cache: "no-store",
      headers
    });

    if (!response.ok) {
      throw new Error("Supabase HTTP " + response.status);
    }

    let totalRows = null;
    const contentRange = response.headers.get("content-range");
    if (contentRange && contentRange.includes("/")) {
      const parsedTotal = Number(contentRange.split("/")[1]);
      if (Number.isFinite(parsedTotal)) {
        totalRows = parsedTotal;
      }
    }

    const rows = await response.json();
    // Urutkan dari lama ke baru agar grafik dan riwayat ter-ingest kronologis
    return {
      rows: Array.isArray(rows) ? rows.reverse() : [],
      totalRows
    };
  }

  return {
    isConfigured,
    fetchRecentRows
  };
})();
