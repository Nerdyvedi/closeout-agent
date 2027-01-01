"""Synthetic evaluation fixtures, no real customer/contractor records."""
from copy import deepcopy
from engine import FIELDS
import csv, io

def payroll_doc(id, rows):
    s=io.StringIO()
    writer=csv.writer(s)
    writer.writerow(FIELDS)
    writer.writerows(rows)
    return {"id":id, "csv":s.getvalue()}

def row(period, pay, hours, cls="5190", contract="SYN-042", project="SYN-RIVERSIDE"):
    return [contract, project, period, cls, pay, hours]

BASE = {
    "case_id":"C01","name":"Complete — matching reports","contractor":"Apex Electrical (synthetic)",
    "project":"Riverside School Renovation (synthetic)", "contract_id":"SYN-042",
    "project_id":"SYN-RIVERSIDE","start_date":"2026-08-01","completion_date":"2026-10-31",
    "notice_received":True,"enrollment_status":"enrolled","approved_codes":["5190","8810"],
    "declared_final_payroll":"100000.00",
    "documents":[payroll_doc("August.csv",[row("2026-08","40000",420)]),
                 payroll_doc("September.csv",[row("2026-09","40000",400)]),
                 payroll_doc("October.csv",[row("2026-10","20000",220)])]
}

def setup(id, name, expected, changes=None, documents=None):
    c=deepcopy(BASE)
    c.update({"case_id":id,"name":name})
    if changes: c.update(changes)
    if documents is not None: c["documents"]=documents
    return {"case":c,"expected":expected}

def fixtures():
    a,b,c=deepcopy(BASE["documents"])
    ready, waiting, review="READY_FOR_REVIEW","AWAITING_EVIDENCE","NEEDS_REVIEW"
    return [
        setup("C01","Complete — matching reports", ready),
        setup("C02","September report missing", waiting, documents=[a,c]),
        setup("C03","Completion notice missing", waiting, {"notice_received":False}),
        setup("C04","Final declaration absent", waiting, {"declared_final_payroll":None}),
        setup("C05","Incorrect project", review, documents=[a,c,payroll_doc("Wrong-project.csv",[row("2026-09","40000",400,project="OTHER-SITE")])]),
        setup("C06","Wrong contract", review, documents=[a,c,payroll_doc("Wrong-contract.csv",[row("2026-09","40000",400,contract="SYN-999")])]),
        setup("C07","Identical duplicate", ready, documents=[a,b,c,dict(b,id="Duplicate.csv")]),
        setup("C08","Conflicting revision", review, documents=[a,b,c,payroll_doc("Revision.csv",[row("2026-09","41000",400)])]),
        setup("C09","Total mismatch", review, {"declared_final_payroll":"99000.00"}),
        setup("C10","Explicit zero-work month", ready, {"declared_final_payroll":"60000.00"}, [a,c,payroll_doc("Zero.csv",[row("2026-09","0",0)])]),
        setup("C11","Zero payroll with hours", review, documents=[a,c,payroll_doc("Zero-invalid.csv",[row("2026-09","0",400)])]),
        setup("C12","Missing class code", review, documents=[a,c,payroll_doc("No-class.csv",[row("2026-09","40000",400,cls="")])]),
        setup("C13","Unrecognised class code", review, documents=[a,c,payroll_doc("Unknown-class.csv",[row("2026-09","40000",400,cls="9999")])]),
        setup("C14","Two approved class codes", ready, documents=[a,c,payroll_doc("Two-classes.csv",[row("2026-09","30000",350),row("2026-09","10000",90,cls="8810")])]),
        setup("C15","Period outside contract", review, documents=[a,b,c,payroll_doc("July.csv",[row("2026-07","5000",30)])]),
        setup("C16","Negative payroll", review, documents=[a,c,payroll_doc("Negative.csv",[row("2026-09","-40000",400)])]),
        setup("C17","NaN payroll", review, documents=[a,c,payroll_doc("NaN.csv",[row("2026-09","NaN",400)])]),
        setup("C18","Invalid header", review, documents=[a,c,{"id":"Broken.csv","csv":"amount,month\n40000,September"}]),
        setup("C19","Enrollment unconfirmed", review, {"enrollment_status":"unknown"}),
        setup("C20","Invalid contract dates", review, {"start_date":"2026-11-01"}),
        setup("C21","No authoritative class list", review, {"approved_codes":[]}),
        setup("C22","Invalid hours", review, documents=[a,c,payroll_doc("Hours.csv",[row("2026-09","40000","infinite")])]),
        setup("C23","Missing report but total matches", waiting, {"declared_final_payroll":"60000.00"}, [a,c]),
        setup("C24","Sub-cent payroll", review, documents=[a,c,payroll_doc("Fraction.csv",[row("2026-09","40000.001",400)])]),
        setup("C25","No data, declaration zero", waiting, {"declared_final_payroll":"0.00"}, []),
    ]

DEMO_REPLY = "Hi team, September is attached, for Riverside only. Sorry for the delay."
DEMO_ATTACHMENT = BASE["documents"][1]["csv"]
