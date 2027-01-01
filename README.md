# Closeout Agent

An independent, evidence-first prototype for construction insurance (OCIP/CCIP) closeout. Intended as a narrow forward-deployed engineering deployment hypothesis: resolve exceptions from contractor replies and reports, rather than replace an existing wrap-up administration system.

## Try it

[Public interactive demo](https://closeout-agent-demo.leanmandrill64.chatgpt.site) — synthetic data only, no API key required.

1. Start with C02: Apex Electrical has declared $100,000, but August and October records support only $60,000.
2. Under **Read an unstructured report**, load the valid September report.
3. Extract candidate fields. Inspect each original source quote and confirm the candidate.
4. Accept candidate rows as CSV, then select **Verify evidence**. The $40,000 September report makes the case READY_FOR_REVIEW.
5. Try the wrong-project, incomplete-report and email-only samples. The first is rejected by the policy engine; the others cannot produce a complete candidate CSV.
6. Download the evidence JSON for a verified case; reviewed extraction provenance is included.

The public demo uses a transparent, deterministic labeled-report parser. It does not claim to run an LLM. The local version serves the exact same interface and can use a real OpenAI model for unstructured report text.

## Run locally with optional live LLM

Requirements: Python 3.10+ and Node.js 18+ (tests); no third-party packages.

```sh
python server.py
# Open http://127.0.0.1:8000
```

Without credentials the interface uses the demo parser. To enable live OpenAI extraction, configure `OPENAI_API_KEY` in the local process environment via your own secure secret handling and optionally `OPENAI_MODEL` (defaults to `gpt-4o-mini`); then restart the server. Do not commit or paste secrets into the web UI. The key is never served to the browser. Live calls may incur API charges; ChatGPT subscription access is separate. Use synthetic evidence only. The adapter sends pasted text to OpenAI with `store: false`; this does not imply zero retention. The server is intentionally loopback-only and not a production deployment.

The local mode calls the Responses API with Structured Outputs; every candidate field must quote actual report text. The policy engine still refuses readiness when identity, period, classification, amounts or consistency checks fail. A human confirms candidates before verification. Model failures, invented excerpts, incomplete responses or missing fields do not promote readiness. Exact quotes do not prove semantic correctness or document authenticity; the human reviewer remains responsible. No PDF/OCR, carrier-system or email integration yet.

## Architecture

- `dist/extraction.mjs`: free public parser and source validation / normalization shared with live model workflow.
- `llm.py`: local, optional OpenAI Responses API adapter with structured extraction and source checks.
- `server.py`: loopback-only server for same UI and narrowly scoped model endpoint.
- `dist/engine.mjs`: deterministic policy checks and exact currency arithmetic; independent of model outputs.
- `dist/app.mjs`: review gate, case workflow, evidence audit and value calculator.
- `dist/fixtures.json`: synthetic cases.
- `local-ai/`: earlier standalone Python prototype (not required for V2).

## Test

```sh
node tests/eval.mjs
node tests/extraction.mjs
python -m unittest discover -s tests -p 'test_*.py' -v
```

- 25/25 authored readiness fixture decisions, 0 false-ready among 21 expected non-ready examples; 3 transition checks.
- 11/11 offline parser and extraction-boundary tests.
- 5/5 mocked API adapter tests, including structured request, invented quote, incomplete and refusal handling, and no-key behavior.

These are authored regression tests, **not** an independent benchmark or live model evaluation. No live API request has been made against this project; model quality and end-to-end latency require testing with a configured account and held-out reports.

## Usefulness & validation

Existing wrap-up systems already manage payroll tracking and delinquency reminders. The narrower hypothesis is that an analyst still spends time resolving exceptions that arrive via unstructured email/report text. See [pilot design and competitive boundary](docs/validation.md). No claim is made that Pace lacks the capability, customers want this product or actual savings have been measured.

## Scope

READY_FOR_REVIEW means the implemented reconciliation checks passed, not coverage, insurance audit, premium or final closeout approval. All cases and records are synthetic. No actual customer documents, email delivery, policy changes, document authenticity checks or production access. Not affiliated with Pace or any insurer.

The workflow is informed by the [LAUSD OCIP V Insurance Manual, rev. 1.9, printed pp. 12–14](https://media.edlio.net/cb7654ce/164cd5ba/b6b6c283/cd872193a0534164afeedad2646ca695?_=OCIP+WTW+MANUAL+07.24.26.pdf#page=13). Prototype rules are illustrative, not an implementation of the full programme.
