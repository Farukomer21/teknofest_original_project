const { Router } = require("express");
const fs = require("fs");
const path = require("path");
const { randomUUID } = require("crypto");
const config = require("../config");
const aiRunner = require("../services/aiRunner");

/**
 * Parcali (resumable) yukleme.
 *
 * 1080p kaydi ~119 MB; tek parca gonderimde baglanti koparsa bastan basliyordu.
 * Burada istemci dosyayi dilimler halinde gonderir, kopma halinde backend'e
 * "kac bayt aldin" diye sorup oradan devam eder.
 *
 *   POST /api/video/upload/start          -> { uploadId }
 *   GET  /api/video/upload/:id/offset     -> { offset }
 *   POST /api/video/upload/:id/append     -> ham bayt ekler (Content-Range yok, sirali)
 *   POST /api/video/upload/:id/finish     -> remux + AI tetikler, executionId doner
 *
 * Tam multipart protokolu yerine "sirali append + offset" secildi: istemciyi biz
 * yazdigimiz icin yeterli, ve durum tek bir dosyanin boyutundan okunabildigi
 * icin ayrica kayit tutmaya gerek kalmiyor.
 */
const router = Router();

/** uploadId -> executionId (ayni klasoru paylasirlar) */
const uploads = new Map();

function partPath(executionId) {
  return path.join(config.inputDir, executionId, "source.part");
}

router.post("/start", (req, res) => {
  const executionId = randomUUID();
  const uploadId = randomUUID();
  fs.mkdirSync(path.join(config.inputDir, executionId), { recursive: true });
  fs.writeFileSync(partPath(executionId), "");
  uploads.set(uploadId, executionId);

  res.status(201).json({ uploadId, executionId });
});

/** Kopma sonrasi istemci buradan devam noktasini ogrenir. */
router.get("/:uploadId/offset", (req, res) => {
  const executionId = uploads.get(req.params.uploadId);
  if (!executionId) return res.status(404).json({ error: "NOT_FOUND", message: "upload bulunamadi" });

  const file = partPath(executionId);
  const offset = fs.existsSync(file) ? fs.statSync(file).size : 0;
  res.json({ uploadId: req.params.uploadId, executionId, offset });
});

/**
 * Dilimi dosyanin sonuna ekler.
 * `offset` sorgu parametresi istemcinin nerede oldugunu dogrular; uyusmazsa
 * 409 doner ve istemci /offset ile senkronlanir. Boylece cift gonderim ya da
 * atlanan dilim sessizce bozuk dosya uretmez.
 */
router.post("/:uploadId/append", express_raw, (req, res) => {
  const executionId = uploads.get(req.params.uploadId);
  if (!executionId) return res.status(404).json({ error: "NOT_FOUND", message: "upload bulunamadi" });

  const file = partPath(executionId);
  const current = fs.existsSync(file) ? fs.statSync(file).size : 0;
  const claimed = Number(req.query.offset);

  if (Number.isFinite(claimed) && claimed !== current) {
    return res.status(409).json({ error: "OFFSET_MISMATCH", expected: current, got: claimed });
  }
  if (!req.body?.length) {
    return res.status(400).json({ error: "INVALID_ARGUMENT", message: "bos dilim" });
  }

  fs.appendFileSync(file, req.body);
  res.json({ offset: current + req.body.length });
});

/** Tum dilimler gonderildikten sonra: dosyayi tamamla, remux + AI baslat. */
router.post("/:uploadId/finish", (req, res) => {
  const executionId = uploads.get(req.params.uploadId);
  if (!executionId) return res.status(404).json({ error: "NOT_FOUND", message: "upload bulunamadi" });

  const file = partPath(executionId);
  if (!fs.existsSync(file) || fs.statSync(file).size === 0) {
    return res.status(400).json({ error: "EMPTY_UPLOAD", message: "hic veri alinmadi" });
  }

  // Beklenen boyut verildiyse dogrula — yarim dosyayi AI'a vermeyelim.
  const expected = Number(req.body?.totalBytes);
  const actual = fs.statSync(file).size;
  if (Number.isFinite(expected) && expected > 0 && expected !== actual) {
    return res.status(409).json({ error: "SIZE_MISMATCH", expected, actual });
  }

  fs.renameSync(file, aiRunner.paths(executionId).sourcePath);
  uploads.delete(req.params.uploadId);

  aiRunner.processUpload(executionId);
  res.status(202).json({ executionId, status: "PROCESSING", bytes: actual });
});

/** Ham govde okuyucu: multipart sarmalayicisi olmadan dogrudan bayt alir. */
function express_raw(req, res, next) {
  const chunks = [];
  let size = 0;
  req.on("data", (c) => {
    chunks.push(c);
    size += c.length;
  });
  req.on("end", () => {
    req.body = Buffer.concat(chunks, size);
    next();
  });
  req.on("error", next);
}

module.exports = router;
