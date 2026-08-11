"""
Yardimci (utility) fonksiyonlar - crop, kayit, JSON formatlama, fallback.
"""
import os
import re
import cv2
import numpy as np


def crop_bbox(image, bbox):
    """Goruntuden bounding box kirpar. Koordinatlari sinir icinde tutar."""
    h, w = image.shape[:2]
    x1, y1, x2, y2 = bbox
    x1, y1 = max(0, int(x1)), max(0, int(y1))
    x2, y2 = min(w, int(x2)), min(h, int(y2))
    if x2 > x1 and y2 > y1:
        return image[y1:y2, x1:x2].copy()
    return None


def save_crop(crop_image, output_dir, file_name):
    """Kirpilan goruntuyuu diske kaydeder."""
    if crop_image is None or crop_image.size == 0:
        return None
    os.makedirs(output_dir, exist_ok=True)
    save_path = os.path.join(output_dir, file_name)
    cv2.imwrite(save_path, crop_image)
    return save_path


def compute_iou(bbox_a, bbox_b):
    """Iki bounding box arasindaki IoU degerini hesaplar."""
    ax1, ay1, ax2, ay2 = bbox_a
    bx1, by1, bx2, by2 = bbox_b
    ix1, iy1 = max(ax1, bx1), max(ay1, by1)
    ix2, iy2 = min(ax2, bx2), min(ay2, by2)
    inter_area = max(0, ix2 - ix1) * max(0, iy2 - iy1)
    if inter_area == 0:
        return 0.0
    area_a = (ax2 - ax1) * (ay2 - ay1)
    area_b = (bx2 - bx1) * (by2 - by1)
    union_area = area_a + area_b - inter_area
    return inter_area / union_area if union_area > 0 else 0.0


def generate_fallback_json(video_id):
    """Hata durumunda kullanilacak bos JSON ciktisi."""
    return {
        "video_id": os.path.basename(video_id),
        "arac_bilgisi": {"tip": "", "plaka": "", "renk": "", "confidence_score": 0.0},
        "tespitler": [],
    }


def format_output_json(video_id, primary_vehicle, all_vehicles, tespitler):
    """
    Tum pipeline sonuclarini yaris formatindaki tek JSON sozlugune donusturur.
    """
    return {
        "video_id": os.path.basename(video_id),
        "arac_bilgisi": {
            "tip":              primary_vehicle.get("tip", ""),
            "plaka":            primary_vehicle.get("plaka", ""),
            "renk":             primary_vehicle.get("renk", ""),
            "confidence_score": float(round(primary_vehicle.get("confidence_score", 0.0), 4)),
        },
        "tespitler":   tespitler,
    }
