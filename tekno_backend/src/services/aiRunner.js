const { spawn } = require("child_process");
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const config = require("../config");
const { executions } = require("../store");

function paths(executionId) {
  const inputDir = path.join(config.inputDir, executionId);
  const outputDir = path.join(config.outputDir, executionId);
  return {
    inputDir,
    outputDir,
    /** Telefondan gelen ham dosya (HLS kaydi MPEG-TS olabilir). */
    sourcePath: path.join(inputDir, "source.bin"),
    /** AI imajina verilen gercek MP4. */
    videoPath: path.join(inputDir, "video.mp4"),
    resultsPath: path.join(outputDir, "results.json"),
  };
}

/**
 * Yuklenen dosyayi gercek MP4 konteynerine cevirir.
 *
 * Mobil taraf HLS'i segment segment indirip birlestiriyor; ortaya cikan dosya
 * gecerli ama MPEG-TS konteynerinde. `-c copy` yeniden kodlamaz, yalnizca
 * konteyneri degistirir (100 MB'lik kayit icin ~1 sn). Girdi zaten MP4 ise
 * islem yine ucuzdur ve faststart ekler.
 */
function remuxToMp4(executionId) {
  const { sourcePath, videoPath } = paths(executionId);

  return new Promise((resolve, reject) => {
    const proc = spawn("ffmpeg", [
      "-nostdin",
      "-loglevel", "error",
      "-y",
      "-i", sourcePath,
      "-c", "copy",
      "-bsf:a", "aac_adtstoasc",
      "-movflags", "+faststart",
      videoPath,
    ]);

    let stderr = "";
    proc.stderr.on("data", (c) => (stderr += c.toString()));
    proc.on("error", (err) => reject(new Error(`ffmpeg calistirilamadi: ${err.message}`)));
    proc.on("close", (code) => {
      if (code === 0 && fs.existsSync(videoPath)) return resolve();
      reject(new Error(`ffmpeg remux basarisiz (${code}): ${stderr.slice(0, 300)}`));
    });
  });
}

// Sartname: AI imaji /app/data/input/video.mp4 okur, /app/data/output/results.json yazar
// (bkz. GeneralCelebi/main.py, Dockerfile). Bu fonksiyon o imaji tetikler.
/**
 * Yuklemeden sonraki tam is akisi: remux -> AI konteyneri.
 * Cagiran taraf beklemez; durum `executions` uzerinden takip edilir.
 */
/**
 * Yuklenen dosyayi MP4'e cevirir ve ortak girdi dizinine kopyalar.
 *
 * Inference'i KENDILIGINDEN BASLATMAZ. Sebebi sartnamedeki iki ayri saat:
 *   - madde 1.4  : kayit + "MP4 olarak disa aktarma" -> 5 dakika
 *   - madde 1.5  : her inference -> 10 dakika (ayri butce)
 *
 * 5 dakikalik pencerede yapilmasi gereken is MP4'u hazir etmek ve hakemlere
 * verilecek kopyayi (telefon galerisi / Lifebox) cikarmak. Inference'i o
 * pencerenin icine sikistirmak gereksiz; mobil uygulama galeriye kaydetme
 * bittikten sonra POST /api/video/infer/:id ile acikca tetikliyor.
 *
 * Remux bitince status "READY" olur — "MP4 hazir, inference bekleniyor".
 */
function processUpload(executionId) {
  executions.set(executionId, {
    status: "PROCESSING",
    stage: "REMUX",
    startedAt: new Date().toISOString(),
    finishedAt: null,
    error: null,
    logs: [],
  });

  remuxToMp4(executionId)
    .then(() => {
      publishToCommonInputs(executionId);
      const record = executions.get(executionId);
      record.status = "READY";
      record.stage = "AWAITING_INFERENCE";
    })
    .catch((err) => {
      const record = executions.get(executionId);
      record.status = "FAILED";
      record.error = err.message;
      record.finishedAt = new Date().toISOString();
    });

  return executionId;
}

