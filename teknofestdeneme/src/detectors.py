"""
Tum alt detector/classifier siniflarini barindiran modul.

  - WindshieldDetector  : Arac crop icinde on cam tespiti
  - ColorClassifier     : Arac renk siniflandirmasi
  - PlateReader         : Plaka tespiti + EasyOCR metin okuma
  - DriverAnalyzer      : Insan tespiti, surucu atamasi, kemer/eylem/nesne analizi
                          + Gorsel cikti: tespitler bounding box ile islenip kaydedilir
"""
import os
import re
import cv2
import numpy as np
from concurrent.futures import ThreadPoolExecutor
from ultralytics import YOLO

from src.config import (
    TYPE_MODEL, COLOR_MODEL, WINDSHIELD_MODEL, PLATE_MODEL,
    INSAN_MODEL, KEMER_MODEL, EYLEM_MODEL, NESNE_MODEL,
    TYPE_CLASSES, COLOR_CLASSES,
    TYPE_CONF_THRESHOLD, COLOR_CONF_THRESHOLD,
    WINDSHIELD_CONF_THRESHOLD, PLATE_DET_CONF,
    CONF_INSAN, CONF_KEMER_CLASSES, CONF_KEMER_DEFAULT,
    CONF_EYLEM_CLASSES, CONF_EYLEM_DEFAULT,
    CONF_NESNE_CLASSES, CONF_NESNE_DEFAULT,
    CROP_PADDING,
    SOFOR_TARAFI, YAN_GORUS_EN_BOY_ORANI, YAN_GORUS_MIN_KAYMA_PX,
    MIN_INSAN_ALAN_ORANI, SOFOR_ADAY_YUKSEKLIK_ORANI, ON_SIRA_YUKSEKLIK_ORANI,
    MAX_ARKA_KOLTUK,
    YOLCU_MIN_TEN_ORANI, YOLCU_MIN_DOKU_LAP, CONF_YOLCU_MIN,
    DUZ_YUZEY_TEN_ORANI, DUZ_YUZEY_MAX_LAP, DUZ_YUZEY_MAX_KENAR,
    YEDEK_CROP_KENAR_PAYI,
)

# ---------------------------------------------------------------------------
# Renk paleti (BGR)
# ---------------------------------------------------------------------------
CLR_PERSON  = (0, 255, 255)   # sari  — insan kutusu
CLR_SOFOR   = (0, 200, 255)   # turuncu — sofor kutusu
CLR_KEMER   = (0, 0, 255)     # kirmizi — kemer ihlali
CLR_EYLEM   = (255, 0, 255)   # mor     — surucu eylemi
CLR_NESNE   = (255, 255, 0)   # cyan    — nesne (teknocan/bilgisayar)
CLR_ELENEN  = (128, 128, 128) # gri     — gorunum dogrulamasini gecemeyen kutu

# GORUNUM_DEBUG=1 ile calistirildiginda her insan kutusunun gorunum olcumleri
# konsola yazilir; yolcu eleme esiklerini ayarlarken kullanilir.
GORUNUM_DEBUG = os.environ.get("GORUNUM_DEBUG") == "1"
GORUNUM_DOKUM_DIZINI = os.environ.get("GORUNUM_DOKUM_DIZINI", "")
FONT        = cv2.FONT_HERSHEY_SIMPLEX


def _draw_box(img, x1, y1, x2, y2, label, color, font_scale=0.65, thickness=2):
    """Goruntu uzerine dolgu + metin ile renkli kutu cizer."""
    img_h, img_w = img.shape[:2]
    cv2.rectangle(img, (x1, y1), (x2, y2), color, thickness)
    # Arka plan bandı
    (tw, th), _ = cv2.getTextSize(label, FONT, font_scale, thickness)
    bg_y1 = max(0, y1 - th - 8)
    bg_y2 = y1
    bg_x2 = min(img_w - 1, x1 + tw + 6)   # goruntu siniri asimini engelle
    cv2.rectangle(img, (x1, bg_y1), (bg_x2, bg_y2), color, -1)
    cv2.putText(img, label, (x1 + 3, max(th, y1 - 4)),
                FONT, font_scale, (255, 255, 255), thickness)


# ---------------------------------------------------------------------------
# Yardimci: isaretli gorsel kaydet
# ---------------------------------------------------------------------------
def _save_annotated(img, path, note=None):
    """Isaretlenmis goruntuyuu diske yazar ve konsola bilgi verir."""
    os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
    if note:
        cv2.putText(img, note, (10, 30), FONT, 0.8, (0, 0, 255), 2)
    cv2.imwrite(path, img)
    print(f"[Gorsel] On cam analiz ciktisi kaydedildi: {path}")


# ===========================================================================
# WINDSHIELD DETECTOR
# ===========================================================================
class WindshieldDetector:
    def __init__(self, weights_path=WINDSHIELD_MODEL):
        if not os.path.exists(weights_path):
            print(f"[Uyari] On cam modeli bulunamadi: {weights_path}, yolov8n.pt yedegi kullanilacak.")
            self.model = YOLO("yolov8n.pt")
        else:
            self.model = YOLO(weights_path)

    def detect(self, crop_image):
        """Arac crop'u icinde on cam kutusu tespit eder.
        Donus: [(xyxy_list, conf), ...] — guven skoruna gore azalan sirada."""
        if crop_image is None or crop_image.size == 0:
            return []
        results = self.model(crop_image, conf=WINDSHIELD_CONF_THRESHOLD, verbose=False)
        boxes = results[0].boxes
        detected = []
        if len(boxes) > 0:
            for box in boxes:
                xyxy = box.xyxy[0].cpu().numpy().tolist()
                conf = float(box.conf[0].cpu().item())
                detected.append((xyxy, conf))
            detected.sort(key=lambda x: x[1], reverse=True)
        return detected


