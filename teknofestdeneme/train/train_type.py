"""
Arac Tipi Modeli Egitimi (type_best.pt)
Veri seti: datasets/araclar/  (YOLO detection formati)
Siniflar : hatchback, kamyon, minibus, panelvan, pickup, sedan, suv
"""
import os, shutil, torch
torch.backends.cudnn.enabled = False
from ultralytics import YOLO

def main():
    base_dir     = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    dataset_yaml = os.path.join(base_dir, "datasets", "araclar", "data.yaml")
    project_dir  = os.path.join(base_dir, "runs", "araclar")

    if not os.path.exists(dataset_yaml):
        print(f"[HATA] data.yaml bulunamadi: {dataset_yaml}")
        return

    model = YOLO("yolov8n.pt")
    model.train(
        data=dataset_yaml,
        epochs=50, imgsz=512, batch=8, workers=4, device=0,
        project=project_dir, name="train", exist_ok=True,
        hsv_v=0.8, hsv_s=0.6, mosaic=1.0, mixup=0.15, copy_paste=0.1,
        degrees=10.0, translate=0.1,
    )
    dest_dir  = os.path.join(base_dir, "weights")
    os.makedirs(dest_dir, exist_ok=True)
    src  = os.path.join(project_dir, "train", "weights", "best.pt")
    dest = os.path.join(dest_dir, "type_best.pt")
    if os.path.exists(src):
        shutil.copy(src, dest)
        print(f"[BASARILI] type_best.pt -> {dest}")
    else:
        print(f"[HATA] best.pt bulunamadi: {src}")

if __name__ == "__main__":
    main()
