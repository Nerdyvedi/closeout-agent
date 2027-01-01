// Pure readiness engine, shared by the hosted browser demo and Node evaluations.
// No network, side effects, model outputs or live insurance systems.
export const RULE_SOURCE="LAUSD OCIP V Insurance Manual, rev. 1.9, printed pp. 12–14";
const fields=["contract_id","project_id","period","class_code","payroll","worker_hours"];
export function parseCSV(text){
  // RFC-4180-style CSV parser, handles quoted commas, escaped quotes, and line breaks.
  const rows=[];let row=[],f="",quoted=false,closed=false,atStart=true;
  for(let i=0;i<text.length;i++){
    const c=text[i];
    if(quoted){if(c==='"'){if(text[i+1]==='"'){f+='"';i++}else{quoted=false;closed=true}}else f+=c;continue}
    if(c===','||c==='\n'||c==='\r'){
      row.push(f);f="";closed=false;atStart=true;
      if(c!==","){if(c==='\r'&&text[i+1]==='\n')i++;rows.push(row);row=[]}continue
    }
    if(closed)throw Error("Unexpected text after closing quote");
    if(c==='"'){if(!atStart)throw Error("Unexpected quote");quoted=true;atStart=false}
    else{f+=c;atStart=false}
  }
  if(quoted)throw Error("Unclosed quote");
  if(row.length||f||closed) {row.push(f);rows.push(row)}
  return rows.filter(r=>!(r.length===1&&r[0]===""))
}
function months(start,end){
  const s=/^(\d{4})-(\d{2})-(\d{2})$/.exec(start||""),e=/^(\d{4})-(\d{2})-(\d{2})$/.exec(end||"");
  const valid=x=>x&&Number(x[2])>=1&&Number(x[2])<=12&&Number(x[3])>=1&&Number(x[3])<=new Date(Date.UTC(Number(x[1]),Number(x[2]),0)).getUTCDate();
  if(!valid(s)||!valid(e)||end<start)throw Error("Invalid contract dates");
  const a=+s[1]*12+(+s[2]-1),b=+e[1]*12+(+e[2]-1);
  if(b-a>120)throw Error("Period exceeds demo limit");
  return Array.from({length:b-a+1},(_,i)=>{const n=a+i;return Math.floor(n/12)+"-"+String(n%12+1).padStart(2,"0")})
}
function cents(s){
  const m=/^\+?(\d+)(?:\.(\d+))?$/.exec(String(s??"").trim());if(!m)throw Error("invalid money");
  let fractional=m[2]||"";if(fractional.slice(2).replace(/0/g,""))throw Error("sub-cent amount");
  const n=BigInt(m[1])*100n+BigInt((fractional+"00").slice(0,2));
  if(n>10000000000000n)throw Error("amount exceeds demo limit");
  return n;
}
function hours(s){
  if(!/^\+?\d+(?:\.\d+)?$/.test(String(s??"").trim()))throw Error("invalid hours");
  let n=Number(s);if(!Number.isFinite(n)||n<0||n>100000000000)throw Error("invalid hours");
  return n
}
const amount=n=>{const sign=n<0n?"-":"";const v=n<0n?-n:n;return sign+String(v/100n)+"."+String(v%100n).padStart(2,"0")};
export function assess(c, additions=[]){
  const issues=[],audit=[],verified=new Map(),contested=new Set();
  const add=(code,severity,detail,evidence=[])=>issues.push({code,severity,detail,evidence,source:["missing_notice","missing_period","missing_class","wrong_project","bad_row","outside_period"].includes(code)?RULE_SOURCE:"Prototype control"});
  let expected=[];try{expected=months(c.start_date,c.completion_date)}catch{add("invalid_dates","review","Contract dates are missing or inconsistent.")}
  if(c.enrollment_status!=="enrolled")add("not_enrolled","review","Enrollment status is not confirmed.");
  if(!c.notice_received)add("missing_notice","request","Obtain recorded Notice of Work Completion.");
  const allowed=new Set(c.approved_codes||[]);if(!allowed.size)add("missing_codes","review","No authoritative classification codes provided.");
  for(const doc of [...(c.documents||[]),...additions]){
    const id=String(doc.id||"unnamed");let rows;
    try{rows=parseCSV(String(doc.csv??"").replace(/^\uFEFF/,""));if(!rows.length||JSON.stringify(rows.shift())!==JSON.stringify(fields)||!rows.length)throw Error("Missing rows or unexpected CSV columns")}
    catch(e){add("invalid_document","review",id+": "+e.message+".",[id]);continue}
    rows.forEach((r,i)=>{
      const loc=id+": record "+(i+2);
      if(r.length!==fields.length){add("bad_row","review","Malformed payroll row.",[loc]);return}
      const [contract,project,period,cls,pay,hrs]=r;
      if(contract!==c.contract_id){add("wrong_contract","review","Document is for another contract.",[loc]);return}
      if(project!==c.project_id){add("wrong_project","review","Document references a different project site.",[loc]);return}
      if(!expected.includes(period)){add("outside_period","review","Report is outside the recorded contract period.",[loc]);return}
      if(!cls){add("missing_class","review","Workers’ compensation classification absent.",[loc]);return}
      if(!allowed.has(cls)){add("unknown_class","review","Classification "+cls+" not in recorded approved codes.",[loc]);return}
      let p,h;try{p=cents(pay);h=hours(hrs)}catch{add("bad_row","review","Invalid payroll amount or worker-hours.",[loc]);return}
      if((p===0n)!==(h===0)){add("inconsistent_zero","review","Zero payroll and worker-hours are inconsistent.",[loc]);return}
      const key=period+"|"+cls;
      if(contested.has(key)){add("conflicting_report","review","Conflicting records remain unresolved.",[loc]);return}
      if(verified.has(key)){const prior=verified.get(key);if(prior.p===p&&prior.h===h){audit.push({action:"Duplicate ignored",detail:period+", class "+cls+" duplicates "+prior.evidence,evidence:loc});return}
      verified.delete(key);contested.add(key);add("conflicting_report","review","Conflicting records for the same period and classification.",[prior.evidence,loc]);return}
      verified.set(key,{period,cls,p,h,evidence:loc});audit.push({action:"Verified row",detail:period+", class "+cls+": $"+amount(p)+", "+h+" hours",evidence:loc});
    })
  }
  const totals=new Map();
  for(const r of verified.values())totals.set(r.period,(totals.get(r.period)||0n)+r.p);
  const missing=expected.filter(p=>!totals.has(p));
  for(const p of missing)add("missing_period","request","Obtain a supported payroll report for "+p+".");
  const total=[...totals.values()].reduce((a,b)=>a+b,0n);let declared=null;
  try{declared=cents(c.declared_final_payroll)}catch{add("missing_final","request","Request a recorded final payroll declaration.")}
  const diff=declared===null?null:declared-total;
  if(diff!==null&&diff!==0n){if(!missing.length)add("total_mismatch","review","Reported payroll does not reconcile to the declared final total.");else audit.push({action:"Unreconciled total",evidence:"Declared final payroll",detail:"Difference is not independent evidence of the missing period."})}
  const status=issues.some(x=>x.severity==="review")?"NEEDS_REVIEW":issues.length?"AWAITING_EVIDENCE":"READY_FOR_REVIEW";
  const periods=expected.map(period=>({period,payroll:totals.has(period)?amount(totals.get(period)):null,rows:[...verified.values()].filter(x=>x.period===period).map(x=>({class_code:x.cls,payroll:amount(x.p),hours:String(x.h),evidence:x.evidence}))}));
  const requests=issues.filter(x=>x.severity==="request").map(x=>x.detail);
  const draft=status==="AWAITING_EVIDENCE"&&requests.length?"Hello "+c.contractor+" team,\n\nWe’re preparing the insurance closeout for "+c.project+" ("+c.contract_id+"). Please provide:\n"+requests.map(x=>"• "+x).join("\n")+"\n\nFor payroll, include the project, contract, period, classification code, payroll and worker-hours.\n\nThank you.":"";
  audit.push({action:"Readiness decision",evidence:"Prototype controls",detail:status});
  return {status,issues,periods,declared_total:declared===null?null:amount(declared),verified_total:amount(total),difference:diff===null?null:amount(diff),audit,draft_request:draft,rule_source:RULE_SOURCE,disclaimer:"Readiness only. No insurance, payment, coverage or audit approval."};
}
// Browser-local, deterministic reply cues are illustrative triage only, never model output.
export function replyCue(message){const m=message.trim();if(!m)return "No reply entered.";
if(/no work|zero payroll|did not work/i.test(m))return "Claims no work. Request programme-approved supporting evidence.";
if(/attach|spreadsheet|csv/i.test(m))return "Mentions an attachment. Check actual CSV evidence; message alone cannot clear the case.";
if(/wrong|incorrect|revised|correction/i.test(m))return "Potential dispute or revision. Compare the actual records; escalate conflicts.";
return "Unclear reply. An administrator should clarify the outstanding information."}
