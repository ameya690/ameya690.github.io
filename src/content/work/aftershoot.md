---
company: Aftershoot
role: Machine Learning Engineer
url: https://aftershoot.com/
location: New Delhi
start: Jan 2023
end: Jun 2023
order: 1
tags: [Python, PyTorch, Flask, AWS SageMaker, ONNX Runtime, TorchScript, AWS / GCP]
---

## The problem

A single photoshoot can leave a photographer with thousands of nearly identical images. Aftershoot automatically finds the sharp, well-composed shots and filters out blurry images, closed eyes and bad poses.

The challenge was not just building accurate vision models. They had to run fast enough for photographers to use them as part of an everyday desktop workflow.

## What I built

- Built computer vision pipelines for face detection, blur filtering, body segmentation and pose estimation to score and rank image quality.
- Exposed ML inference through production APIs, keeping model execution separate from the rest of the application so models could be updated independently.
- Optimized and exported models with TorchScript and ONNX Runtime for lower-latency inference across AWS, GCP and edge environments.
- Worked with the infrastructure team on the model delivery path for edge devices, including model storage and distribution through S3.
- Improved pose-estimation models through architecture changes and quantization while reducing the compute required for inference.

## Results

- **25%** faster image-processing throughput.
- **30%** less manual culling work for photographers.
- Improved pose-estimation accuracy while making models cheaper to run.