# ===========================================================================
# COLOR CLASSIFIER
# ===========================================================================
class ColorClassifier:
    def __init__(self, weights_path=COLOR_MODEL):
        self.default_class = COLOR_CLASSES[0]
        if not os.path.exists(weights_path):
            print(f"[Uyari] Renk modeli bulunamadi: {weights_path}, yolov8n-cls.pt yedegi kullanilacak.")
            self.model = YOLO("yolov8n-cls.pt")
        else:
            self.model = YOLO(weights_path)

    @staticmethod
    def _extract_body_roi(crop_image):
        """Aracın kaporta/gövde bölgesini (ROI) keser (Arka plan ağaç, yol ve camları eler)."""
        h, w = crop_image.shape[:2]
        if h < 20 or w < 20:
            return crop_image
        y1, y2 = int(h * 0.30), int(h * 0.75)
        x1, x2 = int(w * 0.20), int(w * 0.80)
        body = crop_image[y1:y2, x1:x2]
        return body if body.size > 0 else crop_image

    @staticmethod
    def _auto_white_balance(bgr_img):
        """Gece sokak lambalarının sarı/yeşil ışık yansımasını (white balance) nötralize eder."""
        float_img = bgr_img.astype(np.float32)
        avg_b, avg_g, avg_r = np.mean(float_img[:, :, 0]), np.mean(float_img[:, :, 1]), np.mean(float_img[:, :, 2])
        avg_gray = (avg_b + avg_g + avg_r) / 3.0
        kb, kg, kr = avg_gray / max(avg_b, 1.0), avg_gray / max(avg_g, 1.0), avg_gray / max(avg_r, 1.0)

        # .copy() gereksizdi — astype(float32) zaten yeni bir array üretir
        float_img[:, :, 0] *= kb
        float_img[:, :, 1] *= kg
        float_img[:, :, 2] *= kr
        return np.clip(float_img, 0, 255).astype(np.uint8)

    def predict(self, crop_image):
        """Aracın kaporta bölgesini kesip gece ışık dengesini düzelterek rengini tahmin eder."""
        if crop_image is None or crop_image.size == 0:
            return self.default_class, 0.0

        # 1. Kaporta bölgesini izole et
        body_crop = self._extract_body_roi(crop_image)

        # 2. Gece ışık dengesini nötralize et (AWB)
        if np.mean(cv2.cvtColor(body_crop, cv2.COLOR_BGR2GRAY)) < 120:
            body_crop = self._auto_white_balance(body_crop)

        results = self.model(body_crop, verbose=False)
        probs = results[0].probs
        if probs is not None:
            class_id   = int(probs.top1)
            conf       = float(probs.top1conf.item())
            class_name = self.model.names.get(class_id, self.default_class).lower()
            if class_name not in COLOR_CLASSES:
                class_name = self.default_class
            
            # Gece lambası sarı/yeşil yansıması altında açık renkli araçlar (beyaz/gri):
            hsv = cv2.cvtColor(body_crop, cv2.COLOR_BGR2HSV)
            s_mean = np.mean(hsv[:, :, 1])
            v_mean = np.mean(hsv[:, :, 2])

            gray_val = np.mean(cv2.cvtColor(body_crop, cv2.COLOR_BGR2GRAY))
            if gray_val < 135 and class_name in ["sari", "turuncu", "yesil"] and v_mean > 105:
                return "beyaz", conf

            if s_mean < 85 or (gray_val < 135 and s_mean < 115):
                if v_mean < 45:
                    class_name = "siyah"
                elif v_mean > 140:
                    class_name = "beyaz"
                else:
                    class_name = "gri"

            return class_name, conf
        return self.default_class, 0.0


# ===========================================================================
# PLATE READER
# ===========================================================================
def _tr_plate_correct(raw_text):    
    """
    Esnek Okuma Algoritması (Şablon Kısıtlamaları Kaldırıldı).
    TEKNOFEST yazısı veya yabancı plakalar da dahil OCR ne okursa doğrudan geçirir.
    """
    if not raw_text:
        return None

    # Sadece harf ve rakamları al, büyük harfe çevir
    metin = re.sub(r"[^A-Z0-9]", "", raw_text.upper())
    
    # Başta TR simgesi (amblemi) okunursa onu kırp
    if metin.startswith("TR"):
        metin = metin[2:]

    # Çok kısa halüsinasyon okumaları at (En az 4 karakter)
    if len(metin) < 4:
        return None

    # Şablon zorlamasını, ceza (penalty) sistemini ve il kodu şartını sildik!
    # OCR'ın okuduğu metin doğrudan arayüze dönecek.
    return metin


