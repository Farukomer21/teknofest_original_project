"""
Slalom Tespiti (Kural Tabanli - Model YOK)
===========================================
FTR Tablo 2'deki "slalom" etiketi diger sofor_eylemi etiketlerinden
(esneme, telefonla_konusma vb.) farklidir: kabin-ici goruntuden degil,
aracin govde trajektorisinden cikarilir. Ayri bir egitilmis model
gerektirmez; src/pipeline.py'de zaten var olan BoT-SORT takip merkez
noktalarindan (cx, cy) geometrik olarak hesaplanir.

Yontem (bant-gecirgen / band-pass detrend - bir onceki TEK GLOBAL DOGRU
denemesi terk edildi, bkz asagida):
  1. Merkez nokta serisini (cx, cy) kisa pencere ile yumusat (gurultu payi).
  2. AYNI seriyi cok daha UZUN bir pencereyle tekrar yumusat -> bu "baseline"
     aracin YAVAS gidis rotasini (duz yol, tek seferlik serit degisimi,
     kavsak donusu...) temsil eder; slalom gibi HIZLI salinimlar bu uzun
     pencerede kaybolur (low-pass filtre).
  3. Fark = (kisa-pencere nokta) - (uzun-pencere/baseline nokta). Bu fark
     SADECE baseline'dan daha HIZLI degisen hareketi (salinim) icerir;
     yavas rota degisiklikleri (tek seferlik serit degisimi/viraj) baseline
     tarafindan zaten takip edildigi icin farka yansimaz.
  4. Farki, baseline'in YEREL (o andaki) hareket dogrultusuna DIK
     eksene izdusurup arac genisligine gore normalize et.
  5. Normalize sinyalde genlik esigini asan ardisik yon degisimlerini
     (local extremum -> reversal) bul; kayan zaman penceresinde yeterli
     sayida varsa "slalom" tetiklenir.

Onceki tasarim TEK GLOBAL dogru (PCA) uzerinden sapma olcuyordu; bu, gercek
rotanin (ornegin tek seferlik bir serit degisimi) global dogruya tam
oturmadigi durumlarda kalici bir DRIFT yaratip yanlislikla "reversal"
uretiyordu (sahte pozitif). Yerel baseline farki bu sorunu ortadan kaldirir
cunku baseline her an gercek yavas rotayi takip eder.

Not: confidence_score bir ML olasiligi DEGIL, reversal sayisi ve
genligin esiklere gore ne kadar asildigina dayali formulsel bir skordur
(FTR madde 3'te istenen 0.0-1.0 araligina uyar).
"""
import numpy as np
from src.config import (
    SLALOM_SMOOTHING_WINDOW,
    SLALOM_MIN_REVERSALS,
    SLALOM_WINDOW_SECONDS,
    SLALOM_MIN_AMPLITUDE_RATIO,
    SLALOM_MIN_TRACK_SECONDS,
    SLALOM_COOLDOWN_SECONDS,
    SLALOM_BASELINE_SECONDS,
    CONF_SLALOM_MIN
)


