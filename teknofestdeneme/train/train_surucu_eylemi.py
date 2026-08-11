"""
Surucu Eylemi (Davranis) Tespit Modeli Egitimi (surucu_eylemi_model.pt)
Veri seti: datasets/surucu_eylemi/  (YOLO detection formati)
Siniflar : arkaya_bakma, esneme, etrafa_bakinma, sigara_icme, su_icme, telefonla_konusma
"""
import os, shutil
from ultralytics import YOLO

def main():
    base_dir  = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    yaml_path = os.path.join(base_dir, "datasets", "surucu_eylemi", "data.yaml")

    if not os.path.exists(yaml_path):
        print(f"[HATA] data.yaml bulunamadi: {yaml_path}")
        return

    with open(yaml_path, "r", encoding="utf-8") as f:
        lines = f.readlines()
    with open(yaml_path, "w", encoding="utf-8") as f:
        for line in lines:
            if line.startswith("train:"):
                f.write(f"train: {os.path.join(base_dir, 'datasets', 'surucu_eylemi', 'train', 'images')}\n")
            elif line.startswith("val:"):
                f.write(f"val: {os.path.join(base_dir, 'datasets', 'surucu_eylemi', 'valid', 'images')}\n")
            elif line.startswith("test:"):
                f.write(f"test: {os.path.join(base_dir, 'datasets', 'surucu_eylemi', 'test', 'images')}\n")
            else:
                f.write(line)

    model = YOLO("yolov8s.pt")
    model.train(
        data=yaml_path,
        epochs=50, imgsz=640, batch=16, device="0", workers=0,
        project=os.path.join(base_dir, "runs"), name="surucu_eylemi_model",
    )
    dest_dir = os.path.join(base_dir, "weights")
    os.makedirs(dest_dir, exist_ok=True)
    save_dir = getattr(model.trainer, "save_dir", "")
    if save_dir:
        src  = os.path.join(save_dir, "weights", "best.pt")
        dest = os.path.join(dest_dir, "surucu_eylemi_model.pt")
        if os.path.exists(src):
            shutil.copy2(src, dest)
            print(f"[BASARILI] surucu_eylemi_model.pt -> {dest}")

if __name__ == "__main__":
    main()
