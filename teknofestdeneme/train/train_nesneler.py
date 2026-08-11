"""
Nesne Tespit Modeli Egitimi (nesneler_model.pt)
Veri seti: datasets/nesneler/  (YOLO detection formati)
Siniflar : bilgisayar, teknocan
"""
import os, shutil
from ultralytics import YOLO

def main():
    base_dir  = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    yaml_path = os.path.join(base_dir, "datasets", "nesneler", "data.yaml")

    if not os.path.exists(yaml_path):
        print(f"[HATA] data.yaml bulunamadi: {yaml_path}")
        return

    with open(yaml_path, "r", encoding="utf-8") as f:
        lines = f.readlines()
    with open(yaml_path, "w", encoding="utf-8") as f:
        for line in lines:
            if line.startswith("train:"):
                f.write(f"train: {os.path.join(base_dir, 'datasets', 'nesneler', 'train', 'images')}\n")
            elif line.startswith("val:"):
                f.write(f"val: {os.path.join(base_dir, 'datasets', 'nesneler', 'valid', 'images')}\n")
            elif line.startswith("test:"):
                f.write(f"test: {os.path.join(base_dir, 'datasets', 'nesneler', 'test', 'images')}\n")
            else:
                f.write(line)

    model = YOLO("yolov8s.pt")
    model.train(
        data=yaml_path,
        epochs=50, imgsz=640, batch=16, device="0", workers=0,
        project=os.path.join(base_dir, "runs"), name="nesneler_model",
        degrees=20.0, translate=0.2, scale=0.6, shear=5.0,
        perspective=0.001, fliplr=0.5, mosaic=1.0, mixup=0.3,
        copy_paste=0.3, erasing=0.5,
    )
    dest_dir = os.path.join(base_dir, "weights")
    os.makedirs(dest_dir, exist_ok=True)
    save_dir = getattr(model.trainer, "save_dir", "")
    if save_dir:
        src  = os.path.join(save_dir, "weights", "best.pt")
        dest = os.path.join(dest_dir, "nesneler_model.pt")
        if os.path.exists(src):
            shutil.copy2(src, dest)
            print(f"[BASARILI] nesneler_model.pt -> {dest}")

if __name__ == "__main__":
    main()
