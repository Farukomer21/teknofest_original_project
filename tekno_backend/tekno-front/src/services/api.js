import { createDemoApi } from "./demoApi";
import { liveApi } from "./liveApi";

/**
 * Tek giris noktasi: ekranlar hangi modda oldugunu bilmez.
 * `mode` = "live" (gercek backend) | "demo" (taklit).
 *
 * Metotlar `liveApi`'nin anahtarlarindan TURETILIYOR, elle listelenmiyor.
 * Onceden burada sabit bir liste vardi; liveApi'ye yeni bir metot eklenince
 * (startInference, getLogs) cepheye eklenmesi unutuldu ve cagri calisma
 * aninda "undefined is not a function" ile dustu. Turetme bu sinifi ortadan
 * kaldiriyor: liveApi'de tanimli olan her sey otomatik gecer.
 */
export function createApi({ getMode, getScenario }) {
  const demoApi = createDemoApi(getScenario);
  const pick = () => (getMode() === "live" ? liveApi : demoApi);

  const forwarded = Object.fromEntries(
    Object.keys(liveApi).map((name) => [
      name,
      (...args) => {
        const impl = pick()[name];
        if (typeof impl !== "function") {
          // Demo katmani bir metodu karsilamiyorsa sessizce undefined donmek
          // yerine nerede eksik oldugunu soyleyen bir hata verelim.
          throw new Error(`api.${name} "${getMode()}" modunda tanimli degil`);
        }
        return impl(...args);
      },
    ])
  );

  return {
    ...forwarded,
    /** Sahne kontrolunde senaryo degistiginde taklit hatalari yeniden kurar. */
    resetDemoFailures: () => demoApi.resetFailures(),
  };
}

export { DEMO_RESULT } from "./demoApi";
export { ApiError, BASE_URL } from "./httpClient";
