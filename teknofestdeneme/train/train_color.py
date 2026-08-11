"""
Arac Renk Modeli Egitimi (color_best.pt)
Veri seti: datasets/renkler/  (YOLO classification formati)
Siniflar : beyaz, gri, kahverengi, kirmizi, mavi, sari, siyah, turuncu, yesil
"""
import os, shutil, torch
torch.backends.cudnn.enabled = False
from ultralytics import YOLO

def main():
    base_dir    = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    dataset_dir = os.path.join(base_dir, "datasets", "renkler")
    project_dir = os.path.join(base_dir, "runs", "renkler")

    if not os.path.exists(dataset_dir):
        print(f"[HATA] Veri seti klasoru bulunamadi: {dataset_dir}")
        return

    model = YOLO("yolov8n-cls.pt")
    model.train(
        data=dataset_dir,
        epochs=30, imgsz=224, batch=32, workers=8, device=0,
        project=project_dir, name="train", exist_ok=True,
        hsv_s=0.7, hsv_v=0.6, fliplr=0.5,
    )
    dest_dir  = os.path.join(base_dir, "weights")
    os.makedirs(dest_dir, exist_ok=True)
    src  = os.path.join(project_dir, "train", "weights", "best.pt")
    dest = os.path.join(dest_dir, "color_best.pt")
    if os.path.exists(src):
        shutil.copy(src, dest)
        print(f"[BASARILI] color_best.pt -> {dest}")
    else:
        print(f"[HATA] best.pt bulunamadi: {src}")

if __name__ == "__main__":
    main()
