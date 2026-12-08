"""Loads the pre-trained Mapillary Vistas segmentation model once and runs it.

CPU-only. No training — weights come from Hugging Face on first run.
"""
import torch
from transformers import AutoImageProcessor, Mask2FormerForUniversalSegmentation

MODEL_ID = "facebook/mask2former-swin-large-mapillary-vistas-semantic"


def load_model():
    processor = AutoImageProcessor.from_pretrained(MODEL_ID)
    model = Mask2FormerForUniversalSegmentation.from_pretrained(MODEL_ID)
    model.eval()
    return processor, model


def segment(image, processor, model):
    """image: PIL.Image (RGB) -> np.ndarray[H, W] of class ids at the image's
    original resolution."""
    inputs = processor(images=image, return_tensors="pt")
    with torch.no_grad():
        outputs = model(**inputs)
    result = processor.post_process_semantic_segmentation(
        outputs, target_sizes=[image.size[::-1]]
    )[0]
    return result.numpy()