def _smooth(values, window):
    """Hareketli ortalama — NumPy np.convolve ile vektorize edilmis versiyon.
    Kenar davranisi: 'edge' padding ile sinir noktalar tekrarlanir (Python
    versiyonundaki kuculen pencere davranisiyla esdeger, ayirt edici degil)."""
    n = len(values)
    if window <= 1 or n == 0:
        return list(values)
    arr    = np.array(values, dtype=np.float64)
    kernel = np.ones(window) / window
    padded = np.pad(arr, window // 2, mode="edge")
    result = np.convolve(padded, kernel, mode="valid")
    return result[:n].tolist()


def _local_lateral_deviation(cxs, cys, baseline_cxs, baseline_cys):
    """
    Her karede, kisa-pencere noktasinin baseline (uzun-pencere/yavas rota)
    noktasina gore YEREL dik eksendeki sapmasini hesaplar.

    Baseline'in yerel hareket dogrultusu, komsu baseline noktalari
    arasindaki fark vektorunden (merkezi turev) elde edilir; bu sayede
    slalom sirasinda bile "dik eksen" o anki gercek rotaya gore tanimlanir,
    tek bir sabit global dogruya degil.

    NumPy vectorize: Python for dongusu tamamen kaldirildi.
    """
    step = 5
    bcx  = np.asarray(baseline_cxs, dtype=np.float64)
    bcy  = np.asarray(baseline_cys, dtype=np.float64)
    cx   = np.asarray(cxs,          dtype=np.float64)
    cy   = np.asarray(cys,          dtype=np.float64)
    n    = len(cx)

    # lo/hi indeksleri: clip ile sinir asimi engellenir
    idx  = np.arange(n)
    lo   = np.clip(idx - step, 0, n - 1)
    hi   = np.clip(idx + step, 0, n - 1)

    # Baseline hareket vektoru (merkezi turev yaklasimi)
    hx = bcx[hi] - bcx[lo]
    hy = bcy[hi] - bcy[lo]

    # Vektoru normalize et; degerler cok kucukse (duran arac) lateral = 0
    hnorm = np.sqrt(hx * hx + hy * hy)
    valid = hnorm >= 1e-6
    hx    = np.where(valid, hx / np.where(valid, hnorm, 1.0), 0.0)
    hy    = np.where(valid, hy / np.where(valid, hnorm, 1.0), 0.0)

    # Dik eksen: perp = (-hy, hx)  →  lateral = dx*(-hy) + dy*(hx)
    dx = cx - bcx
    dy = cy - bcy
    lateral = np.where(valid, dx * (-hy) + dy * hx, 0.0)

    return lateral.tolist()


def _find_reversals(signal, times, min_amplitude):
    """
    Normalize sapma sinyalinde, en az `min_amplitude` genlikli ardisik
    yon degisimlerini (local extremum) bulur.
    Dondurur: [(index, zaman, deger), ...] - her biri bir "donus noktasi".
    """
    if len(signal) < 3:
        return []

    extrema = []
    curr_min_val = signal[0]
    curr_min_idx = 0
    curr_max_val = signal[0]
    curr_max_idx = 0
    last_extreme_val = signal[0]
    last_extreme_idx = 0
    direction = None  # "up" | "down"

    for i in range(1, len(signal)):
        val = signal[i]
        if direction is None:
            if val > curr_max_val:
                curr_max_val = val
                curr_max_idx = i
            if val < curr_min_val:
                curr_min_val = val
                curr_min_idx = i

            if curr_max_val - curr_min_val >= min_amplitude:
                if curr_max_idx > curr_min_idx:
                    extrema.append((curr_min_idx, times[curr_min_idx], curr_min_val))
                    direction = "up"
                    last_extreme_val = curr_max_val
                    last_extreme_idx = curr_max_idx
                else:
                    extrema.append((curr_max_idx, times[curr_max_idx], curr_max_val))
                    direction = "down"
                    last_extreme_val = curr_min_val
                    last_extreme_idx = curr_min_idx
            continue

        if direction == "up":
            if val >= last_extreme_val:
                last_extreme_val = val
                last_extreme_idx = i
            elif last_extreme_val - val >= min_amplitude:
                extrema.append((last_extreme_idx, times[last_extreme_idx], last_extreme_val))
                direction = "down"
                last_extreme_val = val
                last_extreme_idx = i
        else:  # direction == "down"
            if val <= last_extreme_val:
                last_extreme_val = val
                last_extreme_idx = i
            elif val - last_extreme_val >= min_amplitude:
                extrema.append((last_extreme_idx, times[last_extreme_idx], last_extreme_val))
                direction = "up"
                last_extreme_val = val
                last_extreme_idx = i

    if direction is not None:
        extrema.append((last_extreme_idx, times[last_extreme_idx], last_extreme_val))

    return extrema


def _confidence_from_evidence(reversal_count, avg_amplitude_ratio):
    """
    Formulsel guven skoru (0-1). ML olasiligi degildir; reversal sayisi
    esigi ne kadar astigina ve ortalama genligin esige oranina dayanir.
    """
    reversal_bonus  = min(0.30, 0.10 * max(0, reversal_count - SLALOM_MIN_REVERSALS))
    amplitude_bonus = min(0.30, 0.30 * max(0.0, (avg_amplitude_ratio / SLALOM_MIN_AMPLITUDE_RATIO) - 1.0))
    score = 0.35 + reversal_bonus + amplitude_bonus
    return round(min(0.97, max(0.35, score)), 2)


def detect_slalom(trajectory, fps):
    """
    trajectory: [(frame_idx, zaman_saniye, cx, cy, bbox_w), ...] - zaman
                artan sirada, TEK bir arac takibine ait.
    fps       : videonun kare hizi (esik donusumleri icin).

    Dondurur: FTR semasina uygun tespit sozlukleri listesi:
        {"zaman_saniye", "kategori": "sofor_eylemi", "etiket": "slalom",
         "confidence_score"}
    """
    if fps <= 0 or len(trajectory) < 3:
        return []

    duration = trajectory[-1][1] - trajectory[0][1]
    if duration < SLALOM_MIN_TRACK_SECONDS:
        return []

    times   = [p[1] for p in trajectory]
    cxs     = [p[2] for p in trajectory]
    cys     = [p[3] for p in trajectory]
    widths  = [p[4] if p[4] > 0 else 1.0 for p in trajectory]
    avg_w   = (sum(widths) / len(widths)) if widths else 1.0
    if avg_w <= 0:
        avg_w = 1.0

    cxs_s = _smooth(cxs, SLALOM_SMOOTHING_WINDOW)
    cys_s = _smooth(cys, SLALOM_SMOOTHING_WINDOW)
    widths_s = _smooth(widths, SLALOM_SMOOTHING_WINDOW) if widths else [1.0] * len(cxs)

    # Baseline: yavas rota (duz gidis / tek seferlik serit degisimi / viraj).
    # Tek gecis boxcar (hareketli ortalama) frekans tepkisinde negatif yan
    # loblar barindirir; bu da bazi salinim frekanslarini SONDURMEK yerine
    # tam tersi guclendirebilir ve tek seferlik gecislerde "cinlama" (ripple)
    # yaratir. Ayni pencereyi 3 kez ust uste uygulamak (kabaca Gauss'a
    # yakinsayan bir cekirdek) bu yan lob sorununu ortadan kaldirir.
    baseline_window = max(3, int(round(fps * SLALOM_BASELINE_SECONDS / 3)))
    baseline_cxs = _smooth(_smooth(_smooth(cxs_s, baseline_window), baseline_window), baseline_window)
    baseline_cys = _smooth(_smooth(_smooth(cys_s, baseline_window), baseline_window), baseline_window)

    lateral_raw = _local_lateral_deviation(cxs_s, cys_s, baseline_cxs, baseline_cys)
    
    lateral = []
    for raw, w in zip(lateral_raw, widths_s):
        w_val = w if w > 0 else 1.0
        lateral.append(raw / w_val)

    extrema = _find_reversals(lateral, times, SLALOM_MIN_AMPLITUDE_RATIO)
    if len(extrema) < SLALOM_MIN_REVERSALS + 1:
        return []

    detections = []
    last_emit_time = -1e9

    # Kayan pencere: ardisik extrema gruplarinda SLALOM_WINDOW_SECONDS
    # icinde TUM extrema'lari bul ve en yuksek skoru vereni sec
    for start_i in range(len(extrema) - SLALOM_MIN_REVERSALS):
        best_conf = 0.0
        best_end_i = -1
        
        for end_i in range(start_i + SLALOM_MIN_REVERSALS, len(extrema)):
            t_start = extrema[start_i][1]
            t_end   = extrema[end_i][1]
            
            if t_end - t_start > SLALOM_WINDOW_SECONDS:
                break
                
            if t_end - last_emit_time < SLALOM_COOLDOWN_SECONDS:
                continue
                
            window_extrema = extrema[start_i:end_i + 1]
            reversal_count = len(window_extrema) - 1
            amplitudes = [
                abs(window_extrema[i][2] - window_extrema[i - 1][2])
                for i in range(1, len(window_extrema))
            ]
            avg_amp = sum(amplitudes) / len(amplitudes) if amplitudes else 0.0
            conf = _confidence_from_evidence(reversal_count, avg_amp)
            if conf > best_conf:
                best_conf = conf
                best_end_i = end_i
                
        if best_end_i != -1 and best_conf >= CONF_SLALOM_MIN:
            t_start = extrema[start_i][1]
            t_end = extrema[best_end_i][1]
            zaman = round((t_start + t_end) / 2.0, 2)
            
            detections.append({
                "zaman_saniye":     zaman,
                "kategori":         "sofor_eylemi",
                "etiket":           "slalom",
                "confidence_score": best_conf,
            })
            last_emit_time = t_end

    return detections
