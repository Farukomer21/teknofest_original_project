// Sahte Turkcell Open Gateway sunucusu.
// Gercek credential/hucresel ag olmadan backend'in NV + QoD akisini test etmek icin.
//
// Iki sekilde kullanilir:
//   1. Ayri sunucu   : npm run mock            -> http://localhost:9090
//   2. Backend'e mount: ENABLE_MOCK_OGW=1      -> http://<host>:8080/mock-ogw
//
// (2), VM'de yalnizca 8080 portu disariya acik oldugu icin gerekli: telefonun
// /authorize adresini acabilmesi lazim, o da ayni porttan servis ediliyor.
//
// Spec'e uygun davranir (number-verification.yaml / quality-on-demand.yaml):
//  - /oauth2/authorize  -> 302 redirect_uri?code=...&state=...
//  - /oauth2/token      -> Basic auth dogrular, access_token doner
//  - /number-verification/v1/verify -> devicePhoneNumberVerified
//  - /quality-on-demand/v1/sessions -> 201 + qosStatus REQUESTED

const express = require("express");
const { randomUUID } = require("crypto");

const PORT = Number(process.env.MOCK_PORT || 9090);

// Mock'un tanidigi client bilgileri ve "SIM kartin" numarasi.
const CLIENT_ID = process.env.MOCK_CLIENT_ID || "test-client-id";
const CLIENT_SECRET = process.env.MOCK_CLIENT_SECRET || "test-client-secret";
const SIM_PHONE_NUMBER = process.env.MOCK_SIM_PHONE || "+905390000020";

// Hata senaryolarini denemek icin: MOCK_FAIL=qod | verify | token
const FAIL = process.env.MOCK_FAIL || "";

const codes = new Map(); // code -> { redirectUri, createdAt }
const tokens = new Map(); // accessToken -> { phoneNumber, expiresAt }

// Router olarak kuruluyor: hem tek basina dinleyebilir hem backend'e mount edilebilir.
const app = express.Router();
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use((req, _res, next) => {
  console.log(`[mock-ogw] ${req.method} ${req.path}`);
  next();
});

function errorBody(status, code, message) {
  return { status, code, message };
}

// --- Adim 4/5: Authorization Code Flow, 1. istek -------------------------
app.get("/oauth2/authorize", (req, res) => {
  const { response_type, client_id, redirect_uri, scope, state } = req.query;

  if (response_type !== "code") {
    return res.status(400).json(errorBody(400, "INVALID_ARGUMENT", "response_type=code olmali"));
  }
  if (client_id !== CLIENT_ID) {
    return res.status(401).json(errorBody(401, "UNAUTHENTICATED", "Bilinmeyen client_id"));
  }
  if (!redirect_uri) {
    return res.status(400).json(errorBody(400, "INVALID_ARGUMENT", "redirect_uri gerekli"));
  }
  // Scope kontrolu: iki dpv scope'u da istenmis mi (sartname geregi).
  const s = String(scope || "");
  const required = [
    "openid",
    "dpv:FraudPreventionAndDetection#number-verification:verify",
    "dpv:RequestedServiceProvision#quality-on-demand:sessions:create",
  ];
  const missing = required.filter((r) => !s.includes(r));
  if (missing.length) {
    return res
      .status(400)
      .json(errorBody(400, "INVALID_SCOPE", `Eksik scope: ${missing.join(", ")}`));
  }

  const code = randomUUID();
  codes.set(code, { redirectUri: redirect_uri, createdAt: Date.now() });

  // Gercekte kullanici hucresel agda dogrulanir, sonra 302 atilir.
  const location = new URL(redirect_uri);
  location.searchParams.set("code", code);
  if (state) location.searchParams.set("state", String(state));

  console.log(`[mock-ogw]   -> 302 ${location.toString()}`);
  res.redirect(302, location.toString());
});

