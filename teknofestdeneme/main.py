"""
Entegre Arac ve Surucu Analiz Sistemi - Ana Giris Noktasi
==========================================================
Kullanim (Docker - FTR varsayilan):
  python main.py
    Girdi : /app/data/input/video.mp4
    Cikti : /app/data/output/results.json

Kullanim (yerel override):
  python main.py --video video_1.mp4 --output sonuclar.json [--show]
"""
import os
import sys
import json
import argparse
import logging

logging.getLogger("ultralytics").setLevel(logging.WARNING)

from src.pipeline import VideoPipeline
from src.utils import generate_fallback_json


def main():
    parser = argparse.ArgumentParser(
        description="Entegre Arac ve Surucu Analiz Sistemi"
    )
    parser.add_argument("--video",  type=str, default="/app/data/input/video.mp4",
                        help="Girdi video dosyasinin yolu (varsayilan: /app/data/input/video.mp4)")
    parser.add_argument("--output", type=str, default="/app/data/output/results.json",
                        help="Cikti JSON dosyasinin yolu (varsayilan: /app/data/output/results.json)")
    parser.add_argument("--show",   action="store_true",
                        help="Canli gorsellestirme penceresini ac")
    parser.add_argument("--save-images", action="store_true",
                        help="On cam ve analiz gorsellerini diske kaydet (varsayilan: kapali)")
    args = parser.parse_args()

    save_images = args.save_images

    input_path  = os.path.abspath(args.video)
    output_path = os.path.abspath(args.output)

    print("\n==================================================")
    print("   Entegre Arac ve Surucu Analiz Sistemi Baslatiliyor")
    print("==================================================")
    print(f"Girdi Video Yolu: {input_path}")
    print(f"Cikti JSON Yolu:  {output_path}")

    if not os.path.exists(input_path):
        print(f"[HATA] Girdi videosu bulunamadi: {input_path}")
        fallback = generate_fallback_json(input_path)
        _write_json(fallback, output_path)
        sys.exit(0)

    try:
        pipeline = VideoPipeline()
        results  = pipeline.process_video(input_path, show=args.show, save_images=save_images)
        _write_json(results, output_path)
        print(f"\n[Basarili] Islem tamamlandi! Sonuclar kaydedildi: {output_path}")
        print("\n----- TESPIT EDILEN IHLALLER VE DURUMLAR -----")
        print(json.dumps(results, indent=4, ensure_ascii=False))
        print("==================================================")
    except Exception as e:
        import traceback
        print(f"[HATA] {e}")
        traceback.print_exc()
        fallback = generate_fallback_json(input_path)
        _write_json(fallback, output_path)
        sys.exit(1)


def _write_json(data, path):
    out_dir = os.path.dirname(path)
    if out_dir:
        os.makedirs(out_dir, exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)


if __name__ == "__main__":
    main()
