---
company: Carnegie Mellon · Xu Lab
role: AI Researcher
url: https://xulabs.github.io/
location: Pittsburgh, PA (remote)
start: Oct 2022
end: Aug 2023
order: 2
tags: [Diffusion models, Graph ML, Spatial transcriptomics, HDF5, Parquet]
---

## The problem

Generative models for molecules look great on benchmarks, but it was unclear how well they hold up on real biomedical data: long-tailed distributions, few examples of rare classes, and datasets too large to iterate on comfortably.

## What I built

- Streamlined HDF5/Parquet pipelines for more than 20 GB of spatial transcriptomics data, so experiments stopped waiting on data loading.
- A benchmark of six state-of-the-art diffusion and graph-based models for molecular property generation and prediction, across 3 datasets and 5+ benchmarks.

## Results

- Found where current models fail at generating valid, diverse molecules under long-tailed and few-shot conditions.
- Measured **10%** variability in molecule validity and **15%** differences in prediction accuracy across models.