/**
 * Remux edilen MP4'u platformun ortak girdi dizinine kopyalar.
 *
 * Hakemler final gunu ayni videoyu Web UI'dan calistiracak (sartname 1.5).
 * Dosya orada hazir olursa "Select a file..." listesinden secilir, yukleme
 * beklemek gerekmez. Kopyalama basarisiz olursa akis durmaz — sadece uyari.
 */
function publishToCommonInputs(executionId) {
  if (!config.commonInputsDir) return;

  const { videoPath } = paths(executionId);
  const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
  const target = path.join(config.commonInputsDir, `stream-kaydi_${stamp}_${executionId.slice(0, 8)}.mp4`);

  try {
    fs.copyFileSync(videoPath, target);
    const record = executions.get(executionId);
    if (record) record.commonInputPath = target;
    console.log(`[common-inputs] kopyalandi: ${target}`);
  } catch (err) {
    console.warn(`[common-inputs] kopyalanamadi: ${err.message}`);
  }
}

function runInference(executionId) {
  const { videoPath, outputDir, resultsPath } = paths(executionId);
  fs.mkdirSync(outputDir, { recursive: true });

  const args = ["run", "--rm"];
  if (config.ai.useGpu) args.push("--gpus", "all");
  args.push(
    "-v",
    `${videoPath}:/app/data/input/video.mp4:ro`,
    "-v",
    `${outputDir}:/app/data/output`,
    config.ai.image
  );

  // processUpload zaten kaydi acmis olabilir; yoksa (dogrudan cagri) burada acilir.
  if (!executions.has(executionId)) {
    executions.set(executionId, {
      status: "PROCESSING",
      stage: "INFERENCE",
      startedAt: new Date().toISOString(),
      finishedAt: null,
      error: null,
      logs: [],
    });
  }

  const proc = spawn("docker", args);
  const record = executions.get(executionId);

  const appendLog = (chunk) => {
    record.logs.push(chunk.toString());
    if (record.logs.length > 200) record.logs.shift();
  };
  proc.stdout.on("data", appendLog);
  proc.stderr.on("data", appendLog);

  proc.on("close", (exitCode) => {
    record.finishedAt = new Date().toISOString();
    record.exitCode = exitCode;
    if (exitCode === 0 && fs.existsSync(resultsPath)) {
      record.status = "DONE";
    } else {
      record.status = "FAILED";
      record.error = `docker run exited with code ${exitCode}`;
    }
  });

  proc.on("error", (err) => {
    record.status = "FAILED";
    record.error = err.message;
    record.finishedAt = new Date().toISOString();
  });

  return executionId;
}

/**
 * results.json'in MD5 imzasi.
 *
 * Hakem bu degeri bizim gosterdigimizle karsilastiriyor, dolayisiyla HANGI
 * BAYTLARIN hash'lendigi kritik: girintili dosya ile kompakt hali farkli MD5
 * uretiyor. Bize verilen bicim kurallari (tek satir, bosluk yok, girintisiz)
 * kompakt seriliestirmeyi tarif ettigi icin ekranda gosterilen deger
 * `md5` alanidir — JSON ayristirilip `separators=(",",":")` esdegeriyle
 * yeniden yazildiktan sonra alinan hash.
 *
 * `fileMd5` ise imajin diske yazdigi ham baytlarin hash'i; ikisi tutmuyorsa
 * fark boslukdan gelir. Teshis icin ikisini birlikte donduruyoruz.
 */
function fingerprintResults(rawBuffer, parsed) {
  // JSON.stringify varsayilan olarak boslukssuz ve tek satir uretir —
  // Python'daki separators=(",",":") ile ayni sonuc.
  const compact = Buffer.from(JSON.stringify(parsed), "utf-8");

  return {
    md5: crypto.createHash("md5").update(compact).digest("hex"),
    fileMd5: crypto.createHash("md5").update(rawBuffer).digest("hex"),
    compactBytes: compact.length,
    fileBytes: rawBuffer.length,
    /** Dosya zaten kompakt mi — degilse iki hash farkli olur. */
    fileIsCompact: compact.length === rawBuffer.length,
  };
}

