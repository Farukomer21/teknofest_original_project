const express = require("express");
const cors = require("cors");
const morgan = require("morgan");
const fs = require("fs");

const config = require("./config");
const correlator = require("./middleware/correlator");
const authRoutes = require("./routes/auth");
const qodRoutes = require("./routes/qod");
const videoRoutes = require("./routes/video");

fs.mkdirSync(config.inputDir, { recursive: true });
fs.mkdirSync(config.outputDir, { recursive: true });

const app = express();
app.use(cors());
app.use(morgan("dev"));
app.use(express.json());
app.use(correlator);

/**
 * Saglik yoklamasi. `mode` alani hangi Open Gateway'e bagli oldugumuzu soyler —
 * uygulama bunu ust barda gosterir, boylece yanlis modda demo yapma riski kalmaz.
 */
app.get("/health", (_req, res) =>
  res.json({ status: "ok", mode: config.ogw.mock ? "mock" : "live", ogwBaseUrl: config.ogw.baseUrl })
);

// NV_MOCK=true iken sahte gateway ayni portta servis edilir (VM'de yalnizca
// 8080 disariya acik, telefon /authorize'i ancak buradan acabilir).
if (config.ogw.mock) {
  app.use("/mock-ogw", require("../mock/ogwMock"));
  console.log(`NV_MOCK=true — sahte Open Gateway: ${config.ogw.baseUrl}`);
}

app.use("/api/auth", authRoutes);
app.use("/api/qod", qodRoutes);
app.use("/api/video", videoRoutes);

// eslint-disable-next-line no-unused-vars
app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ error: "INTERNAL", message: err.message });
});

app.listen(config.port, () => {
  console.log(`Teknofest backend dinliyor: http://localhost:${config.port}`);
});
