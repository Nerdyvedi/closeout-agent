# Deployment hypothesis: off-portal closeout exceptions

## What already exists

- [Maryland Transit Administration OCIP manual, portal instructions p. 60](https://s3.amazonaws.com/mta-website-staging/mta-website-staging/files/Procurement/MTA-OCIP-Manual.pdf#page=63): the portal already blocks closeout if monthly payroll reports are missing. That is not a novel capability.
- [Vertafore Wrap-Up](https://www.vertafore.com/products/vertafore-wrap-up): an OCIP/CCIP administration platform already stores contract-related documents and automates delinquent payroll notifications.
- [Pace product overview](https://withpace.com/overview) and [Pace multimodal agent launch](https://withpace.com/news/product-launch): SOP-based document intelligence, communications, system interaction and human review are established platform capabilities. This is a potential workflow deployment, not a known missing Pace feature.

## Niche target

A construction risk broker or wrap-up administrator with a system of record for managing contractor enrollment and payroll. The suspected gap is off-portal exception resolution: contractors reply with inconsistent file formats, wrong project references, partial records or competing corrections. An analyst must interpret the report, link each candidate field to evidence, and reconcile the discrepancy before submitting a case for review.

**Unknowns:** How many replies are actually off-portal? How much time is spent resolving them? Can the existing system already parse them? Is the process too infrequent to warrant automation?

## One 20-minute customer conversation

Find a wrap-up/OCIP administrator or construction risk broker, ideally through a Wharton contact.

1. Walk me through the last contractor closeout that required extra work. What made it an exception?
2. How do payroll records arrive? What fraction of cases require an email, spreadsheet or other report outside the portal?
3. Which steps are already automated by your existing software or BPO? Where do staff still copy, interpret or chase information?
4. Over the last month, how many cases required this work? How much handling time and how many follow-ups did they require?
5. What would make an extracted row trustworthy enough to review? What errors would create material rework?
6. Show the synthetic demo. Would you use the output inside the current system of record? What is the missing step?

Do not request confidential records. Ask for sanitized examples or synthetic variants they can label.

## Small pilot / go-no-go

Collect 20–50 independently labelled synthetic or authorized de-identified exceptions (including wrong-project, missing class, multiple records, duplicates, revised totals, zero work, and false-positive email assertions). A human independently reconciles each. Randomize manual vs model-assisted review using the same inputs and workflow.

Track:
- Median and p90 analyst handling minutes, including verifying the model's candidates.
- Exact field accuracy and source-quote correctness against ground truth.
- Valid candidate coverage (including whether any real rows were omitted).
- False-ready decisions (critical failure: investigate before pilot expansion).
- Manual correction burden, number of follow-ups, review first-pass rate.
- Model latency and attributable API cost.

Proceed only if the analyst confirms a material repeatable off-portal workload and the assisted process saves meaningful net review time without unacceptable errors. If the existing portal already solves the workflow, stop or move to a better-defined exception type.

Illustrative value calculator: 500 cases/month × 22 minutes saved × 12 / 60 = 2,200 hours/year; at $40/hour, $88,000/year gross capacity. All inputs are hypothetical. Do not promise savings, revenue or staffing reductions.

## Model evaluation

The public demo validates the separation between extraction, analyst confirmation and policy checks. The local OpenAI adapter is implemented but only tested with mocked provider responses. When a key is configured, use a held-out set of text reports and measure the model separately from the rule engine. No production claim based on the current authored fixtures.
