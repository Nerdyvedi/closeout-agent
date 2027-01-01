"""Evaluate readiness against authored expected outcomes; this is not a model benchmark."""
import json
from collections import Counter
from engine import assess
from fixtures import fixtures, DEMO_ATTACHMENT

def run():
    rows=[]
    for item in fixtures():
        result=assess(item["case"])
        rows.append({"case":item["case"]["case_id"],"scenario":item["case"]["name"],
                     "expected":item["expected"],"actual":result["status"],
                     "correct":result["status"]==item["expected"],
                     "issues":[i["code"] for i in result["issues"]]})
    # Demonstrate transition and reject a mere textual assertion.
    missing=fixtures()[1]["case"]
    assert assess(missing)["status"]=="AWAITING_EVIDENCE"
    assert assess(missing,[{"id":"September-reply.csv","csv":DEMO_ATTACHMENT}])["status"]=="READY_FOR_REVIEW"
    invalid=assess(missing,[{"id":"Assertion.txt","csv":"I confirm the payroll was 40000."}])
    assert invalid["status"]!="READY_FOR_REVIEW"
    n=len(rows)
    report={"total":n,"passed":sum(x["correct"] for x in rows),
            "false_ready":sum(x["actual"]=="READY_FOR_REVIEW" and x["expected"]!="READY_FOR_REVIEW" for x in rows),
            "expected_categories":dict(Counter(r["expected"] for r in rows)),
            "transition_checks":3,"results":rows,
            "scope":"Synthetic deterministic readiness rules only. No LLM, PDFs, live integrations, actual customer data or human benchmark."}
    print(json.dumps(report,indent=2))
    return report

if __name__=="__main__":
    if (r:=run())["passed"]!=r["total"] or r["false_ready"]:
        raise SystemExit(1)
