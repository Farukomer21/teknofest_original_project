"""
On Cam Tespit Modeli Egitimi (windshield_best.pt)
Veri seti: datasets/oncam/  (YOLO detection formati)
"""
import os, shutil, torch
torch.backends.cudnn.enabled = False
from ultralytics import YOLO

def main():
    base_dir     = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    dataset_yaml = os.path.join(base_dir, "datasets", "oncam", "data.yaml")
    project_dir  = os.path.join(base_dir, "runs", "oncam")

    if not os.path.exists(dataset_yaml):
        print(f"[HATA] data.yaml bulunamadi: {dataset_yaml}")
        return

    model = YOLO("yolov8n.pt")
    model.train(
        data=dataset_yaml,
        epochs=30, imgsz=512, batch=16, workers=8, device=0,
        project=project_dir, name="train", exist_ok=True,
        degrees=5.0, scale=0.3, hsv_v=0.4,
    )
    dest_dir  = os.path.join(base_dir, "weights")
    os.makedirs(dest_dir, exist_ok=True)
    src  = os.path.join(project_dir, "train", "weights", "best.pt")
    dest = os.path.join(dest_dir, "windshield_best.pt")
    if os.path.exists(src):
        shutil.copy(src, dest)
        print(f"[BASARILI] windshield_best.pt -> {dest}")
    else:
        print(f"[HATA] best.pt bulunamadi: {src}")

if __name__ == "__main__":
    main()
