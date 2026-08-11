# 🚗 Entegre Araç ve Sürücü Analiz Sistemi

Bu proje, videolar üzerinden araç tespiti, araç tipi/rengi sınıflandırması, plaka okuma, ön cam tespiti, emniyet kemeri ihlali ve sürücü davranış analizlerini (sigara içme, telefonla konuşma vb.) yapay zeka ve bilgisayarlı görü modelleri kullanarak otomatize eden entegre bir analiz sistemidir.

---

## 📋 İçindekiler
- [Özellikler](#-özellikler)
- [Proje Yapısı](#-proje-yapısı)
- [Başlangıç (Python ile)](#-başlangıç-python-ile)
- [Çıktı Formatı (JSON)](#-çıktı-formatı-json)

---

## ✨ Özellikler

- 🚘 **Araç Tespiti ve Takibi:** BoT-SORT algoritması ile dinamik nesne takibi.
- 🎨 **Araç Tipi ve Renk Sınıflandırması:** Hatchback, SUV, Sedan vb. araç tipi ve renk tespiti.
- 🪪 **Plaka Tespiti ve Okuma:** YOLOv8 + EasyOCR entegrasyonu ile plaka okuma.
- 🪟 **Ön Cam Tespiti ve Sürücü Odaklama:** Sürücü ve ön koltuk yolcularına odaklı ön cam kırpma.
- ⚠️ **Kemer ve Davranış Analizi:** Sürücünün emniyet kemeri ihlali, sigara kullanımı, telefonla konuşması gibi durumların tespiti.

---

## 📂 Proje Yapısı

```
teknofest/
├── main.py                  ← Ana giriş noktası
├── requirements.txt         ← Python bağımlılıkları
├── src/                     ← Dedektörler, pipeline ve yardımcı fonksiyonlar
│   ├── config.py
│   ├── detectors.py
│   ├── pipeline.py
│   └── utils.py
├── slalom/                  ← Slalom tespit modülü
│   └── slalom_detector.py
├── train/                   ← Model eğitim scriptleri
├── weights/                 ← Eğitilmiş YOLOv8 model ağırlıkları (.pt)
├── output/                  ← Çıktı görselleri ve ön cam resimleri
└── video_*.mp4              ← Test videoları
```

---

## 🐍 Başlangıç (Python ile)

Python 3.10+ kurulu olması yeterlidir.

1. Gerekli kütüphaneleri yükleyin:
   ```bash
   pip install -r requirements.txt
   ```

2. Sistemi çalıştırın:
   ```bash
   python main.py --video video_1.mp4 --output sonuclar.json
   ```
   *(Görüntülü izlemek için `--show` ekleyin)*

---

## 📄 Çıktı Formatı (JSON)

İşlem tamamlandığında üretilen JSON çıktısı örneği:

```json
{
  "video_id": "video_1.mp4",
  "arac_bilgisi": {
    "tip": "suv",
    "plaka": "34TC8532",
    "renk": "siyah",
    "confidence_score": 0.8509
  },
  "tespitler": [
    {
      "zaman_saniye": 1.44,
      "kategori": "sofor_eylemi",
      "etiket": "sigara_icme",
      "confidence_score": 0.4
    }
  ]
}
```
