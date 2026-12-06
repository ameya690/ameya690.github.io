---
title: Litmus
summary: Finds possible vulnerabilities and proves each one by exploiting it in a sandbox.
year: 2026
status: hackathon
tags: [Security, AI agents, Semgrep, Python]
links:
  repo: https://github.com/ameya690/litmus-cyberdefence-hack
order: 1
---

Litmus doesn't flag vulnerabilities: it proves them by exploiting them.

It finds candidate vulnerabilities with Semgrep, then has an AI agent try to exploit each one live in a sandbox, where a trusted oracle checks for a randomly planted secret. A finding is only stamped **proven** if it was actually exploited. The proof is checked by code, not by an LLM, so it can't be guessed or hallucinated.

Inspired by the Antiproof paper.

*TODO: what you learned, and how it did at the hackathon.*
