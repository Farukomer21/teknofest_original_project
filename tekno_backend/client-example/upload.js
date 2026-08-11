// React Native tarafi icin referans istemci.
// Backend sozlesmesi:
//   POST /api/video/upload   (multipart, alan adi "video")  -> 202 { executionId }
//   GET  /api/video/results/:executionId                    -> { status, results? , error? }
//
// fetch yerine XMLHttpRequest kullaniliyor: RN'de yukleme ilerlemesi ve
// timeout kontrolu yalnizca XHR ile saglikli calisiyor.

/**
 * Kaydedilen MP4'u backend'e yukler.
 * @param {string} backendUrl   orn. "http://34.21.119.130:8080"
 * @param {string} fileUri      orn. "file:///.../kayit.mp4"
 * @param {{onProgress?: (ratio:number)=>void, timeoutMs?: number}} opts
 * @returns {Promise<{executionId: string, status: string}>}
 */
export function uploadVideo(backendUrl, fileUri, opts = {}) {
  const { onProgress, timeoutMs = 10 * 60 * 1000 } = opts;

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `${backendUrl}/api/video/upload`);
    xhr.timeout = timeoutMs;

    // Content-Type ELLE set edilmiyor: RN multipart boundary'yi kendi ekler.
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && onProgress) onProgress(e.loaded / e.total);
    };

    xhr.onload = () => {
      if (xhr.status === 202) {
        try {
          resolve(JSON.parse(xhr.responseText));
        } catch {
          reject(new Error(`Yanit ayristirilamadi: ${xhr.responseText}`));
        }
      } else {
        reject(new Error(`Yukleme basarisiz (${xhr.status}): ${xhr.responseText}`));
      }
    };
    xhr.onerror = () => reject(new Error("Ag hatasi: backend'e ulasilamadi"));
    xhr.ontimeout = () => reject(new Error("Yukleme zaman asimina ugradi"));
    xhr.onabort = () => reject(new Error("Yukleme iptal edildi"));

    const form = new FormData();
    form.append("video", { uri: fileUri, type: "video/mp4", name: "video.mp4" });
    xhr.send(form);

    // Cagiran taraf iptal edebilsin diye
    if (opts.signal) opts.signal.addEventListener("abort", () => xhr.abort());
  });
}

/**
 * results.json hazir olana kadar yoklar.
 * @param {string} backendUrl
 * @param {string} executionId
 * @param {{intervalMs?: number, timeoutMs?: number, onStatus?: (s:string)=>void}} opts
 * @returns {Promise<object>} results.json icerigi
 */
export async function pollResults(backendUrl, executionId, opts = {}) {
  const { intervalMs = 2000, timeoutMs = 15 * 60 * 1000, onStatus } = opts;
  const deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    let data;
    try {
      const res = await fetch(`${backendUrl}/api/video/results/${executionId}`);
      data = await res.json();
    } catch {
      // Gecici ag hatasi: yoklamaya devam et, tek bir kopma demoyu bozmasin.
      await sleep(intervalMs);
      continue;
    }

    onStatus?.(data.status);
    if (data.status === "DONE") return data.results;
    if (data.status === "FAILED") throw new Error(data.error || "AI cikarimi basarisiz");
    await sleep(intervalMs);
  }
  throw new Error("Sonuc bekleme suresi doldu");
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// --- Kullanim ------------------------------------------------------------
//
// const { executionId } = await uploadVideo(BACKEND, uri, {
//   onProgress: (r) => setPercent(Math.round(r * 100)),
// });
// setStage("AI videoyu isliyor...");
// const results = await pollResults(BACKEND, executionId, {
//   onStatus: (s) => setStage(s),
// });
// setVehicle(results.arac_bilgisi);
// setDetections(results.tespitler);
