"""
Entegre Arac ve Surucu Analiz Sistemi - Merkezi Konfigurasyon
"""
import os

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# ---------------------------------------------------------------------------
# MODEL AGIRLIKLARI
# Docker : WEIGHTS_DIR=/app/models (Dockerfile ENV ile set edilir)
# Yerel  : weights/ klasoru (fallback)
# ---------------------------------------------------------------------------
WEIGHTS_DIR = os.environ.get("WEIGHTS_DIR", os.path.join(BASE_DIR, "weights"))

TYPE_MODEL       = os.path.join(WEIGHTS_DIR, "type_best.pt")
COLOR_MODEL      = os.path.join(WEIGHTS_DIR, "color_best.pt")
WINDSHIELD_MODEL = os.path.join(WEIGHTS_DIR, "windshield_best.pt")
PLATE_MODEL      = os.path.join(WEIGHTS_DIR, "teknofest_model.pt")
INSAN_MODEL      = os.path.join(WEIGHTS_DIR, "insan_model.pt")
KEMER_MODEL      = os.path.join(WEIGHTS_DIR, "kemer_model.pt")
EYLEM_MODEL      = os.path.join(WEIGHTS_DIR, "surucu_eylemi_model.pt")
NESNE_MODEL      = os.path.join(WEIGHTS_DIR, "nesneler_model.pt")


CROPS_OUTPUT_DIR = os.path.join(BASE_DIR, "output", "windshield_crops")

TYPE_CLASSES  = ["hatchback", "kamyon", "minibus", "panelvan", "pickup", "sedan", "suv"]
COLOR_CLASSES = ["beyaz", "gri", "kahverengi", "kirmizi", "mavi", "sari", "siyah", "turuncu", "yesil"]

VEHICLE_CONF_THRESHOLD    = 0.45
TYPE_CONF_THRESHOLD       = 0.45
COLOR_CONF_THRESHOLD      = 0.45
WINDSHIELD_CONF_THRESHOLD = 0.40
PLATE_DET_CONF = 0.15

CONF_INSAN = 0.45

CONF_KEMER_CLASSES = {
    "emniyet_kemeri_ihlali": 0.38,
    "kemer_var":             0.50,
}
CONF_KEMER_DEFAULT = 0.38

CONF_EYLEM_CLASSES = {
    "arkaya_bakma":      0.45,
    "esneme":            0.52,
    "etrafa_bakinma":    0.40,
    "sigara_icme":       0.40,
    "su_icme":           0.45,
    "telefonla_konusma": 0.48,
}
CONF_EYLEM_DEFAULT = 0.40

CONF_NESNE_CLASSES = {
    "bilgisayar": 0.75,
    "teknocan":   0.65,
}
CONF_NESNE_DEFAULT = 0.60

# ---------------------------------------------------------------------------
# SURUCU / YOLCU ROL ATAMASI (Geometrik)
# ---------------------------------------------------------------------------
# Turkiye'de direksiyon SOLDADIR; ancak surucunun GORUNTUDEKI tarafi, araca
# hangi acidan bakildigina gore degisir:
#   - Aracin onunden (on cam) bakiliyorsa surucu goruntunun SAGINDA kalir
#   - Aracin sol yanindan / arkasindan bakiliyorsa surucu goruntunun SOLUNDA kalir
# "otomatik" modda taraf, arac kutusunun en/boy orani ve yatay hareket yonunden
# arac bazinda TEK SEFER belirlenir (kare kare degisen etiketleri onler).
SOFOR_TARAFI            = "sag"        # "sag" | "sol" | "otomatik"
YAN_GORUS_EN_BOY_ORANI  = 1.90   # arac kutusu en/boy orani bunun ustundeyse "yandan gorus"
YAN_GORUS_MIN_KAYMA_PX  = 25.0   # yandan goruste burun yonu karari icin gereken yatay kayma
MIN_INSAN_ALAN_ORANI    = 0.005  # on cam alanina gore cok kucuk insan kutulari (arka plan) elenir
# Sofor adayligi icin minimum kutu yuksekligi (en buyuk kutuya oranla). Amaci
# sadece arka plandaki KUCUCUK kutulari elemektir; yuksek tutulursa birden fazla
# yolcunun birlesip olusturdugu dev kutu gercek soforu aday listesinden atiyor
# (olcum: otobus soforunun orani 0.39-0.48 arasinda dalgalaniyor).
SOFOR_ADAY_YUKSEKLIK_ORANI = 0.25
ON_SIRA_YUKSEKLIK_ORANI = 0.62   # en buyuk insan kutusunun bu orani kadar yuksek olanlar on sirada sayilir

# FTR Tablo 2: "yolcular" kategorisinde gecerli etiketler SADECE on_koltuk,
# arka_koltuk_1, arka_koltuk_2. Daha fazla arka yolcu tespit edilse de
# raporlanmaz — arka_koltuk_3 gecersiz etikettir.
MAX_ARKA_KOLTUK = 2

# Insan tespiti gorunum dogrulamasi:
# Insan modeli BOS koltugu (koltuk basligi) ve duz arka plan yuzeylerini yuksek
# guvenle insan sanabiliyor (olculen ornek: bos yolcu koltugu 0.76, gercek sofor
# 0.80 guven aldi) — yani guven skoru bu hatayi ayirt etmiyor.
#
# video_1 uzerinde olculen degerler (ham crop, 37 kutu):
#   bos koltuk (7 kare) : ten %0.0-0.1  | lap 5.2-7.3   | kenar %0.29-0.97
#   arka yolcu (5 kare) : ten %3.5-7.5  | lap 1.8-6.2   | kenar %0.00-0.04
#   otopark diregi      : ten %22.3     | lap 4.2       | kenar %0.09
#   sofor               : ten %18-36    | lap 8.5-51    | kenar %0.82-4.03
# video_3 (gece) : gercek kisilerde ten %0.0-2.5'e duser ama lap 20-1834'e cikar.
#
# Bu yuzden tek olcut yetmiyor; kural: TEN sinyali VEYA guclu DOKU. Ikisi de
# insan isareti; gece renk kaymasinda ten kaybolur, karanlik camda doku kaybolur.
YOLCU_MIN_TEN_ORANI = 0.015   # kutuda en az bu oranda ten rengi pikseli
YOLCU_MIN_DOKU_LAP  = 13.5    # ten sinyali yoksa aranan doku (Laplacian varyansi)
CONF_YOLCU_MIN      = 0.72    # bos koltuk basligi hatalarini onlemek icin min yolcu guven skoru

