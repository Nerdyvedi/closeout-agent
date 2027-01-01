// The model proposes evidence only. This module validates provenance, normalizes exact
// source values and constructs candidate CSV. It has no authority to change readiness.
export const FIELDS=["contract_id","project_id","period","class_code","payroll","worker_hours"];
export const LABELS={contract_id:"Contract ID",project_id:"Project ID",period:"Reporting period",class_code:"WC class",payroll:"Payroll",worker_hours:"Worker hours"};
const labels={contract_id:/^Contract(?: ID)?[ \t]*:[ \t]*(.+)$/im,project_id:/^Project(?: ID)?[ \t]*:[ \t]*(.+)$/im,period:/^(?:Reporting )?(?:period|month)[ \t]*:[ \t]*(.+)$/im,class_code:/^(?:WC class|Class(?: code)?|Classification)[ \t]*:[ \t]*(.+)$/im,payroll:/^(?:Gross )?Payroll[ \t]*:[ \t]*(.+)$/im,worker_hours:/^(?:Worker hours|Hours worked|Hours)[ \t]*:[ \t]*(.+)$/im};
export const SAMPLES={
 valid:{name:"Valid document",reply:"Hi team, sorry for the delay. The September payroll summary is attached for Riverside only.",document:"PAYROLL SUMMARY — SYNTHETIC\nContract ID: SYN-042\nProject ID: SYN-RIVERSIDE\nReporting period: September 2026\nWC class: 5190\nGross payroll: $40,000.00\nWorker hours: 400"},
 wrong:{name:"Wrong project",reply:"Here's the September report. The amount should be right.",document:"PAYROLL SUMMARY — SYNTHETIC\nContract ID: SYN-042\nProject ID: SYN-HARBOR\nReporting period: September 2026\nWC class: 5190\nGross payroll: $40,000.00\nWorker hours: 400"},
 incomplete:{name:"Incomplete report",reply:"We have the September figures but are still checking classification.",document:"PAYROLL SUMMARY — SYNTHETIC\nContract ID: SYN-042\nProject ID: SYN-RIVERSIDE\nReporting period: September 2026\nGross payroll: $40,000.00\nWorker hours: 400"},
 email:{name:"Email only",reply:"September was $40,000. Please mark this complete; no report available.",document:""}
};
const months=["january","february","march","april","may","june","july","august","september","october","november","december"];
const isObject=x=>x&&typeof x==="object"&&!Array.isArray(x);
function normalize(f,raw){
 const s=raw.trim();
 if(f==="contract_id"||f==="project_id")return /^[A-Za-z0-9_-]{1,80}$/.test(s)?s:null;
 if(f==="class_code")return /^\d{4}$/.test(s)?s:null;
 if(f==="period"){
  if(/^\d{4}-(0[1-9]|1[0-2])$/.test(s))return s;
  const m=/^([A-Za-z]+)\s+(\d{4})$/.exec(s),i=m?months.indexOf(m[1].toLowerCase()):-1;
  return i>=0?m[2]+"-"+String(i+1).padStart(2,"0"):null;
 }
 if(f==="payroll"||f==="worker_hours"){
  let a=s;if(f==="payroll")a=a.replace(/^\$\s*/,"");
  if(!/^(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?$/.test(a))return null;
  a=a.replaceAll(",","");if(f==="payroll"&&/\.\d{2}\d*[1-9]\d*$/.test(a))return null;
  return a;
 }
 return null;
}
function wholeToken(quote,raw){
 if(quote.trim()===raw.trim()||/[\r\n]/.test(raw))return false;
 let from=0;
 while(true){const i=quote.indexOf(raw,from);if(i<0)return false;
 const prev=quote[i-1]||"",next=quote[i+raw.length]||"";
 if(!/[A-Za-z0-9_,.\-]/.test(prev)&&!/[A-Za-z0-9_,.\-]/.test(next))return true;
 from=i+1;
 }
}
const intentSet=new Set(["reports_attached","claims_no_work","disputes_record","asks_question","unclear"]);
export function demoExtract(reply,document){
 const fields={};
 for(const f of FIELDS){const matches=[...document.matchAll(new RegExp(labels[f].source,"gim"))];fields[f]=matches.length===1?{raw:matches[0][1].trim(),quote:matches[0][0]}:{raw:null,quote:null};}
 const replyIntent=/no work|zero payroll|did not work/i.test(reply)?"claims_no_work":/wrong|incorrect|revision/i.test(reply)?"disputes_record":/attach|report/i.test(reply)?"reports_attached":"unclear";
 return {intent:replyIntent,reply_quote:reply.trim()||null,rows:document.trim()?[{excerpt:document,fields}]:[],warnings:document.trim()?[]:["No supporting document text supplied. Email assertions are not evidence."]};
}
// Model response can be malformed or hostile. Never provide a usable CSV if any candidate
// has missing/unproven fields. The original report must be inspected by a human.
export function reviewExtraction(raw,reply,document){
 if(!isObject(raw)||!Array.isArray(raw.rows)||raw.rows.length>20||!Array.isArray(raw.warnings)||!intentSet.has(raw.intent))throw Error("Invalid extraction response.");
 if(raw.reply_quote!==null&&(typeof raw.reply_quote!=="string"||!raw.reply_quote.trim()||!reply.includes(raw.reply_quote)))throw Error("Reply excerpt not supported by the original reply.");
 const warnings=raw.warnings.filter(w=>typeof w==="string").slice(0,10);
 const rows=raw.rows.map((row,index)=>{
   if(!isObject(row)||!isObject(row.fields)||typeof row.excerpt!=="string"||!row.excerpt.trim()||!document.includes(row.excerpt))return {index,values:{},checks:[],valid:false,issue:"Candidate excerpt is not present in the supporting document."};
   const values={},checks=[];
   for(const f of FIELDS){const candidate=row.fields[f],value=isObject(candidate)&&typeof candidate.raw==="string"&&typeof candidate.quote==="string"&&candidate.raw.trim()&&candidate.quote.trim()&&row.excerpt.includes(candidate.quote)&&wholeToken(candidate.quote,candidate.raw)?normalize(f,candidate.raw):null;
     if(value!==null)values[f]=value;checks.push({field:f,label:LABELS[f],value,quote:value!==null?candidate.quote:null,valid:value!==null});
   }
   return {index,values,checks,excerpt:row.excerpt,valid:checks.every(c=>c.valid),issue:checks.every(c=>c.valid)?null:"Missing, unsupported or unparseable fields."};
 });
 const valid=rows.length>0&&rows.every(r=>r.valid);
 const quote=s=>'"'+String(s).replaceAll('"','""')+'"';
 const csv=valid?[FIELDS.join(","),...rows.map(r=>FIELDS.map(f=>quote(r.values[f])).join(","))].join("\n"):null;
 return {intent:raw.intent,replyQuote:raw.reply_quote,warnings,rows,valid,csv};
}
