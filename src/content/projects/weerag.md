---
title: weeRAG
summary: Small, readable implementations of the building blocks behind LLMs and RAG pipelines.
year: 2025
status: ongoing
tags: [RAG, LLMs, Retrieval, Python]
links:
  repo: https://github.com/ameya690/weeRAG
order: 3
---

Every component lives in a single file with minimal dependencies. The goal isn't a framework. It's a codebase you can read end to end in an afternoon and understand what each piece does, why it exists and where the trade-offs are.

The retrieval stack builds up in stages, each a separate file: a BM25 lexical baseline, dense retrieval over embeddings (top-k, MMR), cross-encoder reranking, and the transformer, attention and quantization pieces underneath.
