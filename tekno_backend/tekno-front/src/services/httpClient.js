import Constants from "expo-constants";

/**
 * Backend adresi.
 *
 * Oncelik sirasi:
 *  1. EXPO_PUBLIC_BACKEND_URL ortam degiskeni
 *  2. app.json -> expo.extra.backendUrl (VM dagitimi icin buraya sabit adres yazin)
 *  3. Metro dev sunucusunun host'u + :8080
 *
 * (3) sayesinde fiziksel cihazda test ederken LAN IP'sini elle yazmak gerekmez;
 * ag degisip IP kaysa bile uygulama gelistirme makinesini bulur.
 */
const explicit = process.env.EXPO_PUBLIC_BACKEND_URL || Constants.expoConfig?.extra?.backendUrl;
const devHost = Constants.expoConfig?.hostUri?.split(":")[0];

export const BASE_URL = explicit?.trim()
  ? explicit.trim()
  : devHost
    ? `http://${devHost}:8080`
    : "http://localhost:8080";

export class ApiError extends Error {
  constructor(message, { status, code, details } = {}) {
    super(message);
    this.name = "ApiError";
    this.status = status ?? 0;
    this.code = code ?? "NETWORK";
    this.details = details;
  }
}

/** Tek fetch sarmalayici: JSON gonderir, hata govdesini ApiError'a cevirir. */
export async function request(path, { method = "GET", body, headers, timeoutMs = 15000, signal } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  signal?.addEventListener?.("abort", () => controller.abort());

  try {
    const response = await fetch(`${BASE_URL}${path}`, {
      method,
      headers: { Accept: "application/json", ...(body ? { "Content-Type": "application/json" } : {}), ...headers },
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });

    const payload = await safeJson(response);

    if (!response.ok) {
      throw new ApiError(payload?.message || `İstek başarısız (${response.status})`, {
        status: response.status,
        code: payload?.error || `HTTP_${response.status}`,
        details: payload,
      });
    }

    return payload;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (error.name === "AbortError") {
      throw new ApiError("Backend zaman aşımına uğradı.", { code: "TIMEOUT", status: 408 });
    }
    throw new ApiError("Backend'e ulaşılamıyor.", { code: "UNREACHABLE" });
  } finally {
    clearTimeout(timer);
  }
}

/** multipart/form-data gonderimi; ilerleme icin XHR kullanilir. */
/**
 * Yukleme zaman asimi 15 dakika.
 *
 * 1080p kaydi ~119 MB. Eski 2 dakikalik sinir, kesintisiz 8 Mbps'ten yavas her
 * baglantida yuklemeyi yarida kesiyordu. Sartname yukleme icin ayri bir sure
 * tanimlamiyor (5 dk kayit, 10 dk inference); bu yuzden sinir genis tutuldu.
 */
export function uploadFile(path, { formData, onProgress, timeoutMs = 900000 }) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `${BASE_URL}${path}`);
    xhr.timeout = timeoutMs;

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress?.(event.loaded / event.total, event.loaded, event.total);
    };

    xhr.onload = () => {
      const payload = parse(xhr.responseText);
      if (xhr.status >= 200 && xhr.status < 300) return resolve(payload);
      reject(
        new ApiError(payload?.message || `Yükleme başarısız (${xhr.status})`, {
          status: xhr.status,
          code: payload?.error || "UPLOAD_FAILED",
          details: payload,
        })
      );
    };
    xhr.ontimeout = () => reject(new ApiError("Yükleme zaman aşımına uğradı.", { code: "TIMEOUT", status: 408 }));
    xhr.onerror = () => reject(new ApiError("Bağlantı koptu.", { code: "UNREACHABLE" }));

    xhr.send(formData);
  });
}

async function safeJson(response) {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

function parse(text) {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}
