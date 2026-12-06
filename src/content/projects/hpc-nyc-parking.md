---
title: HPC for NYC Parking Data
summary: Parallel analysis of a 21 GB NYC parking violations dataset with MPI and OpenMP.
year: 2024
status: archived
tags: [MPI, OpenMP, C++, Python, Flask]
order: 8
---

- Processed a 21 GB NYC parking violation dataset (10M+ rows, 43 columns), cutting total execution time by 60% with parallel processing using OpenMPI and MPI.
- Added logging, debugging and performance benchmarking for the distributed runs, finding optimal performance at 4 concurrent processes.
