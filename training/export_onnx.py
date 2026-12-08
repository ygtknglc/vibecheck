"""Converts the fine-tuned model to a quantized ONNX model in the layout Transformers.js loads.

Writes models/ygtknglc/vibecheck-e5-small/{config.json, tokenizer files, onnx/model_quantized.onnx}.
server/engine/embedder.ts loads that folder first and falls back to the base model when it is missing.

Usage: python training/export_onnx.py [--model training/output/vibecheck-e5-small] [--push-to-hub]
"""
from __future__ import annotations

import argparse
import shutil
from pathlib import Path

from optimum.onnxruntime import ORTModelForFeatureExtraction, ORTQuantizer
from optimum.onnxruntime.configuration import AutoQuantizationConfig
from transformers import AutoTokenizer

ROOT = Path(__file__).resolve().parent
NAME = "ygtknglc/vibecheck-e5-small"


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--model", default=str(ROOT / "output" / "vibecheck-e5-small"))
    parser.add_argument("--target", default=str(ROOT.parent / "models" / NAME))
    parser.add_argument("--push-to-hub", action="store_true", help=f"also upload to huggingface.co/{NAME}")
    args = parser.parse_args()

    target = Path(args.target)
    work = ROOT / "output" / "onnx"
    shutil.rmtree(work, ignore_errors=True)
    # The sentence-transformers folder keeps the transformer weights at its root, so it loads directly.
    model = ORTModelForFeatureExtraction.from_pretrained(args.model, export=True)
    model.save_pretrained(work)
    AutoTokenizer.from_pretrained(args.model).save_pretrained(work)

    # 8-bit dynamic quantization: about a quarter of the size, same "q8" dtype the server asks for.
    quantizer = ORTQuantizer.from_pretrained(work)
    quantizer.quantize(save_dir=work / "quantized", quantization_config=AutoQuantizationConfig.avx2(is_static=False))

    (target / "onnx").mkdir(parents=True, exist_ok=True)
    for file in work.iterdir():
        if file.is_file() and file.suffix != ".onnx":
            shutil.copy(file, target / file.name)
    shutil.copy(work / "model.onnx", target / "onnx" / "model.onnx")
    shutil.copy(work / "quantized" / "model_quantized.onnx", target / "onnx" / "model_quantized.onnx")
    print(f"ONNX model written to {target}")

    if args.push_to_hub:
        from huggingface_hub import HfApi
        HfApi().upload_folder(folder_path=str(target), repo_id=NAME, repo_type="model")
        print(f"uploaded to https://huggingface.co/{NAME}")


if __name__ == "__main__":
    main()
