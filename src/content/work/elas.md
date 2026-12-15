---
company: elas
role: Software Engineer
url: https://elasapp.com/
location: San Francisco, CA
start: Feb 2026
end: Present
order: 0
tags: [Go, TypeScript / React, PostgreSQL, LLM agents, MCP, RAG / Knowledge Graphs, Langfuse]
---

## The problem

elas is an agentic operations platform for construction companies, bringing sales, finance, operations, HR and analytics into one system. Its AI assistant, Artie, sits across all of it: answering questions, working with uploaded documents, generating analytics and taking actions against live business data.

Building that reliably means more than calling an LLM. The system has to connect models to real product workflows, respect tenant and user permissions, stream results quickly, and make every agent action observable and debuggable.

## What I built

- **Agent infrastructure.** Built parts of the multi-tenant orchestration layer behind Artie, separating routing, retrieval, scoring, execution and persistence so new agents and workflows could be added without rebuilding the system around them.
- **AI-generated analytics.** Built a natural-language-to-dashboard workflow using Go, PostgreSQL, React and Apache Superset. Users can turn prompts and uploaded files into validated chart specifications and embedded dashboards.
- **Document intelligence.** Built pipelines for turning messy invoices and voucher packets into structured business data, including quantities, prices, SKUs, taxes, discounts, deposits and GL coding. Added multi-file processing and concurrent extraction for larger uploads.
- **Agent tools and integrations.** Built MCP tools and backend APIs that let Artie work with operational systems such as invoices, spend and timesheets while preserving authentication, authorization and the permissions of the user making the request.
- **Retrieval and recommendations.** Worked on a hybrid retrieval layer combining vector search, knowledge graphs and tenant-specific configuration to ground agent responses in company and industry context.
- **Proactive monitoring.** Built anomaly detection workflows that surface unusual business activity—such as missing timesheets, unexpected vendor behavior or deviations from team patterns—before someone has to ask.
- **Production reliability.** Added Langfuse tracing, prompt and cache instrumentation, streaming/session handling and end-to-end evaluation to understand latency, failures and agent behavior in production.
