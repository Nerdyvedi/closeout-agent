"""Fail-closed, deterministic closeout-readiness checks for synthetic records."""
from __future__ import annotations

import csv
import io
import re
from datetime import date
from decimal import Decimal, InvalidOperation
from collections import defaultdict

FIELDS = ["contract_id", "project_id", "period", "class_code", "payroll", "worker_hours"]
SOURCE = "LAUSD OCIP V Insurance Manual, rev. 1.9 (2026), printed pp. 12–14"
MONEY = Decimal("0.01")


def month_range(start: str, end: str) -> list[str]:
    first = date.fromisoformat(start)
    last = date.fromisoformat(end)
    if last < first:
        raise ValueError("Completion precedes start")
    if (last.year - first.year) * 12 + last.month - first.month > 120:
        raise ValueError("Period exceeds demo limit")
    year, month = first.year, first.month
    result = []
    while (year, month) <= (last.year, last.month):
        result.append(f"{year:04d}-{month:02d}")
        year, month = year + (month == 12), 1 if month == 12 else month + 1
    return result


def decimal_field(raw, *, money=False):
    number = Decimal(str(raw).strip())
    if not number.is_finite() or number < 0 or number > Decimal("100000000000"):
        raise ValueError("Invalid amount or hours")
    if money and number != number.quantize(MONEY):
        raise ValueError("Payroll must have at most two meaningful decimal places")
    return number.quantize(MONEY) if money else number


def money_string(n):
    return f"{n:.2f}"


