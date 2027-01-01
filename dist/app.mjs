import {assess,replyCue} from "./engine.mjs";
import {SAMPLES,demoExtract,reviewExtraction} from "./extraction.mjs";
const $=id=>document.getElementById(id);
const el=(tag,text,cls)=>{const n=document.createElement(tag);n.textContent=text??"";if(cls)n.className=cls;return n};
const formatter=new Intl.NumberFormat("en-US",{style:"currency",currency:"USD",minimumFractionDigits:0,maximumFractionDigits:2});
const fmt=n=>n==null?"—":formatter.format(Number(n));
let data,current,result;
let liveAI=false,model=null,proposal=null,accepted=null,verifiedExtraction=null,extractionVersion=0;
const statuses={READY_FOR_REVIEW:["Ready for review","ready"],AWAITING_EVIDENCE:["Awaiting evidence","wait"],NEEDS_REVIEW:["Needs review","review"]};
function render(r){
  result=r;$("contractor").textContent=current.contractor;$("project").textContent=current.project+" · "+current.contract_id;
  $("status").textContent=statuses[r.status][0];$("status").className="badge "+statuses[r.status][1];
  for(const [id,val] of [["declared",r.declared_total],["verified",r.verified_total],["difference",r.difference]])$(id).textContent=fmt(val);
  $("difference").className=r.difference===null||Number(r.difference)!==0?"warm":"positive";
  const supported=r.periods.filter(x=>x.payroll!==null).length,pct=r.periods.length?100*supported/r.periods.length:0;
  $("progressFill").style.width=pct+"%";$("progressFill").parentElement.setAttribute("aria-valuenow",String(Math.round(pct)));
  $("progressLabel").textContent=supported+" of "+r.periods.length+" reporting months supported.";
  $("monthCount").textContent=r.periods.length+" months";$("periods").replaceChildren();
  for(const p of r.periods){const tr=el("tr");tr.append(el("td",p.period),el("td",fmt(p.payroll),"money"));const info=el("td",p.rows.length?"":"Missing or unresolved","evidence-row");for(const row of p.rows)info.append(el("div",row.evidence+" · class "+row.class_code));tr.append(info);$("periods").append(tr)}
  $("exceptionCount").textContent=r.issues.length+" open";$("issues").replaceChildren();if(!r.issues.length)$("issues").append(el("p","All configured evidence checks pass. Submit to an authorised administrator for review.","good"));
  for(const i of r.issues){const box=el("div",i.detail,"issue "+(i.severity==="review"?"review":""));box.append(el("small",i.source+(i.evidence.length?" · "+i.evidence.join(", "):"")));$("issues").append(box)}
  $("request-box").hidden=!r.draft_request;$("request").textContent=r.draft_request;
  $("audit").replaceChildren();for(const a of r.audit){const item=el("div","","audit"),body=el("div");item.append(el("span","","dot"));body.append(el("strong",a.action),el("small",a.detail+" · "+a.evidence));item.append(body);$("audit").append(item)}
}
function verify(showFeedback=false){try{$("verifyFeedback").hidden=true;$("error").hidden=true;const csv=$("attachment").value;if(csv.length>100000)throw Error("CSV exceeds the demo limit.");render(assess(current,csv.trim()?[{id:accepted&&accepted.csv===csv?"Reviewed-report.csv":"Reply-attachment.csv",csv}]:[]));verifiedExtraction=accepted&&accepted.csv===csv?{mode:accepted.sourceMode,model:accepted.model,reviewed:true,rows:accepted.review.rows}:null;if(showFeedback){$("verifyFeedback").textContent=statuses[result.status][0]+" · "+fmt(result.verified_total)+" supported · "+fmt(result.difference)+" unreconciled. "+(result.issues.length?result.issues[0].detail:"Send to an authorized administrator for review.");$("verifyFeedback").hidden=false}}catch(e){$("error").textContent=e.message;$("error").hidden=false}}
function invalidateExtraction({dropAccepted=true}={}){
 extractionVersion++;proposal=null;$("extractionResult").hidden=true;$("approval").hidden=true;$("reviewed").checked=false;$("accept").disabled=true;
 if(dropAccepted&&accepted){if($("attachment").value===accepted.csv)$("attachment").value="";accepted=null;verify()}
}
function clear(){invalidateExtraction();$("reply").value="";$("documentText").value="";$("attachment").value="";$("advice").hidden=true;verify()}
function loadReport(){clear();const sample=SAMPLES[$("reportScenario").value];$("reply").value=sample.reply;$("documentText").value=sample.document}
async function statusAI(){
 // Static public hosting has no API; do not call nonexistent API endpoints.
 if(!["localhost","127.0.0.1"].includes(location.hostname))return;
 try{const response=await fetch("./api/ai/status",{cache:"no-store"});if(!response.ok)return;const info=await response.json();if(info.live===true){liveAI=true;model=info.model;
 $("aiMode").textContent="Live model · "+model;$("aiHelp").textContent="Live OpenAI extraction sends the synthetic reply and report text to the API. No real customer data. Each candidate requires reviewer confirmation.";
 }}catch{}
}
function showExtraction(review,sourceMode){
 const target=$("extractionResult");target.replaceChildren();target.hidden=false;
 target.append(el("p",sourceMode==="live"?"Live model proposal · "+model:"Deterministic demo proposal · not model output","proposal-label"));
 target.append(el("p","Reply intent: "+review.intent.replaceAll("_"," "),"secondary"));
 if(review.replyQuote)target.append(el("blockquote",review.replyQuote,"quote"));
 for(const warning of review.warnings)target.append(el("p",warning,"warm"));
 if(!review.rows.length)target.append(el("p","No candidate payroll rows. You need a supporting report.","warm"));
 for(const [n,row] of review.rows.entries()){
  const group=el("div","","candidate");group.append(el("strong","Candidate "+(n+1)+" · "+(row.valid?"source fields present":"not usable")));
  for(const f of row.checks){const line=el("div","","candidate-field");const detail=el("div");detail.append(el("span",f.label,"secondary"),el("strong",f.valid?f.value:"Missing or unsupported",f.valid?"":"warm"));line.append(detail);if(f.quote)line.append(el("q",f.quote,"source-quote"));group.append(line)}
  if(row.issue)group.append(el("p",row.issue,"warm"));
  target.append(group)
 }
 if(review.valid){target.append(el("p","Candidate values are not verified. Confirm against the report, then run the deterministic case checks.","secondary"));$("approval").hidden=false}
 else target.append(el("p","No candidate can be accepted until the required fields have source support.","warm"));
}
async function extractReport(){
 invalidateExtraction();const version=extractionVersion;const reply=$("reply").value,document=$("documentText").value;
 const target=$("extractionResult");target.textContent="Extracting candidate fields…";target.hidden=false;
 if(reply.length>5000||document.length>20000||!(reply.trim()||document.trim())){target.textContent="Provide a synthetic reply or report within the limits (5,000 and 20,000 characters).";return}
 $("extract").disabled=true;
 try{
  let raw,sourceMode="demo";
  if(liveAI){const response=await fetch("./api/ai/extract",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({reply,document})});const payload=await response.json();if(!response.ok||payload.mode!=="live")throw Error(payload.error||"Live extraction unavailable");raw=payload.extraction;sourceMode="live"}
  else raw=demoExtract(reply,document);
  if(version!==extractionVersion)return;
  const review=reviewExtraction(raw,reply,document);
  proposal={review,sourceMode,reply,document,model:sourceMode==="live"?model:null};showExtraction(review,sourceMode)
 }catch(e){if(version===extractionVersion){target.textContent="Extraction stopped: "+e.message;target.hidden=false}}
 finally{$("extract").disabled=false}
}
function acceptCandidate(){$("verifyFeedback").hidden=true;
 if(!proposal?.review.valid||!$("reviewed").checked||proposal.reply!==$("reply").value||proposal.document!==$("documentText").value)return;
 accepted={...proposal,csv:proposal.review.csv};$("attachment").value=accepted.csv;verifiedExtraction=null;render(assess(current));
 $("approval").hidden=true;$("extractionResult").append(el("p","Candidate copied to CSV. Click Verify evidence to reconcile the case.","good"));
 // No invocation of assess here: acceptance is distinct from reconciliation.
}

