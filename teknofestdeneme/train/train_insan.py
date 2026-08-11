"""
Insan (Yolcu/Sofor) Tespit Modeli Egitimi (insan_model.pt)
Veri seti: datasets/insan/  (YOLO detection formati)
"""
import os, shutil, yaml
from ultralytics import YOLO

def update_yaml_paths(yaml_path, dataset_dir):
    with open(yaml_path, "r", encoding="utf-8") as f:
        data = yaml.safe_load(f)
    data["train"] = os.path.join(dataset_dir, "train", "images").replace("\\", "/")
    data["val"]   = os.path.join(dataset_dir, "valid", "images").replace("\\", "/")
    if "test" in data:
        data["test"] = os.path.join(dataset_dir, "test", "images").replace("\\", "/")
    with open(yaml_path, "w", encoding="utf-8") as f:
        yaml.dump(data, f, sort_keys=False)
    print(f"[BILGI] {yaml_path} mutlak yollarla guncellendi.")

def main():
    base_dir    = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    dataset_dir = os.path.join(base_dir, "datasets", "insan")
    yaml_path   = os.path.join(dataset_dir, "data.yaml")

    if not os.path.exists(dataset_dir):
        print(f"[HATA] Veri seti klasoru bulunamadi: {dataset_dir}")
        return
    update_yaml_paths(yaml_path, dataset_dir)

    model = YOLO("yolov8s.pt")
    model.train(
        data=yaml_path,
        epochs=30, imgsz=512, batch=16, device="0", workers=2,
        project=os.path.join(base_dir, "runs"), name="insan_model",
    )
    dest_dir  = os.path.join(base_dir, "weights")
    os.makedirs(dest_dir, exist_ok=True)
    save_dir = model.trainer.save_dir
    src  = os.path.join(save_dir, "weights", "best.pt")
    dest = os.path.join(dest_dir, "insan_model.pt")
    if os.path.exists(src):
        shutil.copy(src, dest)
        print(f"[BASARILI] insan_model.pt -> {dest}")
    else:
        print(f"[HATA] best.pt bulunamadi: {src}")

if __name__ == "__main__":
    main()