class PlateReader:
    def __init__(self, weights_path=PLATE_MODEL):
        if not os.path.exists(weights_path):
            raise FileNotFoundError(f"Plaka modeli bulunamadi: {weights_path}")
        self.model = YOLO(weights_path)
        self._ocr  = None
        self._ocr_disabled = False

    def _ensure_ocr(self):
        if self._ocr_disabled:
            return False
        if self._ocr is None:
            print("[PlateReader] PaddleOCR Modeli Yukleniyor...")
            try:
                import logging
                from paddleocr import PaddleOCR
                # paddleocr 2.9.1 (paddle 2.x uyumlu) parametreleri
                self._ocr = PaddleOCR(use_angle_cls=False, lang='en', show_log=False)
                logging.getLogger("ppocr").setLevel(logging.ERROR)
            except TypeError:
                # show_log parametresi calismadiysa parametresiz dene
                try:
                    from paddleocr import PaddleOCR
                    self._ocr = PaddleOCR(lang='en')
                    logging.getLogger("ppocr").setLevel(logging.ERROR)
                except Exception as e:
                    print(f"[PlateReader] PaddleOCR yuklenemedi: {e}")
                    self._ocr_disabled = True
                    return False
            except Exception as e:
                print(f"[PlateReader] PaddleOCR yuklenemedi: {e}")
                self._ocr_disabled = True
                return False
        return True

    @staticmethod
    def _prepare_crop(crop):
        """Plaka gorselini optimum standart yukseklige (110px) getirir ve bilateral filtre uygular.
        Not: Gece CLAHE'si buradan kaldirildi — _get_pass_image('clahe') pass'i zaten bunu
        yapiyor. Cift CLAHE uygulamasi hem etkiyi fazla katliyor hem de gereksiz islem."""
        h, w = crop.shape[:2]
        target_h = 110
        scale = target_h / max(h, 1)
        target_w = max(int(w * scale), 120)
        big = cv2.resize(crop, (target_w, target_h), interpolation=cv2.INTER_CUBIC)
        gray = cv2.cvtColor(big, cv2.COLOR_BGR2GRAY)
        bilateral = cv2.bilateralFilter(gray, 5, 35, 35)
        return bilateral

    @staticmethod
    def _get_pass_image(bilateral, pass_type):
        """İhtiyaç anında ilgili pas filtresini çalıştırır (Lazy generation)."""
        if pass_type == "clahe":
            clahe_obj = cv2.createCLAHE(clipLimit=3.5, tileGridSize=(8, 8))
            img = clahe_obj.apply(bilateral)
        elif pass_type == "sharp":
            blurred = cv2.GaussianBlur(bilateral, (3, 3), 0.8)
            img = cv2.addWeighted(bilateral, 1.5, blurred, -0.5, 0)
            img = np.clip(img, 0, 255).astype(np.uint8)
        elif pass_type == "blackhat":
            kernel = cv2.getStructuringElement(cv2.MORPH_RECT, (11, 5))
            blackhat = cv2.morphologyEx(bilateral, cv2.MORPH_BLACKHAT, kernel)
            img = cv2.bitwise_not(blackhat)
        elif pass_type == "otsu":
            _, img = cv2.threshold(bilateral, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
        else:
            img = bilateral
        return cv2.copyMakeBorder(img, 15, 15, 15, 15, cv2.BORDER_CONSTANT, value=[255, 255, 255])

    def _ocr_text(self, img_pass):
        if not self._ensure_ocr():
            return "", 0.0
        try:
            if len(img_pass.shape) == 2:
                img_pass = cv2.cvtColor(img_pass, cv2.COLOR_GRAY2BGR)

            if hasattr(self._ocr, "ocr"):
                res = self._ocr.ocr(img_pass)
            elif hasattr(self._ocr, "predict"):
                res = self._ocr.predict(img_pass)
            else:
                return "", 0.0

            if not res:
                return "", 0.0

            texts = []
            confs = []

            def _extract_from_obj(obj):
                nonlocal texts, confs
                if obj is None:
                    return
                if isinstance(obj, str):
                    if obj.strip():
                        texts.append(obj.strip())
                elif isinstance(obj, dict):
                    if 'rec_texts' in obj:
                        for t in obj.get('rec_texts', []):
                            if t: texts.append(str(t))
                        if 'rec_scores' in obj:
                            confs.extend([float(s) for s in obj.get('rec_scores', [])])
                    elif 'rec_text' in obj:
                        texts.append(str(obj['rec_text']))
                        if 'rec_score' in obj:
                            confs.append(float(obj['rec_score']))
                    elif 'text' in obj:
                        texts.append(str(obj['text']))
                        if 'score' in obj:
                            confs.append(float(obj['score']))
                    else:
                        for v in obj.values():
                            _extract_from_obj(v)
                elif isinstance(obj, (list, tuple)):
                    if len(obj) == 2 and isinstance(obj[1], (tuple, list)) and len(obj[1]) == 2 and isinstance(obj[1][0], str):
                        texts.append(str(obj[1][0]))
                        try:
                            confs.append(float(obj[1][1]))
                        except (ValueError, TypeError):
                            confs.append(0.5)
                    else:
                        for item in obj:
                            _extract_from_obj(item)

            _extract_from_obj(res)

            if not texts:
                return "", 0.0

            raw_text = "".join(texts)
            avg_conf = float(np.mean(confs)) if confs else 0.5
            return raw_text, avg_conf

        except Exception as e:
            return "", 0.0

    def read_crop(self, crop):
        if crop is None or crop.size == 0:
            return "", 0.0

        bilateral = self._prepare_crop(crop)
        pass_types = ["clahe", "sharp", "blackhat", "otsu"]
        best_plaka = ""
        best_ocr_conf = 0.0

        for p_type in pass_types:
            img_pass = self._get_pass_image(bilateral, p_type)
            raw_text, ocr_conf = self._ocr_text(img_pass)
            plaka = _tr_plate_correct(raw_text)
            if plaka:
                if ocr_conf > best_ocr_conf:
                    best_plaka = plaka
                    best_ocr_conf = ocr_conf
                if ocr_conf >= 0.50:
                    break

        if best_plaka:
            return best_plaka, float(round(best_ocr_conf, 4))
        return "", 0.0

    def read(self, image):
        if image is None or image.size == 0:
            return "", 0.0
        r = self.model(image, conf=PLATE_DET_CONF, verbose=False)[0]
        if len(r.boxes) == 0:
            return "", 0.0
        boxes = sorted(r.boxes, key=lambda b: float(b.conf[0]), reverse=True)
        best = boxes[0]
        det_conf = float(best.conf[0])
        x1, y1, x2, y2 = map(int, best.xyxy[0])
        h, w = image.shape[:2]
        x1, y1 = max(0, x1), max(0, y1)
        x2, y2 = min(w, x2), min(h, y2)
        if x2 <= x1 or y2 <= y1:
            return "", det_conf
        crop = image[y1:y2, x1:x2]
        p_text, ocr_conf = self.read_crop(crop)
        if p_text:
            conf = (det_conf + ocr_conf) / 2.0 if ocr_conf > 0 else det_conf
            return p_text, float(round(conf, 4))
        return "", det_conf


# ===========================================================================
# WINDSHIELD ENHANCER (Adaptif Goruntu Iyilestirme Boru Hatti)
# ===========================================================================
class WindshieldEnhancer:
    """
    On cam goruntulerinin parlaklik, netlik ve gurultu durumunu analiz ederek
    adaptif olarak iyilestirme (CLAHE + Gamma + Adaptive Unsharp Masking + Bilateral Denoising) uygular.
    """
    def __init__(self, blur_threshold=100.0, dark_threshold=130.0):
        self.blur_threshold = blur_threshold
        self.dark_threshold = dark_threshold

    def enhance(self, img):
        if img is None or img.size == 0:
            return img

        enhanced = img.copy()
        gray = cv2.cvtColor(enhanced, cv2.COLOR_BGR2GRAY)

        # 1. ADAPTİF PARLAKLIK & KONTRAST İYİLEŞTİRME (Karanlık Ön Camlar)
        mean_brightness = float(np.mean(gray))
        if mean_brightness < self.dark_threshold:
            lab = cv2.cvtColor(enhanced, cv2.COLOR_BGR2LAB)
            l_chan, a_chan, b_chan = cv2.split(lab)

            clahe = cv2.createCLAHE(clipLimit=2.5, tileGridSize=(8, 8))
            l_clahe = clahe.apply(l_chan)

            # Gamma Düzeltmesi (Gamma Correction: 1.3)
            gamma = 1.3
            inv_gamma = 1.0 / gamma
            lut = np.array([((i / 255.0) ** inv_gamma) * 255 for i in range(256)]).astype("uint8")
            l_enhanced = cv2.LUT(l_clahe, lut)

            lab_enhanced = cv2.merge((l_enhanced, a_chan, b_chan))
            enhanced = cv2.cvtColor(lab_enhanced, cv2.COLOR_LAB2BGR)

            # Bug 4 duzeltmesi: CLAHE/Gamma sonrasi enhanced degisti, gray'i guncelle.
            # Aksi halde asagidaki bulaniklik tespiti ham gorsele gore yapiliyordu.
            gray = cv2.cvtColor(enhanced, cv2.COLOR_BGR2GRAY)

        # 2. ADAPTİF NETLEŞTİRME (Bulanık Görseller — artık iyileştirilmiş gray üzerinde)
        laplacian_var = float(cv2.Laplacian(gray, cv2.CV_64F).var())
        if laplacian_var < self.blur_threshold:
            gaussian = cv2.GaussianBlur(enhanced, (0, 0), 2.0)
            enhanced = cv2.addWeighted(enhanced, 1.5, gaussian, -0.5, 0)

        # 3. KENAR KORUMALI GÜRÜLTÜ AZALTMA (Denoising - Sadece karanlık sahnelerde ISO gürültüsü için)
        if mean_brightness < self.dark_threshold:
            enhanced = cv2.bilateralFilter(enhanced, d=5, sigmaColor=35, sigmaSpace=35)

        return enhanced


# ===========================================================================
# DRIVER ANALYZER
# ===========================================================================
class DriverAnalyzer:
    """
    On cam crop'u uzerinde:
      1. Adaptif gorsel iyilestirme (WindshieldEnhancer: CLAHE + Gamma + Unsharp Masking + Denoising)
      2. Insan tespiti + geometrik surucu atamasi
      3. Surucuye ait crop icinde kemer, eylem, nesne analizi
      4. Tespitleri bounding box ile isaretlenip gorsel olarak kaydeder
    """
    def __init__(self):
        for path, name in [
            (INSAN_MODEL, "Insan"),
            (KEMER_MODEL, "Kemer"),
            (EYLEM_MODEL, "Eylem"),
            (NESNE_MODEL, "Nesne"),
        ]:
            if not os.path.exists(path):
                raise FileNotFoundError(f"{name} modeli bulunamadi: {path}")

        self.model_insan  = YOLO(INSAN_MODEL)
        self.model_kemer  = YOLO(KEMER_MODEL)
        self.model_eylem  = YOLO(EYLEM_MODEL)
        self.model_konsol = YOLO(NESNE_MODEL)
        self.enhancer     = WindshieldEnhancer()

    # -----------------------------------------------------------------------
    @staticmethod
    def sofor_tarafini_belirle(snapshots):
        """
        Kamera Acisi Sabitleme (Camera Perspective Lock):
        On cam gorselinde Turkiye trafiginde surucu her zaman en sagdadir.
        SOFOR_TARAFI config degerini dogrudan dondurur (varsayilan: "sag").
        """
        return SOFOR_TARAFI if SOFOR_TARAFI in ("sag", "sol") else "sag"

    # -----------------------------------------------------------------------
    @classmethod
    def sofor_taraflarini_belirle(cls, snapshots):
        """
        Her snapshot icin surucu tarafini dondurur.
        On cam gorselinde surucu her zaman en sagdadir; tum snapshot'lar icin
        tek bir sabit taraf listesi uretilir.
        """
        count = len(snapshots) if snapshots else 1
        return [cls.sofor_tarafini_belirle(snapshots)] * count

    # -----------------------------------------------------------------------
    @staticmethod
    def _insan_gorunumu_var(kutu_crop):
        """
        Kutunun icinde gercekten bir insan olup olmadigini gorunumden dogrular.

        Insan modeli BOS koltugu (koltuk basligi) ve duz arka plan yuzeylerini
        yuksek guvenle insan sanabiliyor — olculen ornekte bos yolcu koltugu 0.76,
        gercek sofor 0.80 guven aldi; yani guven skoru bu hatayi ayirt etmiyor.
        Ayirt eden sey DOKUDUR: bos koltuk ve duvar duz yuzeydir (olculen lap
        4.0-6.1), gercek kisi ise dokuludur (olculen lap 7.3-1834).

        Not: Ten rengi olcutu bilerek kullanilmiyor — gece renk kaymasi altinda
        gercek insanlarin da ten orani %0'a dusuyor (video_3 olcumleri).
        """
        olcum = DriverAnalyzer._gorunum_olcumleri(kutu_crop)
        if olcum is None:
            return False

        # Duz boyali yuzey (duvar / direk / tabela): ten rengine yakin ama dokusuz
        if (olcum["ten"] >= DUZ_YUZEY_TEN_ORANI
                and olcum["lap"] < DUZ_YUZEY_MAX_LAP
                and olcum["kenar"] < DUZ_YUZEY_MAX_KENAR):
            return False

        # Insan isareti: ten rengi VEYA guclu doku
        return olcum["ten"] >= YOLCU_MIN_TEN_ORANI or olcum["lap"] >= YOLCU_MIN_DOKU_LAP

    # -----------------------------------------------------------------------
    @staticmethod
    def _gorunum_olcumleri(kutu_crop):
        """Gorunum dogrulamasinda kullanilan ham olcumler (esik ayari icin loglanir)."""
        if kutu_crop is None or kutu_crop.size == 0:
            return None
        gray  = cv2.cvtColor(kutu_crop, cv2.COLOR_BGR2GRAY)
        kenar = cv2.Canny(gray, 50, 150)
        ycrcb = cv2.cvtColor(kutu_crop, cv2.COLOR_BGR2YCrCb)
        ten   = cv2.inRange(ycrcb, (0, 133, 77), (255, 173, 127))
        return {
            "lap":   float(cv2.Laplacian(gray, cv2.CV_64F).var()),
            "kenar": float(np.count_nonzero(kenar)) / kenar.size,
            "ten":   float(np.count_nonzero(ten)) / ten.size,
            "std":   float(np.std(gray)),
        }

    # -----------------------------------------------------------------------
    def hesapla_arac_sofor_referansi(self, snapshots, sofor_taraflari):
        """
        Bir araca ait tum on cam snapshot'larindaki insan tespitlerini tarayarak
        surucunun ortanca (median) X oranini (0.0-1.0) hesaplar.
        Bu zamansal referans, tekil karelerdeki anlik kayma veya kutu kararsizliklarinda
        surucu rolunun kararli bir sekilde atanmasini saglar.
        """
        if not snapshots:
            return None

        ref_norm_cx_list = []
        for i, snap in enumerate(snapshots):
            ws_img = snap.get("image")
            if ws_img is None or ws_img.size == 0:
                continue
            st = sofor_taraflari[i] if (sofor_taraflari and i < len(sofor_taraflari)) else "sag"
            img_h, img_w = ws_img.shape[:2]

            results = self.model_insan(ws_img, conf=CONF_INSAN, verbose=False)
            aday_cx = []
            for r in results:
                for box in r.boxes:
                    ix1, iy1, ix2, iy2 = map(int, box.xyxy[0])
                    cx = (ix1 + ix2) / 2.0
                    alan = float(max((ix2 - ix1) * (iy2 - iy1), 1))
                    if alan / float(max(img_w * img_h, 1)) >= MIN_INSAN_ALAN_ORANI:
                        aday_cx.append(cx)
            if aday_cx:
                cand = min(aday_cx) if st == "sol" else max(aday_cx)
                ref_norm_cx_list.append(cand / float(max(img_w, 1)))

        if not ref_norm_cx_list:
            return None

        return float(np.median(ref_norm_cx_list))

    # -----------------------------------------------------------------------
    @staticmethod
    def _rolleri_ata(insanlar, img_w, img_h, sofor_tarafi, sofor_ref_cx=None):
        """
        Tespit edilen insanlara geometrik olarak rol atar ve elenenleri listeden atar.

        Kurallar:
          1. On cam alanina gore cok kucuk kutular (arka plandaki yayalar, komsu
             aracin icindekiler) elenir.
          2. Araçta gorunen TEK kisi daima sofordur — hareket halindeki her aracin
             surucusu vardir, dolayisiyla yalniz bir kisi goruluyorsa o surucudur.
          3. Birden fazla kisi varsa ve zamansal referans (sofor_ref_cx) mevcutsa
             referansa en yakin aday; yoksa direksiyon tarafindaki en uc kisi sofor secilir.
          4. Kalanlarda "on sira" (kameraya en yakin, en buyuk kutular) ayrilir;
             on siradakilerden sofore en yakin olan on_koltuk, digerleri kameraya
             yakinliga gore arka_koltuk_1, arka_koltuk_2, ... olur.

        Donus: rolleri atanmis (ve filtrelenmis) insan listesi
        """
        if not insanlar:
            return []

        crop_alani = float(max(img_w * img_h, 1))
        gecerli = [p for p in insanlar if (p["alan"] / crop_alani) >= MIN_INSAN_ALAN_ORANI]
        if not gecerli:
            # Hepsi esik altindaysa en buyugunu koru; aksi halde surucu tamamen kaybolur
            gecerli = [max(insanlar, key=lambda p: p["alan"])]

        # Tek kisi: her zaman sofor
        if len(gecerli) == 1:
            gecerli[0]["rol"] = "sofor"
            return gecerli

        en_buyuk_h = max(p["h"] for p in gecerli)
        for p in gecerli:
            p["on_sirada"] = p["h"] >= ON_SIRA_YUKSEKLIK_ORANI * en_buyuk_h

        adaylar = [p for p in gecerli if p["h"] >= SOFOR_ADAY_YUKSEKLIK_ORANI * en_buyuk_h]

        gorunumu_gecenler = [p for p in adaylar if p.get("gercekci", True)]
        if gorunumu_gecenler:
            adaylar = gorunumu_gecenler

        if sofor_ref_cx is not None:
            # Zamansal Oy Birliği: Tum karelerin ortanca konumuna en yakin olan aday sofordur
            sofor = min(adaylar, key=lambda p: abs(p["cx"] - sofor_ref_cx))
        elif sofor_tarafi == "sol":
            sofor = min(adaylar, key=lambda p: p["cx"])
        else:
            sofor = max(adaylar, key=lambda p: p["cx"])
        sofor["rol"] = "sofor"

        # YOLCU KAYDI: Sürücü haricinde doğrulanmış gerçek insan kutuları
        # Bos koltuk basliklarini elemek icin min yolcu guven skoru (CONF_YOLCU_MIN) uygulanir.
        yolcular = [
            p for p in gecerli
            if p is not sofor and p["conf"] >= CONF_YOLCU_MIN and p.get("gercekci", True)
        ]

        on_koltuk = None
        if yolcular:
            # En soldaki yolcu adayını bul (min cx)
            en_soldaki = min(yolcular, key=lambda p: p["cx"])
            norm_cx_sol = en_soldaki["cx"] / float(max(img_w, 1))

            # Ön koltuk doğrulama: Ön koltuktaki kişi ön camın sol yarısında veya merkezine yakın olmalıdır (norm_cx <= 0.60)
            if norm_cx_sol <= 0.60:
                on_koltuk = en_soldaki
                on_koltuk["rol"] = "on_koltuk"

        # Geri kalan yolcular kutu büyüklüğüne göre arka koltuklar olarak atanır.
        arka = sorted([p for p in yolcular if p is not on_koltuk],
                      key=lambda p: p["alan"], reverse=True)
        for idx, p in enumerate(arka[:MAX_ARKA_KOLTUK], start=1):
            p["rol"] = f"arka_koltuk_{idx}"

        return gecerli

    # -----------------------------------------------------------------------
    def analyze(self, windshield_crop, zaman_saniye=0.0, save_path=None, sofor_tarafi=None,
                on_cam_gercek=True, sofor_ref_norm_cx=None):
        """
        On cam crop'u analiz eder ve tespitleri hem JSON hem gorsel olarak dondurur.

        Args:
            windshield_crop    : On cam gorsel array (BGR)
            zaman_saniye       : Bu frame'in zaman bilgisi (JSON icin)
            save_path          : Isaretli gorsel buraya kaydedilir (None ise kayit yok)
            sofor_tarafi       : "sag" | "sol" — surucunun goruntudeki tarafi.
            on_cam_gercek      : Crop yapay zeka on cam tespitinden mi geldi?
            sofor_ref_norm_cx  : Zamansal oy birligi ile hesaplanmis ortanca surucu X orani (0.0-1.0)
        """
        if windshield_crop is None or windshield_crop.size == 0:
            return []

        if sofor_tarafi not in ("sag", "sol"):
            sofor_tarafi = SOFOR_TARAFI if SOFOR_TARAFI in ("sag", "sol") else "sag"

        tespitler = []
        img_h, img_w = windshield_crop.shape[:2]

        # Gorsel uzerine cizimler icin kopya al (Optimizasyon: Sadece kaydedilecekse uret)
        img_draw = windshield_crop.copy() if save_path else None

        # Adaptif Gorsel Iyilestirme (WindshieldEnhancer: CLAHE + Gamma + Adaptive Unsharp Masking + Denoising)
        windshield_input = self.enhancer.enhance(windshield_crop)

        # ---- 1. INSAN TESPITI ----
        results_insan = self.model_insan(windshield_input, conf=CONF_INSAN, verbose=False)
        insanlar = []
        for r in results_insan:
            for box in r.boxes:
                ix1, iy1, ix2, iy2 = map(int, box.xyxy[0])
                conf_i = float(box.conf[0])
                cx = (ix1 + ix2) / 2.0
                kx1, ky1 = max(0, ix1), max(0, iy1)
                kx2, ky2 = min(img_w, ix2), min(img_h, iy2)
                if GORUNUM_DEBUG:
                    _kutu = windshield_crop[ky1:ky2, kx1:kx2]
                    o = self._gorunum_olcumleri(_kutu)
                    if o and GORUNUM_DOKUM_DIZINI and _kutu.size:
                        os.makedirs(GORUNUM_DOKUM_DIZINI, exist_ok=True)
                        cv2.imwrite(os.path.join(
                            GORUNUM_DOKUM_DIZINI,
                            f"t{zaman_saniye:06.2f}_cx{int(100*cx/img_w):03d}_c{conf_i:.2f}.png"), _kutu)
                    if o:
                        print(f"[gorunum] {zaman_saniye:6.2f}s cx={int(100*cx/img_w):>3d}% "
                              f"conf={conf_i:.2f} lap={o['lap']:8.1f} kenar={100*o['kenar']:5.2f}% "
                              f"ten={100*o['ten']:5.1f}% std={o['std']:5.1f}")
                # Yedek crop'ta kenarda kalan kutu kabin disi sayilir (bkz. config)
                norm_cx = cx / float(max(img_w, 1))
                kabin_disi = (not on_cam_gercek) and (
                    norm_cx < YEDEK_CROP_KENAR_PAYI or norm_cx > 1.0 - YEDEK_CROP_KENAR_PAYI)

                insanlar.append({
                    "coords":   (ix1, iy1, ix2, iy2),
                    "conf":     conf_i,
                    "cx":       cx,
                    "h":        float(max(iy2 - iy1, 1)),
                    "alan":     float(max((ix2 - ix1) * (iy2 - iy1), 1)),
                    "rol":      None,
                    # Gorunum dogrulamasi orijinal (CLAHE uygulanmamis) goruntu
                    # uzerinde yapilir; esikler bu goruntuye gore olculdu
                    "gercekci": (not kabin_disi) and
                                self._insan_gorunumu_var(windshield_crop[ky1:ky2, kx1:kx2]),
                })

        if not insanlar:
            # Gorsel kaydet (insan yok bilgisiyle)
            if save_path and img_draw is not None:
                _save_annotated(img_draw, save_path, note="Insan tespit edilemedi")
            return tespitler

        # ---- 2. GEOMETRİK SÜRÜCÜ & YOLCU ROL ATAMASI ----
        sofor_ref_cx = (sofor_ref_norm_cx * float(img_w)) if (sofor_ref_norm_cx is not None) else None
        insanlar = self._rolleri_ata(insanlar, img_w, img_h, sofor_tarafi, sofor_ref_cx=sofor_ref_cx)
        insanlar.sort(key=lambda p: p["cx"])

        # ---- 3. HER INSAN ICIN ANALIZ + GORSELLESTIRME ----
        for ins in insanlar:
            ix1, iy1, ix2, iy2 = ins["coords"]
            rol    = ins["rol"]
            conf_i = ins["conf"]

            # Gorunum dogrulamasini gecemeyen kutu (bos koltuk / arka plan):
            # rapor edilmez, sadece incelenebilsin diye gri cizilir
            if rol is None:
                if img_draw is not None:
                    _draw_box(img_draw, ix1, iy1, ix2, iy2,
                              f"elendi {conf_i:.2f}", CLR_ELENEN, font_scale=0.55, thickness=1)
                continue

            # Insan kutusunu ciz
            renk_insan = CLR_SOFOR if rol == "sofor" else CLR_PERSON
            if img_draw is not None:
                _draw_box(img_draw, ix1, iy1, ix2, iy2,
                          f"{rol} {conf_i:.2f}", renk_insan)

            # Yolcuyu kaydet; kemer/eylem analizi YAPMA
            if rol != "sofor":
                tespitler.append({
                    "zaman_saniye":    round(zaman_saniye, 2),
                    "kategori":        "yolcular",
                    "etiket":          rol,
                    "confidence_score": round(conf_i, 2),
                })
                continue

            # ---- Surucu icin CROP_PADDING ile kes ----
            crop_y1 = max(0, iy1 - CROP_PADDING)
            crop_y2 = min(img_h, iy2 + CROP_PADDING)
            crop_x1 = max(0, ix1 - CROP_PADDING)
            crop_x2 = min(img_w, ix2 + CROP_PADDING)
            person_crop = windshield_input[crop_y1:crop_y2, crop_x1:crop_x2].copy()

            if person_crop.size == 0:
                continue

            # ---- 3a+3b+4: KEMER / EYLEM / NESNE — PARALEL INFERENCE ----
            # model_kemer ve model_eylem ayni person_crop'u, model_konsol ise
            # windshield_crop'u kullaniyor. Ucunun birbirine bagimliligı yoktur;
            # ThreadPoolExecutor ile ayni anda baslatilir. PyTorch/CUDA islemleri
            # GIL'i serbest birakir, bu sayede gercek es zamanli yurutme saglanir.
            def _run_kemer(pc=person_crop):
                min_k = min(list(CONF_KEMER_CLASSES.values()) + [CONF_KEMER_DEFAULT])
                return self.model_kemer(pc, conf=min_k, verbose=False)

            def _run_eylem(pc=person_crop):
                min_e = min(list(CONF_EYLEM_CLASSES.values()) + [CONF_EYLEM_DEFAULT])
                return self.model_eylem(pc, conf=min_e, imgsz=640, verbose=False)

            def _run_nesne(wc=windshield_crop):
                min_n = min(list(CONF_NESNE_CLASSES.values()) + [CONF_NESNE_DEFAULT])
                return self.model_konsol(wc, conf=min_n, verbose=False)

            with ThreadPoolExecutor(max_workers=3) as ex:
                fut_kemer  = ex.submit(_run_kemer)
                fut_eylem  = ex.submit(_run_eylem)
                fut_nesne  = ex.submit(_run_nesne)
                results_kemer  = fut_kemer.result()
                results_eylem  = fut_eylem.result()
                results_konsol = fut_nesne.result()

            # ---- 3a. KEMER SONUCLARI ----
            en_iyi_kemer_conf  = -1.0
            en_iyi_kemer_label = ""
            en_iyi_kemer_xyxy  = None
            for r_kemer in results_kemer:
                for box_k in r_kemer.boxes:
                    conf_k  = float(box_k.conf[0])
                    label_k = self.model_kemer.names[int(box_k.cls[0])]
                    gerekli = CONF_KEMER_CLASSES.get(label_k, CONF_KEMER_DEFAULT)
                    if conf_k >= gerekli and conf_k > en_iyi_kemer_conf:
                        en_iyi_kemer_conf  = conf_k
                        en_iyi_kemer_label = label_k
                        en_iyi_kemer_xyxy  = box_k.xyxy[0].cpu().numpy().tolist()

            if en_iyi_kemer_label == "emniyet_kemeri_ihlali" and en_iyi_kemer_xyxy is not None:
                kx1 = crop_x1 + int(en_iyi_kemer_xyxy[0])
                ky1 = crop_y1 + int(en_iyi_kemer_xyxy[1])
                kx2 = crop_x1 + int(en_iyi_kemer_xyxy[2])
                ky2 = crop_y1 + int(en_iyi_kemer_xyxy[3])
                if img_draw is not None:
                    _draw_box(img_draw, kx1, ky1, kx2, ky2,
                              f"emniyet_kemeri_ihlali {en_iyi_kemer_conf:.2f}", CLR_KEMER)
                tespitler.append({
                    "zaman_saniye":     round(zaman_saniye, 2),
                    "kategori":         "sofor_eylemi",
                    "etiket":           "emniyet_kemeri_ihlali",
                    "confidence_score": round(en_iyi_kemer_conf, 2),
                })

            # ---- 3b. EYLEM SONUCLARI ----
            en_iyi_eylemler = {}   # {label: {"conf": float, "xyxy": list}}
            for r_eylem in results_eylem:
                for box_e in r_eylem.boxes:
                    conf_e  = float(box_e.conf[0])
                    label_e = self.model_eylem.names[int(box_e.cls[0])]
                    gerekli = CONF_EYLEM_CLASSES.get(label_e, CONF_EYLEM_DEFAULT)
                    if conf_e >= gerekli:
                        if label_e not in en_iyi_eylemler or conf_e > en_iyi_eylemler[label_e]["conf"]:
                            en_iyi_eylemler[label_e] = {
                                "conf": conf_e,
                                "xyxy": box_e.xyxy[0].cpu().numpy().tolist(),
                            }

            for label_e, veri in en_iyi_eylemler.items():
                conf_e = veri["conf"]
                xyxy_e = veri["xyxy"]
                ex1 = crop_x1 + int(xyxy_e[0])
                ey1 = crop_y1 + int(xyxy_e[1])
                ex2 = crop_x1 + int(xyxy_e[2])
                ey2 = crop_y1 + int(xyxy_e[3])
                if img_draw is not None:
                    _draw_box(img_draw, ex1, ey1, ex2, ey2,
                              f"{label_e} {conf_e:.2f}", CLR_EYLEM)
                tespitler.append({
                    "zaman_saniye":     round(zaman_saniye, 2),
                    "kategori":         "sofor_eylemi",
                    "etiket":           label_e,
                    "confidence_score": round(conf_e, 2),
                })

            # ---- 4. NESNE SONUCLARI (TAM ON CAM UZERINDE) ----
            en_iyi_nesneler = {}   # {label: {"conf": float, "xyxy": list}}
            for r_n in results_konsol:
                for box_n in r_n.boxes:
                    conf_n  = float(box_n.conf[0])
                    label_n = self.model_konsol.names[int(box_n.cls[0])]
                    gerekli = CONF_NESNE_CLASSES.get(label_n, CONF_NESNE_DEFAULT)
                    if conf_n >= gerekli:
                        if label_n not in en_iyi_nesneler or conf_n > en_iyi_nesneler[label_n]["conf"]:
                            en_iyi_nesneler[label_n] = {
                                "conf": conf_n,
                                "xyxy": box_n.xyxy[0].cpu().numpy().tolist(),
                            }

            for label_n, veri in en_iyi_nesneler.items():
                conf_n = veri["conf"]
                xyxy_n = veri["xyxy"]
                nx1, ny1, nx2, ny2 = map(int, xyxy_n)
                if img_draw is not None:
                    _draw_box(img_draw, nx1, ny1, nx2, ny2,
                              f"{label_n} {conf_n:.2f}", CLR_NESNE, font_scale=0.6)
                tespitler.append({
                    "zaman_saniye":     round(zaman_saniye, 2),
                    "kategori":         "nesneler",
                    "etiket":           label_n,
                    "confidence_score": round(conf_n, 2),
                })

        # ---- 5. GORSEL KAYIT ----
        if save_path and img_draw is not None:
            _save_annotated(img_draw, save_path)

        return tespitler