function select(){current=data.fixtures.find(x=>x.case.case_id===$("cases").value).case;$("sample").disabled=current.case_id!=="C02";clear()}
function calc(){const n=Number($("n").value),m=Number($("minutes").value),c=Number($("cost").value),h=n*m*12/60;$("nOut").textContent=n.toLocaleString();$("mOut").textContent=m;$("costOut").textContent=fmt(c);$("impact").textContent=fmt(h*c);$("hours").textContent=Math.round(h).toLocaleString()+" hours/year"}
async function init(){try{data=await (await fetch("./fixtures.json")).json();const report=await (await fetch("./evaluation.json")).json();for(const f of data.fixtures){const option=el("option",f.case.case_id+" · "+f.case.name);option.value=f.case.case_id;$("cases").append(option)}
// Run all rules in the same browser the visitor uses; compare with checked-in results.
const actual=data.fixtures.map(f=>({case:f.case.case_id,scenario:f.case.name,expected:f.expected,actual:assess(f.case).status}));const passed=actual.filter(x=>x.expected===x.actual).length,nonready=actual.filter(x=>x.expected!=="READY_FOR_REVIEW").length,falseReady=actual.filter(x=>x.actual==="READY_FOR_REVIEW"&&x.expected!=="READY_FOR_REVIEW").length;
$("pass").textContent=passed+"/"+actual.length;$("evalHead").textContent=passed+"/"+actual.length;$("falseReady").textContent=falseReady+"/"+nonready;for(const x of actual)$("evalList").append(el("div",(x.expected===x.actual?"✓ ":"✗ ")+x.case+" · "+x.scenario,"audit"));
if(passed!==report.passed||falseReady!==report.false_ready)throw Error("Browser results differ from checked-in evaluation.");
$("cases").value="C02";select();calc();statusAI()}catch(e){$("error").textContent="Unable to load demo: "+e.message;$("error").hidden=false}}
$("cases").addEventListener("change",select);$("resetTop").addEventListener("click",()=>{$("cases").value="C02";select()});$("clear").addEventListener("click",clear);$("sample").addEventListener("click",()=>{clear();$("reply").value=data.sample_reply;$("attachment").value=data.sample_attachment;$("advice").hidden=true});$("assess").addEventListener("click",()=>verify(true));$("interpret").addEventListener("click",()=>{$("advice").textContent="Rule-based triage: "+replyCue($("reply").value);$("advice").hidden=false});$("download").addEventListener("click",()=>{if(!result)return;const blob=new Blob([JSON.stringify({synthetic:true,case_id:current.case_id,contract_id:current.contract_id,project_id:current.project_id,result,extraction_provenance:verifiedExtraction},null,2)],{type:"application/json"});const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download=current.case_id+"-evidence.json";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)});for(const id of ["n","minutes","cost"])$(id).addEventListener("input",calc);
$("loadReport").addEventListener("click",loadReport);
$("extract").addEventListener("click",extractReport);
$("reviewed").addEventListener("change",()=>{$("accept").disabled=!$("reviewed").checked});
$("accept").addEventListener("click",acceptCandidate);
for(const id of ["reply","documentText"])$(id).addEventListener("input",()=>invalidateExtraction());
$("attachment").addEventListener("input",()=>{$("verifyFeedback").hidden=true;if(accepted&&accepted.csv!==$("attachment").value){accepted=null;invalidateExtraction({dropAccepted:false})}verifiedExtraction=null;render(assess(current))});
init();
