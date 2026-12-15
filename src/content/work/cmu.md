---
company: Carnegie Mellon · Xu Lab
role: AI Researcher
url: https://xulabs.github.io/
location: Pittsburgh, PA · Remote
start: Oct 2022
end: Aug 2023
order: 2
tags: [Python, PyTorch, Diffusion models, Graph ML, Spatial transcriptomics, HDF5 / Parquet]
---

## The problem

Generative models can look strong on benchmark datasets but behave very differently on real biomedical data, where classes are highly imbalanced, rare examples matter and datasets are large enough that data infrastructure becomes part of the research problem.

## What I built

- Built data pipelines around HDF5 and Parquet for more than **20 GB** of spatial transcriptomics data, reducing the amount of experiment time spent moving and preprocessing data.
- Benchmarked six diffusion and graph-based models for molecular generation and property prediction across multiple datasets and evaluation settings.
- Built repeatable evaluation workflows for comparing molecule validity, diversity and predictive performance under long-tailed and few-shot conditions.

## Results

- Identified failure modes in state-of-the-art molecular generative models under rare-class and long-tailed settings.
- Measured up to **10%** variation in molecule validity and **15%** differences in prediction accuracy across model families.
