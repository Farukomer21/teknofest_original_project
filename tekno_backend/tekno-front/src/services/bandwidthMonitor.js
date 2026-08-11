import { SAMPLE_PROBE, fetchProbeTargets, measureThroughput } from "./hlsRecorder";

import { BANDWIDTH } from "../utils/constants";

/**
 * Ana ekrandaki surekli bant genisligi olcumu.
 *
 * Amaci QoD'nin etkisini gostermek: oturum acilmadan onceki ve sonraki gercek
 * hiz ayni yontemle olculur, aradaki fark ekranda gorunur. Turkcell'in QoD
 * API'sinde `GET /sessions/{id}` bulunmadigi icin (yalnizca `createSession`
 * tanimli) sebekeye "oturum aktif mi" diye soramiyoruz — olcum, etkiyi gormenin
 * tek yolu.
 *
 * Her ornek FARKLI bir segmentten alinir. Ayni segmenti tekrar cekmek yerel ya
 * da CDN onbellegine dusup gercek disi yuksek deger uretirdi.
 */
export function createBandwidthMonitor({ masterUrl, intervalMs = BANDWIDTH.sampleIntervalMs, onSample }) {
  let targets = [];
  let index = 0;
  let timer = null;
  let running = false;

  async function tick() {
    if (!running) return;

    try {
      if (!targets.length) targets = await fetchProbeTargets(masterUrl);
      const url = targets[index % targets.length];
      index += 1;

      const result = await measureThroughput(url, SAMPLE_PROBE);
      if (running && result.ok) onSample({ mbps: result.bps / 1e6, at: Date.now() });
    } catch {
      // Olcum alinamadi (playlist/segment erisilemedi): ornek uretme, sessizce
      // bir sonraki tura birak. Grafikte bosluk olmasi, uydurma deger koymaktan iyi.
    }

    if (running) timer = setTimeout(tick, intervalMs);
  }

  return {
    start() {
      if (running) return;
      running = true;
      tick();
    },
    stop() {
      running = false;
      clearTimeout(timer);
      timer = null;
    },
  };
}
