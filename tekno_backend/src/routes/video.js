const { Router } = require("express");
const multer = require("multer");
const fs = require("fs");
const path = require("path");
const { randomUUID } = require("crypto");
const config = require("../config");
const aiRunner = require("../services/aiRunner");

const router = Router();

// Parcali (resumable) yukleme — /api/video/upload/* altinda.
// Tek parca yol (/api/video/upload) yedek olarak duruyor.
router.use("/upload", require("./upload"));

const storage = multer.diskStorage({
  destination: (req, _file, cb) => {
    const dir = path.join(config.inputDir, req.executionId);
    fs.mkdirSync(dir, { recursive: true });
    cb(null, dir);
  },
  // Ham yukleme: telefondan gelen HLS kaydi MPEG-TS olabilir. Gercek MP4'e
  // cevirme isini aiRunner.processUpload yapar.
  filename: (_req, _file, cb) => cb(null, "source.bin"),
});

const upload = multer({
  storage,
  limits: { fileSize: 2 * 1024 * 1024 * 1024 }, // 2GB
});

function assignExecutionId(req, _res, next) {
  req.executionId = randomUUID();
  next();
}

// Sartname 4.1: mobil uygulama kaydettigi videoyu backend'e yukler; backend
// video.mp4'u paylasimli klasore yazip AI konteynerini tetikler ve hemen 202 doner.
router.post("/upload", assignExecutionId, upload.single("video"), (req, res) => {
  if (!req.file) return res.status(400).json({ error: "INVALID_ARGUMENT", message: "video alani (multipart) gerekli" });

  aiRunner.processUpload(req.executionId);
  res.status(202).json({ executionId: req.executionId, status: "PROCESSING" });
});

/**
 * En son kaydin MP4'u — sahnede executionId aramamak icin.
 * Lifebox'a yuklenecek dosya tarayiciya bu adresten indirilir.
 */
router.get("/latest/mp4", (_req, res) => {
  const latest = findLatestExecution();
  if (!latest) {
    return res.status(404).json({ error: "NOT_FOUND", message: "Henuz kayit yok" });
  }
  const { videoPath } = aiRunner.paths(latest);
  res.download(videoPath, downloadName(videoPath));
});

/**
 * Indirilecek dosyanin adi: kaydin TURKIYE SAATINE gore zamani.
 *
 * Onceden hep "video.mp4" gonderiliyordu; tarayici ust uste indirmelerde
 * "video (3).mp4" diye numaralandiriyor ve hangi kaydin hangisi oldugu
 * anlasilmiyordu. Ad artik dosyanin yazilma zamanindan turetiliyor.
 *
 * VM saati UTC; Europe/Istanbul'a cevirmek icin Intl kullaniliyor.
 */
function downloadName(videoPath) {
  const parts = new Intl.DateTimeFormat("tr-TR", {
    timeZone: "Europe/Istanbul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).formatToParts(fs.statSync(videoPath).mtime);

  const get = (type) => parts.find((part) => part.type === type).value;
  return `teknofest_${get("year")}-${get("month")}-${get("day")}_${get("hour")}-${get("minute")}-${get("second")}.mp4`;
}

/** Icinde hazir video.mp4 bulunan en yeni execution klasoru. */
function findLatestExecution() {
  if (!fs.existsSync(config.inputDir)) return null;
  return fs
    .readdirSync(config.inputDir)
    .map((id) => ({ id, video: path.join(config.inputDir, id, "video.mp4") }))
    .filter((e) => fs.existsSync(e.video))
    .map((e) => ({ ...e, at: fs.statSync(e.video).mtimeMs }))
    .sort((a, b) => b.at - a.at)[0]?.id;
}

// Lifebox'a yuklemek icin: remux edilmis gercek MP4'u geri indirir.
router.get("/:executionId/mp4", (req, res) => {
  const { videoPath } = aiRunner.paths(req.params.executionId);
  if (!fs.existsSync(videoPath)) {
    return res.status(404).json({ error: "NOT_FOUND", message: "MP4 henuz hazir degil" });
  }
  res.download(videoPath, downloadName(videoPath));
});

// AI Result sekmesi: results.json durumu/icerigi.
router.get("/results/:executionId", (req, res) => {
  const status = aiRunner.getStatus(req.params.executionId);
  if (!status) return res.status(404).json({ error: "NOT_FOUND", message: "execution bulunamadi" });
  res.json(status);
});

/**
 * AI imajinin SHA256 parmak izi.
 *
 * Hakem inference'tan once bu degeri yarismacinin ibraz ettigiyle karsilastiriyor
 * (sartname 1.5). Uygulama ekranda gosteriyor ki sahnede terminal acmak
 * gerekmesin.
 */
router.get("/image", async (_req, res) => {
  res.json(await aiRunner.getImageInfo());
});

/** Konteynerin gercek stdout/stderr'i + cikis kodu. */
router.get("/logs/:executionId", (req, res) => {
  const logs = aiRunner.getLogs(req.params.executionId);
  if (!logs) return res.status(404).json({ error: "NOT_FOUND", message: "execution bulunamadi" });
  res.json(logs);
});

/**
 * Inference'i baslatir (ilk kez ya da yeniden).
 *
 * `processUpload` artik inference'i kendiliginden baslatmiyor — 5 dakikalik
 * kayit/disa aktarma penceresi ile inference'in 10 dakikalik butcesi ayri
 * (sartname 1.4 / 1.5). Mobil uygulama galeriye kaydetme bittikten sonra burayi
 * cagiriyor.
 *
 * Ayni uc yeniden deneme icin de kullaniliyor: video.mp4 diskte durdugu icin
 * yalnizca konteyneri tekrar calistirmak yeterli. Onceki sonuc varsa silinir,
 * aksi halde eski results.json yeni deneme sanilir.
 */
function startInference(req, res) {
  const { executionId } = req.params;
  const { videoPath, resultsPath } = aiRunner.paths(executionId);

  if (!fs.existsSync(videoPath)) {
    return res.status(404).json({ error: "NOT_FOUND", message: "video.mp4 bulunamadi — once yukleme yapilmali" });
  }

  const status = aiRunner.getStatus(executionId);
  if (status?.status === "PROCESSING") {
    return res.status(409).json({ error: "ALREADY_RUNNING", message: "inference halen suruyor" });
  }

  if (fs.existsSync(resultsPath)) fs.rmSync(resultsPath);
  aiRunner.runInference(executionId);
  res.status(202).json({ executionId, status: "PROCESSING" });
}

router.post("/infer/:executionId", startInference);
// Eski ad; mobil surumler arasinda uyum icin duruyor.
router.post("/retry/:executionId", startInference);

module.exports = router;
