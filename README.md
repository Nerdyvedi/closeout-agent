# Closeout Agent

An independent prototype for construction project insurance closeout. It turns fragmented subcontractor payroll evidence into a reviewable exception queue.

## Problem

A closeout analyst must reconcile a subcontractor's declared payroll with documentation covering the correct project, entity, coverage period, and classification. Email replies and aggregate totals alone are not evidence that the file is complete. Missing records and conflicting documents can lead to repeated follow-ups and premature closeout.

## Try the demo

The [interactive demo](https://closeout-agent-demo.leanmandrill64.chatgpt.site) uses entirely synthetic data.

1. Open the "Missing September payroll" case. Apex Electrical declared $100,000, but only $60,000 is supported by August and October evidence.
2. Load the sample reply and CSV, then verify the evidence. The correct $40,000 September record moves the case to READY_FOR_REVIEW.
3. Try the wrong-project and conflicting-evidence cases. They remain blocked.
4. Download the evidence audit and inspect the reason codes.

READY_FOR_REVIEW means the narrow reconciliation checks passed. It does not mean insurance coverage, premium, or final closeout has been approved.

## Run locally

Requirements: Node.js 18+ and Python 3.10+ (for the static HTTP server and optional local backend).

```sh
python -m http.server 8000 --directory dist
# Open http://localhost:8000
node tests/eval.mjs
```

The static demo is dependency-free; the input CSV remains in the browser. Do not enter real client information.

## Design

- `dist/engine.mjs`: deterministic evidence validation and reconciliation, with exact currency arithmetic.
- `dist/app.mjs`: browser-local workflow, evidence ingestion, follow-up drafts, audit output.
- `dist/fixtures.json`: fully synthetic cases and expected outcomes.
- `tests/eval.mjs`: regression suite; writes the evaluation artifact.
- `local-ai/`: standalone Python prototype, with an optional OpenAI Responses API adapter for interpreting reply intent. Model output is advisory and cannot authorize a status change.

## Evaluation

The authored synthetic regression suite currently passes 25/25 checks, with zero false READY_FOR_REVIEW outcomes across 21 expected non-ready cases. This is a narrow test of the implemented policy, not an independently collected benchmark, an LLM accuracy claim, or a production safety guarantee.

## Deployment boundaries

The public demo uses deterministic rules and heuristic reply triage, not a hosted LLM. It does not connect to carrier systems, send emails, extract real PDF documents, issue policies, or close accounts. The optional local AI adapter requires the operator's own API credentials and has not been validated against a live model in this project.

This prototype is not affiliated with Pace or an insurer. All cases, organizations, identifiers, and payroll records in the demo are synthetic. The business-value calculator is illustrative, not a measured customer ROI.

## Underlying workflow reference

The evidence checklist is informed by the [LAUSD OCIP V Insurance Manual, rev. 1.9, printed pp. 12–14](https://media.edlio.net/cb7654ce/164cd5ba/b6b6c283/cd872193a0534164afeedad2646ca695?_=OCIP+WTW+MANUAL+07.24.26.pdf#page=13). The rules in this prototype are an interpretation for a synthetic contract, not a full implementation of a real programme.