/**
 * AI imajinin SHA256 parmak izi.
 *
 * Sartname 1.1: "Yarismacilar, urettikleri imajin SHA256 parmak izini almalidir."
 * Sartname 1.5: "Inference baslatilmadan once teslim alinan yapay zeka imajinin
 * SHA256 parmak izinin yarismacinin ibraz ettigiyle eslesip eslesmedigi kontrol
 * edilecek."
 *
 * `docker inspect --format={{.Id}}` yerel imajin icerik adresli kimligini verir;
 * hakemin karsilastirdigi deger bu. Imaj backend calisirken degismedigi icin
 * ilk okumadan sonra onbellege alinir — /health gibi sik cagrilan yerlerde her
 * seferinde surec baslatmayalim. Imaj degisirse backend'i yeniden baslatmak
 * yeterli.
 */
let imageInfoCache = null;

function getImageInfo() {
  if (imageInfoCache) return Promise.resolve(imageInfoCache);

  return new Promise((resolve) => {
    const proc = spawn("docker", ["inspect", "--format", "{{.Id}}|{{.Created}}|{{.Size}}", config.ai.image]);
    let out = "";
    let err = "";
    proc.stdout.on("data", (c) => (out += c.toString()));
    proc.stderr.on("data", (c) => (err += c.toString()));

    proc.on("error", (e) =>
      resolve({ image: config.ai.image, sha256: null, error: `docker calistirilamadi: ${e.message}` })
    );

    proc.on("close", (code) => {
      if (code !== 0) {
        return resolve({ image: config.ai.image, sha256: null, error: err.trim() || `docker inspect (${code})` });
      }
      const [id, created, size] = out.trim().split("|");
      imageInfoCache = {
        image: config.ai.image,
        sha256: id,
        created: created || null,
        sizeBytes: Number(size) || null,
        error: null,
      };
      resolve(imageInfoCache);
    });
  });
}

function getStatus(executionId) {
  const record = executions.get(executionId);
  if (!record) return null;
  const { resultsPath } = paths(executionId);

  const result = {
    executionId,
    status: record.status,
    stage: record.stage,
    startedAt: record.startedAt,
    finishedAt: record.finishedAt,
  };
  if (record.status === "FAILED") result.error = record.error;
  // READY = remux bitti, MP4 hazir, inference bekleniyor.
  result.mp4Ready = fs.existsSync(paths(executionId).videoPath);
  if (record.status === "DONE" && fs.existsSync(resultsPath)) {
    const raw = fs.readFileSync(resultsPath);
    result.results = JSON.parse(raw.toString("utf-8"));
    Object.assign(result, fingerprintResults(raw, result.results));
  }
  return result;
}

/**
 * Konteynerin gercek stdout/stderr'i.
 *
 * `runInference` cikti akislarini zaten `record.logs` icinde topluyordu ama
 * disa acilmamisti; uygulama uydurma log satirlari gosteriyordu. Teknik juri
 * icin en degerli bilgi cikis kodu ve son satirlar oldugu icin burada
 * kirpilmadan veriliyor.
 */
function getLogs(executionId) {
  const record = executions.get(executionId);
  if (!record) return null;

  return {
    executionId,
    status: record.status,
    stage: record.stage,
    image: config.ai.image,
    startedAt: record.startedAt,
    finishedAt: record.finishedAt,
    exitCode: record.exitCode ?? null,
    // Akislar parca parca geliyor; satirlara bolup bos satirlari atiyoruz.
    lines: (record.logs || []).join("").split(/\r?\n/).filter((line) => line.length > 0),
  };
}

module.exports = { paths, processUpload, runInference, getStatus, getLogs, getImageInfo };