def assess(case: dict, additions: list[dict] | None = None) -> dict:
    issues, audit, verified = [], [], {}
    contested = set()
    def issue(code, severity, detail, evidence=None):
        issues.append({"code": code, "severity": severity, "detail": detail,
                       "evidence": evidence or [], "source": SOURCE if code in {
                           "missing_notice", "missing_period", "missing_class", "wrong_project",
                           "bad_row", "outside_period"} else "Prototype control (not a stated WTW rule)"})
    try:
        expected = month_range(case["start_date"], case["completion_date"])
    except (ValueError, TypeError):
        expected = []
        issue("invalid_dates", "review", "Contract dates are missing or inconsistent.")
    if case.get("enrollment_status") != "enrolled":
        issue("not_enrolled", "review", "Enrollment status is not confirmed.")
    if not case.get("notice_received"):
        issue("missing_notice", "request", "Obtain recorded Notice of Work Completion.")
    allowed = set(case.get("approved_codes") or [])
    if not allowed:
        issue("missing_codes", "review", "No authoritative classification codes provided.")
    documents = list(case.get("documents", [])) + list(additions or [])
    for doc in documents:
        doc_id = str(doc.get("id", "unnamed"))
        try:
            reader = csv.DictReader(io.StringIO(str(doc.get("csv", "")).lstrip("\ufeff")), strict=True)
            if reader.fieldnames != FIELDS:
                raise ValueError("Unexpected CSV columns")
            rows = list(reader)
            if not rows:
                raise ValueError("Empty payroll document")
        except (ValueError, csv.Error) as err:
            issue("invalid_document", "review", f"{doc_id}: {err}.", [doc_id])
            continue
        for index, row in enumerate(rows, 2):
            location = f"{doc_id}: row {index}"
            if None in row or any(row.get(k) is None for k in FIELDS):
                issue("bad_row", "review", "Incomplete or malformed payroll row.", [location])
                continue
            if row["contract_id"] != case["contract_id"]:
                issue("wrong_contract", "review", "Document is for another contract.", [location])
                continue
            if row["project_id"] != case["project_id"]:
                issue("wrong_project", "review", "Document references a different project site.", [location])
                continue
            period, cls = row["period"], row["class_code"]
            if not re.fullmatch(r"\d{4}-(0[1-9]|1[0-2])", period) or period not in expected:
                issue("outside_period", "review", "Report is outside the recorded contract period.", [location])
                continue
            if not cls:
                issue("missing_class", "review", "Workers' compensation classification code absent.", [location])
                continue
            if cls not in allowed:
                issue("unknown_class", "review", f"Classification {cls} not in recorded approved codes.", [location])
                continue
            try:
                payroll = decimal_field(row["payroll"], money=True)
                hours = decimal_field(row["worker_hours"])
            except (InvalidOperation, ValueError):
                issue("bad_row", "review", "Invalid payroll amount or worker-hours.", [location])
                continue
            if (payroll == 0) != (hours == 0):
                issue("inconsistent_zero", "review", "Zero payroll and worker-hours are inconsistent.", [location])
                continue
            key = (period, cls)
            value = (payroll, hours)
            if key in contested:
                issue("conflicting_report", "review", "Multiple inconsistent records for period/class.", [location])
                continue
            if key in verified:
                prior = verified[key]
                if prior["value"] == value:
                    audit.append({"action": "Duplicate ignored", "evidence": location,
                                  "detail": f"{period}, class {cls}; exact duplicate of {prior['evidence']}"})
                    continue
                contested.add(key)
                verified.pop(key)
                issue("conflicting_report", "review", "Conflicting reports for the same period and classification.",
                      [prior["evidence"], location])
                continue
            verified[key] = {"value": value, "evidence": location}
            audit.append({"action": "Verified row", "evidence": location,
                          "detail": f"{period}, class {cls}: {money_string(payroll)} payroll; {hours} hours"})
    totals = defaultdict(lambda: Decimal("0.00"))
    for (period, _cls), record in verified.items():
        totals[period] += record["value"][0]
    for period in expected:
        if period not in totals:
            issue("missing_period", "request", f"Obtain a supported payroll report for {period}.")
    total = sum(totals.values(), Decimal("0.00"))
    final = None
    try:
        final = decimal_field(case["declared_final_payroll"], money=True)
    except (KeyError, TypeError, ValueError, InvalidOperation):
        issue("missing_final", "request", "Request a recorded final payroll declaration.")
    difference = final - total if final is not None else None
    missing_months = [p for p in expected if p not in totals]
    if difference is not None and difference != 0:
        if not missing_months:
            issue("total_mismatch", "review", "Reported payroll does not reconcile to the declared final total.")
        else:
            audit.append({"action": "Unreconciled total", "evidence": "Declared final payroll",
                          "detail": "Missing period evidence; difference is not evidence of the missing amount."})
    if any(i["severity"] == "review" for i in issues):
        status = "NEEDS_REVIEW"
    elif issues:
        status = "AWAITING_EVIDENCE"
    else:
        status = "READY_FOR_REVIEW"
    periods = [{"period": p, "payroll": money_string(totals[p]) if p in totals else None,
                "rows": [{"class_code": c, "payroll": money_string(r["value"][0]),
                          "hours": str(r["value"][1]), "evidence": r["evidence"]}
                         for (m,c),r in sorted(verified.items()) if m == p]} for p in expected]
    audit.append({"action": "Readiness decision", "evidence": "Prototype controls", "detail": status})
    request = None
    requests = [x["detail"] for x in issues if x["severity"] == "request"]
    if requests and status == "AWAITING_EVIDENCE":
        request = ("Hello " + case["contractor"] + " team,\n\n"
                   "We're preparing the insurance closeout for " + case["project"] +
                   " (" + case["contract_id"] + "). Please provide the following:\n" +
                   "\n".join("- " + s for s in requests) +
                   "\n\nFor payroll, please identify the project, contract, reporting period, classification code, payroll and worker-hours."
                   "\nThank you. This is a draft for administrator review.")
    return {"status":status,"issues":issues,"periods":periods,
            "declared_total": money_string(final) if final is not None else None,
            "verified_total":money_string(total),"difference":money_string(difference) if difference is not None else None,
            "audit":audit,"draft_request":request,"rule_source":SOURCE,
            "disclaimer":"Readiness only; no coverage, audit, payment or policy decision."}
