---
company: ELAS
role: Software Engineer (AI)
url: https://elasapp.com/
location: San Francisco, CA
start: Aug 2026
end: Present
order: 0
tags: [LLM agents, MCP, Vision extraction, Anomaly detection, Langfuse, TypeScript]
---

## The problem

ELAS is an agentic operations platform for the construction industry: sales and CRM, operations, accounts payable, HR and payroll in one place. Its AI assistant, Artie, answers questions and takes actions across all of it, so it has to read messy real-world documents, stay inside each person's permissions, and be checkable when it gets something wrong.

## What I built

- **Invoice and voucher reading.** A vision pipeline that turns uploaded invoice and voucher packets into line items: quantity, unit, unit price, SKU, tax, discounts and deposits, plus each voucher's GL coding. Multi-file uploads, concurrent extraction, and render settings tuned so the money columns survive.
- **Proactive anomaly detection.** A system that watches the business for things worth a look without being asked: a person far off their team's pattern, a vendor that stopped invoicing, a timesheet that was never filed. It started as plain rules and moved to a versioned planner model, with an Anomaly Monitoring screen, a sensitivity dial and a read API for the data pipeline.
- **Tools for the agent.** MCP tools and APIs that let Artie read invoice lines and spend by location, and enter timesheets in bulk under the same rules as the weekly grid (closed weeks, daily caps, the company's clock), each scoped to what the caller can see.
- **Observability.** Langfuse tracing for every agent turn, and measurements of prompt-cache hits and time to first word.
