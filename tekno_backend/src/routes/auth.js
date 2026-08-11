const { Router } = require("express");
const { randomUUID } = require("crypto");
const { flows } = require("../store");
const openGateway = require("../services/openGateway");

const router = Router();

function resultPage(verified) {
  const title = verified ? "Doğrulama tamamlandı" : "Doğrulama başarısız";
  const message = verified
    ? "Numaranız doğrulandı. Uygulamaya geri dönebilirsiniz."
    : "Numara doğrulanamadı. Uygulamaya geri dönüp tekrar deneyin.";
  return `<!doctype html><html><head><meta charset="utf-8"><title>${title}</title></head>
  <body style="font-family:sans-serif;text-align:center;margin-top:15vh">
    <h2>${title}</h2><p>${message}</p>
  </body></html>`;
}

// Adim 2: Mobil uygulama telefon numarasini backend'e gonderir.
// Backend flow olusturur ve mobil uygulamanin acacagi /authorize linkini doner.
router.post("/number-verification/start", (req, res) => {
  const { phoneNumber } = req.body || {};
  if (!phoneNumber || !/^\+[1-9][0-9]{4,14}$/.test(phoneNumber)) {
    return res.status(400).json({ error: "INVALID_ARGUMENT", message: "Gecerli bir phoneNumber gerekli (E.164, orn: +905390000020)" });
  }

  const flowId = randomUUID();
  flows.set(flowId, {
    correlationId: req.correlationId,
    phoneNumber,
    status: "PENDING",
    createdAt: new Date().toISOString(),
  });

  res.json({
    flowId,
    correlationId: req.correlationId,
    authorizeUrl: openGateway.buildAuthorizeUrl(flowId),
  });
});

// Adim 5/6: Open Gateway, kullanici hucresel agdan onayladiktan sonra buraya
// code=operator_auth_code & state=flowId ile 302 yonlendirir.
router.get("/callback", async (req, res) => {
  const { code, state, error, error_description: errorDescription } = req.query;
  const flow = state && flows.get(state);
  if (!flow) return res.status(400).send(resultPage(false));

  if (error) {
    // Ornek: WiFi uzerinden denenirse Open Gateway
    // "error=access_denied&error_description=authentication failed." doner.
    // Aciklamayi da sakliyoruz; "neden basarisiz" sorusunun cevabi burada.
    flow.status = "FAILED";
    flow.error = errorDescription ? `${error}: ${errorDescription}` : String(error);
    return res.status(400).send(resultPage(false));
  }

  try {
    const token = await openGateway.exchangeCodeForToken(code);
    Object.assign(flow, token);

    const verified = await openGateway.verifyNumber(token.accessToken, flow.phoneNumber, flow.correlationId);
    flow.verified = verified;
    flow.status = "COMPLETED";

    res.send(resultPage(verified));
  } catch (err) {
    flow.status = "FAILED";
    flow.error = err.response?.data || err.message;
    res.status(502).send(resultPage(false));
  }
});

// Mobil uygulama bu endpoint'i polling ile sorgulayarak dogrulama sonucunu ogrenir.
router.get("/number-verification/status/:flowId", (req, res) => {
  const flow = flows.get(req.params.flowId);
  if (!flow) return res.status(404).json({ error: "NOT_FOUND", message: "flow bulunamadi" });

  res.json({
    flowId: req.params.flowId,
    correlationId: flow.correlationId,
    phoneNumber: flow.phoneNumber,
    status: flow.status,
    devicePhoneNumberVerified: flow.verified ?? null,
    error: flow.error ?? null,
  });
});

module.exports = router;