# Duz boyali yuzey istisnasi: cok yuksek "ten rengi" orani + neredeyse sifir doku
# insan degil, tek renk bir yuzeydir (otopark diregi, duvar, tabela). Insan yuzu
# kutunun tamamini kaplamaz.
DUZ_YUZEY_TEN_ORANI = 0.15
DUZ_YUZEY_MAX_LAP   = 6.0
DUZ_YUZEY_MAX_KENAR = 0.003

# Geometrik yedek crop'ta kenar payi:
# Yapay zeka on cami bulamayip crop arac kutusundan geometrik olarak kesildiginde
# (arac kutusunun %12-88'i), kenarlarda kabin degil A-diregi ve arka plan kalir.
# Olculen ornek: video_3 2.50s'de crop'un %92'sindeki kutu sokak lambasi/binaydi
# ama yuksek dokusu oldugu icin gorunum dogrulamasini geciyor ve sofor rolunu
# caliyordu. Bu pay SADECE yedek crop'larda uygulanir; gercek on cam tespitinde
# crop zaten kabinle sinirlidir.
# Not: Bu bir TERCIH olcutudur — kenardaki kutu tek adaysa yine sofor secilir,
# cunku hareket halindeki her aracin bir surucusu vardir. Yolcu kaydi icin ise
# kesin sarttir.
YEDEK_CROP_KENAR_PAYI = 0.10

MIN_VEHICLE_FRAME_COUNT   = 1
MIN_VEHICLE_WIDTH_RATIO   = 0.01
MAX_VEHICLE_WIDTH_RATIO   = 0.98
WINDSHIELD_Y_MAX_RATIO    = 0.70
WINDSHIELD_AREA_MAX_RATIO = 0.55
TRACK_MERGE_IOU_THRESHOLD = 0.30
# ONEMLI: bu SANIYE cinsindendir (kare degil). Onceki tasarimda sabit 30 KARE
# kullaniliyordu; bu, 50fps bir videoda 0.6sn, 25fps bir videoda ise 1.2sn
# gibi FARKLI gercek-zaman toleranslarina denk geliyordu — yani ayni sabit,
# videonun kare hizina gore farkli davraniyordu. Simdi saniyeye cevrilip
# calisma aninda (process_video icinde) o videonun fps'i ile kareye
# donusturuluyor; boylece TUM videolarda ayni gercek-zaman toleransi gecerli.
TRACK_MERGE_WINDOW_SECONDS = 1.0
CROP_PADDING = 60

# Ayni arac icin kac saniyede bir on cam gorseli (snapshot) alinacak (Anlik ihlal tespiti)
SNAPSHOT_INTERVAL_SECONDS = 0.35

# ---------------------------------------------------------------------------
# SLALOM (kural tabanli, model YOK - arac govde trajektorisinden)
# ---------------------------------------------------------------------------
# FTR Tablo 2'deki "slalom" etiketi diger sofor_eylemi etiketlerinin (esneme,
# telefonla_konusma vb.) aksine kabin-ici goruntuden degil, aracin govde
# trajektorisinden (BoT-SORT merkez noktasi, src/pipeline.py) cikarilir —
# bunun icin ayri egitilmis bir model YOKTUR, gerek de yoktur.
#
# Yarisma senaryosunda bu SAHNELENMIS bir eylemdir (aktor kamera onunde
# bilerek aracı sag-sol sallar, video_1/video_2'deki gibi tek gecislik kisa
# klipler ~8-18sn). Bu yuzden esikler UZUN/DOGAL bir zigzag degil, KISA
# surede BELIRGIN bir sallanmayi yakalayacak sekilde ayarlanmistir; amac
# dogal seyirdeki serit ici ufak duzeltmeleri/jitter'i slalom sanmamaktir.
SLALOM_SMOOTHING_WINDOW    = 7     # kare (~0.25s), bounding-box parazitlerini temizler ama gercek hareketi silmez
SLALOM_BASELINE_SECONDS    = 4.0   # "yavas rota" (baseline) penceresi; bundan HIZLI
                                    # salinimlar slalom adayi, bundan YAVAS degisimler
                                    # (duz gidis, tek seferlik serit degisimi, viraj) degildir
SLALOM_MIN_REVERSALS       = 2     # kayan pencerede en az bu kadar yon degisimi (zigzag ucu)
SLALOM_WINDOW_SECONDS      = 2.5   # daraltildi: gercek slalom hizlidir (1-2 sn), yavas viraj kavisleri (4sn) elensin
SLALOM_MIN_AMPLITUDE_RATIO = 0.015 # sapma genligi / arac genisligi (en az %1.5)
SLALOM_MIN_TRACK_SECONDS   = 1.0   # bu sureden kisa gorulen araclar icin slalom degerlendirilmez
SLALOM_COOLDOWN_SECONDS    = 2.0   # ayni epizot icin ust uste tespit basilmasin
CONF_SLALOM_MIN            = 0.70  # JSON raporuna yazilacak slalomlar icin min toplam skor
