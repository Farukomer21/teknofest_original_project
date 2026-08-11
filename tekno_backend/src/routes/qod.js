const { Router } = require("express");
const { flows } = require("../store");
const openGateway = require("../services/openGateway");

const router = Router();

// Adim 12-16: NV tamamlanmis flow uzerinden QoD oturumu acar.
router.post("/sessions", async (req, res) => {
  const { flowId, duration } = req.body || {};
  if (!flowId || !duration) {
    return res.status(400).json({ error: "INVALID_ARGUMENT", message: "flowId ve duration (saniye) gerekli" });
  }

  const flow = flows.get(flowId);
  if (!flow) return res.status(404).json({ error: "NOT_FOUND", message: "flow bulunamadi" });
  if (!flow.accessToken || flow.status !== "COMPLETED") {
    return res.status(409).json({ error: "NV_NOT_COMPLETED", message: "Once Number Verification tamamlanmali" });
  }
  if (flow.expiresAt && flow.expiresAt < Date.now()) {
    return res.status(401).json({ error: "TOKEN_EXPIRED", message: "access_token suresi doldu, NV adimini tekrarlayin" });
  }

  try {
    const session = await openGateway.createQodSession(flow.accessToken, duration, flow.correlationId);
    flow.qod = session;
    res.status(201).json(session);
  } catch (err) {
    res.status(err.response?.status || 502).json({ error: "QOD_FAILED", details: err.response?.data || err.message });
  }
});

module.exports = router;
