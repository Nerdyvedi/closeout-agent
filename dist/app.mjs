import {assess,replyCue} from "./engine.mjs";
const $=id=>document.getElementById(id);
const el=(tag,text,cls)=>{const n=document.createElement(tag);n.textContent=text??"";if(cls)n.className=cls;return n};
const formatter=new Intl.NumberFormat("en-US",{style:"currency",currency:"USD",minimumFractionDigits:0,maximumFractionDigits:2});
const fmt=n=>n==null?"—":formatter.format(Number(n));
let data,current,result;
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
function verify(){try{$("error").hidden=true;const csv=$("attachment").value;if(csv.length>100000)throw Error("CSV exceeds the demo limit.");render(assess(current,csv.trim()?[{id:"Reply-attachment.csv",csv}]:[]))}catch(e){$("error").textContent=e.message;$("error").hidden=false}}
function clear(){ $("reply").value="";$("attachment").value="";$("advice").hidden=true;verify()}
function select(){current=data.fixtures.find(x=>x.case.case_id===$("cases").value).case;$("sample").disabled=current.case_id!=="C02";clear()}
function calc(){const n=Number($("n").value),m=Number($("minutes").value),c=Number($("cost").value),h=n*m*12/60;$("nOut").textContent=n.toLocaleString();$("mOut").textContent=m;$("costOut").textContent=fmt(c);$("impact").textContent=fmt(h*c);$("hours").textContent=Math.round(h).toLocaleString()+" hours/year"}
async function init(){try{data=await (await fetch("./fixtures.json")).json();const report=await (await fetch("./evaluation.json")).json();for(const f of data.fixtures){const option=el("option",f.case.case_id+" · "+f.case.name);option.value=f.case.case_id;$("cases").append(option)}
// Run all rules in the same browser the visitor uses; compare with checked-in results.
const actual=data.fixtures.map(f=>({case:f.case.case_id,scenario:f.case.name,expected:f.expected,actual:assess(f.case).status}));const passed=actual.filter(x=>x.expected===x.actual).length,nonready=actual.filter(x=>x.expected!=="READY_FOR_REVIEW").length,falseReady=actual.filter(x=>x.actual==="READY_FOR_REVIEW"&&x.expected!=="READY_FOR_REVIEW").length;
$("pass").textContent=passed+"/"+actual.length;$("evalHead").textContent=passed+"/"+actual.length;$("falseReady").textContent=falseReady+"/"+nonready;for(const x of actual)$("evalList").append(el("div",(x.expected===x.actual?"✓ ":"✗ ")+x.case+" · "+x.scenario,"audit"));
if(passed!==report.passed||falseReady!==report.false_ready)throw Error("Browser results differ from checked-in evaluation.");
$("cases").value="C02";select();calc()}catch(e){$("error").textContent="Unable to load demo: "+e.message;$("error").hidden=false}}
$("cases").addEventListener("change",select);$("resetTop").addEventListener("click",()=>{$("cases").value="C02";select()});$("clear").addEventListener("click",clear);$("sample").addEventListener("click",()=>{$("reply").value=data.sample_reply;$("attachment").value=data.sample_attachment;$("advice").hidden=true});$("assess").addEventListener("click",verify);$("interpret").addEventListener("click",()=>{$("advice").textContent="Rule-based triage: "+replyCue($("reply").value);$("advice").hidden=false});$("download").addEventListener("click",()=>{if(!result)return;const blob=new Blob([JSON.stringify({synthetic:true,case_id:current.case_id,contract_id:current.contract_id,project_id:current.project_id,result},null,2)],{type:"application/json"});const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download=current.case_id+"-evidence.json";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)});for(const id of ["n","minutes","cost"])$(id).addEventListener("input",calc);
init();
