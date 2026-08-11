require("dotenv").config();
const path = require("path");

const dataDir = path.resolve(process.cwd(), process.env.DATA_DIR || "./data");
const publicUrl = process.env.BACKEND_PUBLIC_URL || "http://localhost:8080";

/** "true"/"1" kabul edilir. ENABLE_MOCK_OGW=1 eski yazim, yine calisiyor. */
const flag = (value) => value === "true" || value === "1";
const isMock = flag(process.env.NV_MOCK) || flag(process.env.ENABLE_MOCK_OGW);

module.exports = {
  port: Number(process.env.PORT || 8080),
  publicUrl,

  ogw: {
    /**
     * Mock mu gercek Open Gateway mi.
     *
     * Tek anahtar: NV_MOCK=true iken sahte gateway, false iken Turkcell.
     * Gercek Number Verification hucresel ag + Turkcell hatti gerektirdigi icin
     * elinde Turkcell SIM olmayan gelistiricinin akisin geri kalanini (kayit,
     * yukleme, AI, galeri) denemesi bu bayrakla mumkun oluyor.
     *
     * Kapsam NV ile sinirli DEGIL: QoD ayni access_token'i kullandigi icin
     * bayrak ikisini birden belirler.
     *
     * ENABLE_MOCK_OGW eski adi; geriye uyum icin hala okunuyor.
     */
    mock: isMock,
    baseUrl: isMock
      ? process.env.MOCK_OGW_BASE_URL || `${publicUrl}/mock-ogw`
      : process.env.OGW_BASE_URL || "https://opengateway.turkcell.com.tr",
    clientId: isMock
      ? process.env.MOCK_OGW_CLIENT_ID || "test-client-id"
      : process.env.OGW_CLIENT_ID || "",
    clientSecret: isMock
      ? process.env.MOCK_OGW_CLIENT_SECRET || "test-client-secret"
      : process.env.OGW_CLIENT_SECRET || "",
    callbackPath: process.env.OGW_CALLBACK_PATH || "/api/auth/callback",
    scope:
      "openid dpv:RequestedServiceProvision#quality-on-demand:sessions:create dpv:FraudPreventionAndDetection#number-verification:verify",
    qosProfile: "teknofest2026",
  },

  ai: {
    image: process.env.AI_DOCKER_IMAGE || "teknofest-2026/akilli-yol:latest",
    useGpu: (process.env.AI_USE_GPU || "true") === "true",
  },

  dataDir,
  inputDir: path.join(dataDir, "input"),
  outputDir: path.join(dataDir, "output"),

  /**
   * Yarisma platformunun Web UI'inin "Select a file..." listesini okudugu dizin.
   * Remux edilen MP4 buraya da kopyalanir; boylece hakemler ayni videoyu
   * Web UI'dan dosya yuklemeden secebilir (operasyon rehberi 3.1).
   * Bos birakilirsa kopyalama yapilmaz (yerel gelistirme).
   */
  commonInputsDir: process.env.COMMON_INPUTS_DIR || "",
};
