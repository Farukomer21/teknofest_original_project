import { File } from "expo-file-system";

import { ApiError, BASE_URL } from "./httpClient";

/**
 * Parcali (resumable) yukleme.
 *
 * 1080p kaydi ~119 MB. Tek parca gonderimde baglanti koparsa bastan basliyordu;
 * burada dosya dilimler halinde gonderilir ve kopma halinde backend'e "kac bayt
 * aldin" diye sorulup oradan devam edilir.
 *
 * Dosya bir kerede bellege alinmaz: `FileHandle.readBytes` ile yalnizca o anki
 * dilim okunur (varsayilan 4 MB).
 */

export const CHUNK_SIZE = 4 * 1024 * 1024;
const MAX_RETRIES = 6;
const CHUNK_TIMEOUT_MS = 120000;

/**
 * @param {string}   fileUri   cihazdaki kayit (file://...)
 * @param {object}   opts
 * @param {(r:number)=>void} opts.onProgress  0..1
 * @param {{cancelled:boolean}} opts.cancelToken
 * @returns {Promise<{executionId:string, bytes:number}>}
 */
export async function uploadInChunks(fileUri, { onProgress, cancelToken = { cancelled: false } } = {}) {
  const file = new File(fileUri);
  if (!file.exists) {
    throw new ApiError("Yüklenecek kayıt bulunamadı.", { code: "NO_CAPTURE", status: 400 });
  }
  const total = file.size;

  const { uploadId } = await postJson("/api/video/upload/start", {});

  const handle = file.open();
  let offset = 0;
  let attempt = 0;

  try {
    while (offset < total) {
      if (cancelToken.cancelled) throw new ApiError("Yükleme iptal edildi.", { code: "CANCELLED", status: 499 });

      handle.offset = offset;
      const bytes = handle.readBytes(Math.min(CHUNK_SIZE, total - offset));

      try {
        const res = await postBytes(`/api/video/upload/${uploadId}/append?offset=${offset}`, bytes);
        offset = res.offset;
        attempt = 0;
        onProgress?.(offset / total);
      } catch (error) {
        // Cakisma: backend bizden farkli bir noktada. Senkronlanip devam et.
        if (error.status === 409) {
          const synced = await getJson(`/api/video/upload/${uploadId}/offset`);
          offset = synced.offset;
          continue;
        }
        if (++attempt > MAX_RETRIES) throw error;

        // Ag hatasi: kisa bir bekleyisin ardindan gercek offset'i sorup devam et.
        await sleep(Math.min(1000 * 2 ** (attempt - 1), 8000));
        const synced = await getJson(`/api/video/upload/${uploadId}/offset`).catch(() => null);
        if (synced) offset = synced.offset;
      }
    }
  } finally {
    handle.close();
  }

  const done = await postJson(`/api/video/upload/${uploadId}/finish`, { totalBytes: total });
  onProgress?.(1);
  return { executionId: done.executionId, bytes: done.bytes };
}

// --- HTTP yardimcilari ---------------------------------------------------
// fetch yerine XHR: RN'de ikili govde gonderimi ve timeout kontrolu burada saglikli.

function postBytes(path, bytes) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `${BASE_URL}${path}`);
    xhr.timeout = CHUNK_TIMEOUT_MS;
    xhr.setRequestHeader("Content-Type", "application/octet-stream");

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) return resolve(safeParse(xhr.responseText));
      reject(new ApiError(`Dilim reddedildi (${xhr.status})`, { status: xhr.status, details: safeParse(xhr.responseText) }));
    };
    xhr.onerror = () => reject(new ApiError("Ağ hatası", { code: "UNREACHABLE" }));
    xhr.ontimeout = () => reject(new ApiError("Dilim zaman aşımı", { code: "TIMEOUT", status: 408 }));

    // Uint8Array'in altindaki tamponu gonder.
    xhr.send(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
  });
}

async function postJson(path, body) {
  const res = await fetch(`${BASE_URL}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const payload = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(payload?.message || `İstek başarısız (${res.status})`, { status: res.status, details: payload });
  return payload;
}

async function getJson(path) {
  const res = await fetch(`${BASE_URL}${path}`);
  const payload = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(payload?.message || `İstek başarısız (${res.status})`, { status: res.status, details: payload });
  return payload;
}

const safeParse = (text) => {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
