---
company: Aftershoot
role: Machine Learning Engineer
url: https://aftershoot.com/
location: New Delhi
start: Jan 2023
end: Jun 2023
order: 1
tags: [Computer Vision, AWS SageMaker, ONNX Runtime, TorchScript, Edge deployment]
---

## The problem

Aftershoot helps photographers cull and edit thousands of shots from a single shoot. Culling means sorting the keepers from the blurry, blinking, badly framed ones, and it has to be fast enough to run on a photographer's own machine.

## What I built

- An end-to-end computer vision pipeline that scores image quality: face detection, blur filtering and keypoint estimation, trained and served on AWS SageMaker.
- Optimized models exported with TorchScript and ONNX Runtime, deployed on AWS EC2 and GCP Compute Engine for low-latency culling.
- With the infrastructure team, a path for shipping models to edge devices, backed by S3 for storage, without giving up real-time performance.
- Quantization and architecture changes to the pose estimation model.

## Results

- **25%** faster pipeline throughput.
- **30%** less manual culling effort for photographers.
- **5%** better pose estimation accuracy.