// --- Adim 7/8: code -> access_token --------------------------------------
app.post("/oauth2/token", (req, res) => {
  if (FAIL === "token") {
    return res.status(401).json(errorBody(401, "UNAUTHENTICATED", "Mock: token adimi bilerek basarisiz"));
  }

  const auth = req.headers.authorization || "";
  if (!auth.startsWith("Basic ")) {
    return res.status(401).json(errorBody(401, "UNAUTHENTICATED", "Basic auth gerekli"));
  }
  const [id, secret] = Buffer.from(auth.slice(6), "base64").toString().split(":");
  if (id !== CLIENT_ID || secret !== CLIENT_SECRET) {
    return res.status(401).json(errorBody(401, "UNAUTHENTICATED", "client_id/client_secret hatali"));
  }

  const { grant_type, code, redirect_uri } = req.body;
  if (grant_type !== "authorization_code") {
    return res.status(400).json(errorBody(400, "INVALID_ARGUMENT", "grant_type=authorization_code olmali"));
  }
  const entry = codes.get(code);
  if (!entry) {
    return res.status(400).json(errorBody(400, "INVALID_ARGUMENT", "Gecersiz veya kullanilmis code"));
  }
  if (entry.redirectUri !== redirect_uri) {
    return res.status(400).json(errorBody(400, "INVALID_ARGUMENT", "redirect_uri eslesmedi"));
  }
  codes.delete(code); // code tek kullanimlik

  const accessToken = randomUUID();
  const expiresIn = Number(process.env.MOCK_TOKEN_TTL || 300);
  tokens.set(accessToken, {
    phoneNumber: SIM_PHONE_NUMBER,
    expiresAt: Date.now() + expiresIn * 1000,
  });

  res.json({
    access_token: accessToken,
    id_token: `mock-id-token-${randomUUID()}`,
    token_type: "Bearer",
    expires_in: expiresIn,
  });
});

function requireBearer(req, res) {
  const auth = req.headers.authorization || "";
  if (!auth.startsWith("Bearer ")) {
    res.status(401).json(errorBody(401, "UNAUTHENTICATED", "Bearer token gerekli"));
    return null;
  }
  const token = tokens.get(auth.slice(7));
  if (!token) {
    res.status(401).json(errorBody(401, "UNAUTHENTICATED", "Gecersiz access_token"));
    return null;
  }
  if (token.expiresAt < Date.now()) {
    res.status(401).json(errorBody(401, "AUTHENTICATION_REQUIRED", "access_token suresi doldu"));
    return null;
  }
  return token;
}

// --- Adim 9/10: numara dogrulama -----------------------------------------
app.post("/number-verification/v1/verify", (req, res) => {
  const token = requireBearer(req, res);
  if (!token) return;

  if (FAIL === "verify") {
    return res
      .status(403)
      .json(
        errorBody(
          403,
          "NUMBER_VERIFICATION.USER_NOT_AUTHENTICATED_BY_MOBILE_NETWORK",
          "Mock: hucresel ag disindan baglanildi"
        )
      );
  }

  const { phoneNumber, hashedPhoneNumber } = req.body || {};
  if (!phoneNumber && !hashedPhoneNumber) {
    return res.status(400).json(errorBody(400, "INVALID_ARGUMENT", "phoneNumber veya hashedPhoneNumber gerekli"));
  }
  if (phoneNumber && hashedPhoneNumber) {
    return res.status(400).json(errorBody(400, "INVALID_ARGUMENT", "Yalnizca biri gonderilmeli"));
  }

  // Sadece token'a bagli numara true doner.
  res.json({ devicePhoneNumberVerified: phoneNumber === token.phoneNumber });
});

// --- Adim 14/15: QoD oturumu ---------------------------------------------
app.post("/quality-on-demand/v1/sessions", (req, res) => {
  const token = requireBearer(req, res);
  if (!token) return;

  if (FAIL === "qod") {
    return res
      .status(422)
      .json(
        errorBody(
          422,
          "QUALITY_ON_DEMAND.QOS_PROFILE_NOT_APPLICABLE",
          "Mock: QoS profili su an kullanilamiyor"
        )
      );
  }

  const { duration, applicationServer, qosProfile, device } = req.body || {};

  // 3-legged token'da device GONDERILMEMELI (spec: 422 UNNECESSARY_IDENTIFIER).
  if (device) {
    return res
      .status(422)
      .json(errorBody(422, "UNNECESSARY_IDENTIFIER", "Cihaz zaten access token ile tanimli"));
  }
  if (!duration || duration < 1) {
    return res.status(400).json(errorBody(400, "INVALID_ARGUMENT", "duration gerekli"));
  }
  if (!applicationServer?.ipv4Address) {
    return res.status(400).json(errorBody(400, "INVALID_ARGUMENT", "applicationServer.ipv4Address gerekli"));
  }
  if (qosProfile !== "teknofest2026") {
    return res.status(400).json(errorBody(400, "INVALID_ARGUMENT", "qosProfile 'teknofest2026' olmali"));
  }

  res.status(201).json({
    sessionId: randomUUID(),
    duration,
    applicationServer,
    qosProfile,
    qosStatus: "REQUESTED",
  });
});

module.exports = app;

// Dogrudan calistirildiysa kendi portunda dinle (npm run mock).
if (require.main === module) {
  const standalone = express();
  standalone.use(app);
  standalone.listen(PORT, () => {
    console.log(`[mock-ogw] http://localhost:${PORT} dinliyor`);
    console.log(`[mock-ogw] client_id=${CLIENT_ID} sim=${SIM_PHONE_NUMBER}${FAIL ? ` FAIL=${FAIL}` : ""}`);
  });
}
