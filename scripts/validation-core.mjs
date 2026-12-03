// Deterministic checks. No model inference or private data access.
export const lenses=["product","technical_product","ai_evaluation","program","project_delivery","growth_gtm","commercial","operations","customer_solutions","quality_risk"];
function normalize(requirements,lenses) {
  const sums=Object.fromEntries(lenses.map(x=>[x,0]));
  let total=0;
  for(const r of requirements){
    if(![1,2,3].includes(r.importance)||!r.allocations.length)throw Error("invalid importance/allocation");
    let share=0;const used=new Set();
    for(const a of r.allocations){
      if(!Object.hasOwn(sums,a.lens)||used.has(a.lens)||!Number.isFinite(a.share)||a.share<=0||a.share>1)throw Error("invalid or duplicate lens");
      used.add(a.lens);share+=a.share;sums[a.lens]+=r.importance*a.share;
    }
    if(Math.abs(share-1)>1e-9)throw Error("allocation shares must total 1");
    total+=r.importance;
  }
  if(total<=0)throw Error("no functional requirements");
  const raw=lenses.map(l=>({l,v:sums[l]*100/total}));
  const result=Object.fromEntries(raw.map(({l,v})=>[l,Math.floor(v+1e-10)]));
  let left=100-Object.values(result).reduce((a,b)=>a+b,0);
  raw.sort((a,b)=>((b.v-result[b.l])-(a.v-result[a.l]))||(a.l<b.l?-1:a.l>b.l?1:0));
  for(let i=0;i<left;i++)result[raw[i].l]++;
  return result;
}
function schemaErrors(value,schema,path="$"){
  const errors=[];const add=m=>errors.push(path+": "+m);
  const supported=new Set(["$schema","type","enum","required","properties","additionalProperties","items","minItems","minLength","pattern","minimum","maximum"]);
  for(const k of Object.keys(schema))if(!supported.has(k))add("unsupported schema keyword "+k);
  if(schema.enum&&!schema.enum.includes(value))add("not in enum");
  const types={object:value!==null&&typeof value==="object"&&!Array.isArray(value),array:Array.isArray(value),string:typeof value==="string",number:typeof value==="number"&&Number.isFinite(value),integer:Number.isInteger(value),boolean:typeof value==="boolean"};
  if(schema.type&&!types[schema.type]){add("expected "+schema.type);return errors;}
  if(typeof value==="string"){
    if(schema.minLength!==undefined&&[...value].length<schema.minLength)add("too short");
    if(schema.pattern&&!new RegExp(schema.pattern).test(value))add("pattern mismatch");
  }
  if(typeof value==="number"){
    if(schema.minimum!==undefined&&value<schema.minimum)add("below minimum");
    if(schema.maximum!==undefined&&value>schema.maximum)add("above maximum");
  }
  if(Array.isArray(value)){
    if(schema.minItems!==undefined&&value.length<schema.minItems)add("too few items");
    if(schema.items)value.forEach((v,i)=>errors.push(...schemaErrors(v,schema.items,path+"["+i+"]")));
  }else if(types.object){
    for(const k of schema.required||[])if(!Object.hasOwn(value,k))add("missing "+k);
    for(const [k,v] of Object.entries(value)){
      if(schema.properties&&Object.hasOwn(schema.properties,k))errors.push(...schemaErrors(v,schema.properties[k],path+"."+k));
      else if(schema.additionalProperties===false)add("unexpected "+k);
    }
  }
  return errors;
}
function unique(values){return new Set(values).size===values.length}
function semanticErrors(bundle,lenses){
  const errors=[],add=m=>errors.push(m),role=bundle.role,ev=bundle.evidence,map=bundle.mapping,out=bundle.output,learning=bundle.learning;
  const index=new Map((ev||[]).map(e=>[e.id,e]));
  const ranks={proposed:0,designed:1,implemented:2,tested:3,withheld:3,released:4,adopted:5,measured_impact:6};
  const verified=e=>["user_confirmed","corroborated"].includes(e.verification);
  if(role){
    if(!unique(role.requirements.map(r=>r.id)))add("duplicate requirement ID");
    if(!unique(role.requirements.map(r=>r.outcome.trim().toLowerCase().replace(/\s+/g," "))))add("duplicate requirement outcome");
    try{const expected=normalize(role.requirements,lenses);if(lenses.some(l=>role.profile[l]!==expected[l]))add("functional profile mismatch");}catch(e){add(e.message);}
    if(Object.values(role.profile).reduce((a,b)=>a+b,0)!==100)add("functional weights must total 100");
    for(const x of role.intersections)if(!unique(x.lenses))add("duplicate intersection lens");
  }
  if(ev){
    if(!unique(ev.map(e=>e.id)))add("duplicate evidence ID");
    for(const e of ev)if(!unique(e.metrics.map(m=>m.id)))add("duplicate metric ID: "+e.id);
  }
  if(map){
    if(role&&map.role_id!==role.role_id)add("mapping role mismatch");
    if(!unique(map.matches.map(m=>m.requirement_id)))add("duplicate mapping requirement");
    if(role){const ids=new Set(role.requirements.map(r=>r.id));if(map.matches.length!==ids.size||map.matches.some(m=>!ids.has(m.requirement_id)))add("mapping coverage mismatch");}
    for(const m of map.matches){
      if(m.match==="missing"&&(m.evidence_ids.length||m.demonstrated_depth!=="D0"||m.demonstrated_ownership!=="unknown"))add("missing match claims evidence/depth/ownership");
      if(m.match!=="missing"&&!m.evidence_ids.length)add("nonmissing match lacks evidence");
      if(!unique(m.evidence_ids))add("duplicate mapping evidence");
      if(ev&&m.match!=="missing"){
        const supported=m.evidence_ids.map(i=>index.get(i));
        if(supported.some(e=>!e||!verified(e)))add("unresolved or unverified mapping evidence");
        if(supported.every(Boolean)&&!supported.some(e=>Number(e.depth[1])>=Number(m.demonstrated_depth[1])&&Number(e.ownership[1])>=Number(m.demonstrated_ownership[1])))add("demonstrated depth/ownership exceeds referenced evidence");
      }
    }
    for(const s of map.stories){
      if(ev&&(!index.has(s.evidence_id)||!verified(index.get(s.evidence_id))))add("story evidence unresolved or unverified");
      if(!unique([s.primary,...s.secondary,...s.tertiary].map(v=>v.trim().toLowerCase())))add("duplicate competency labels");
    }
  }
  if(out){
    if(role&&out.role_id!==role.role_id)add("output role mismatch");
    if(!unique(out.claims.map(c=>c.id)))add("duplicate claim ID");
    for(const c of out.claims){
      if(!unique(c.evidence_ids))add("duplicate claim evidence");
      if(c.review!=="pass")add("claim not approved by evidence review: "+c.id);
      if(c.causal_claim&&(!c.causal_support.trim()||/^(none|n\/a|unknown|not applicable)$/i.test(c.causal_support.trim())))add("causal claim lacks stated support");
      if(ev){
        const es=c.evidence_ids.map(i=>index.get(i));
        if(es.some(e=>!e||!verified(e)))add("unresolved or unverified claim evidence");
        if(!es.some(e=>e&&verified(e)&&Number(e.ownership[1])>=Number(c.ownership[1])&&(c.lifecycle==="withheld"?e.lifecycle==="withheld":ranks[e.lifecycle]>=ranks[c.lifecycle])))add("ownership or lifecycle exceeds evidence");
        for(const mr of c.metric_refs){
          const e=index.get(mr.evidence_id),m=e?.metrics.find(x=>x.id===mr.metric_id);
          if(!c.evidence_ids.includes(mr.evidence_id)||!m||m.value!==mr.value||m.unit!==mr.unit||m.kind!==mr.kind)add("metric provenance/value mismatch");
          if(mr.kind==="target"||mr.kind==="estimated"){if(!mr.qualification.trim()||/^(none|n\/a|not applicable)$/i.test(mr.qualification.trim()))add("estimate/target missing qualification");}
        }
      }
    }
    if(out.universal_review!=="pass")add("universal review not passed");
    if(out.document_status==="failed")add("document validation failed");
  }
  if(learning){
    if(learning.scope==="public_system"&&(!learning.synthetic_or_sanitized||["career_fact","personal_preference","application_instruction"].includes(learning.classification)))add("private learning cannot enter public store");
    if(learning.classification==="application_instruction"&&learning.scope!=="application")add("application instruction scope mismatch");
    if(["career_fact","personal_preference"].includes(learning.classification)&&learning.scope!=="private_user")add("personal learning scope mismatch");
    if(learning.status==="accepted"&&learning.conflicts.length)add("unresolved learning conflict");
    if(learning.status==="accepted"&&learning.scope==="public_system"&&!/^[a-f0-9]{40}$/i.test(learning.approval_revision))add("public acceptance must bind revision");
    if(learning.supersedes.includes(learning.id))add("self-superseding learning");
  }
  return errors;
}
function validateBundle(bundle,schemas,lenses){
  const errors=[];
  for(const [key,value] of Object.entries(bundle)){
    if(!Object.hasOwn(schemas,key)){errors.push("unknown record "+key);continue;}
    errors.push(...schemaErrors(value,schemas[key],key));
  }
  if(errors.length)return errors;
  return semanticErrors(bundle,lenses);
}
function discoveryErrors(discovery,role,evidence,mapping,output){
 const errors=[],add=m=>errors.push(m),ids=new Set(role.requirements.map(r=>r.id)),ev=new Map(evidence.map(e=>[e.id,e])),mapped=new Map(mapping.matches.map(m=>[m.requirement_id,m]));
 if(discovery.role_id!==role.role_id)add("discovery role mismatch");
 if(discovery.requirements.length!==ids.size||!unique(discovery.requirements.map(r=>r.requirement_id))||discovery.requirements.some(r=>!ids.has(r.requirement_id)))add("discovery requirement coverage mismatch");
 for(const row of discovery.requirements){
  const label=": "+row.requirement_id;
  const sources=new Map(row.sources.map(s=>[s.source_id,s]));
  if(!unique(row.sources.map(s=>s.source_id)))add("duplicate discovery source"+label);
  if(!row.sources.some(s=>s.status==="searched"))add("no inspected discovery source"+label);
  if(row.sources.some(s=>s.blocking)||row.conflicts.some(c=>c.blocking)||row.sufficiency==="insufficient")add("blocking evidence discovery gap"+label);
  if((row.sources.some(s=>s.status==="unavailable")||row.conflicts.length)&&row.sufficiency==="sufficient")add("discovery sufficiency ignores source gaps/conflicts"+label);
  if(row.sufficiency==="sufficient_with_gap"&&(!row.gap.trim()||/^(none|n\/a|not applicable)$/i.test(row.gap.trim())))add("discovery gap not disclosed"+label);
  if(row.coverage_review!=="pass"||!row.review_reason.trim())add("discovery coverage review not passed"+label);
  if(!unique(row.candidates.map(c=>c.evidence_id)))add("duplicate discovery candidate"+label);
  const known=mapped.get(row.requirement_id)?.evidence_ids??[];
  if(known.some(i=>!row.candidates.some(c=>c.evidence_id===i)))add("mapped evidence absent from discovery"+label);
  for(const c of row.candidates){
   if(!ev.has(c.evidence_id)||!unique(c.source_ids)||c.source_ids.some(i=>sources.get(i)?.status!=="searched"))add("discovery candidate source/evidence unresolved"+label);
   if(c.disposition==="selected"&&(!known.includes(c.evidence_id)||!output.claims.some(k=>k.evidence_ids.includes(c.evidence_id))))add("selected discovery evidence absent from mapping or final claims"+label);
   if(!c.reason.trim())add("discovery disposition reason missing"+label);
  }
  if(known.length&&!row.candidates.some(c=>c.disposition==="selected")&&row.sufficiency==="sufficient")add("mapped requirement excluded without disclosed gap"+label);
 }
 return errors;
}
function validateExecution(bundle,schemas,lenses) {
  const errors=[];
  if(!bundle||typeof bundle!=="object"||Array.isArray(bundle))return ["execution must be an object"];
  const required=["role","evidence","mapping","output","review","discovery"];
  for(const k of required)if(!Object.hasOwn(bundle,k))errors.push("execution missing "+k);
  for(const k of Object.keys(bundle))if(!required.includes(k))errors.push("unexpected execution record "+k);
  if(errors.length)return errors;
  const {role,evidence,mapping,output,review,discovery}=bundle;
  errors.push(...validateBundle({role,evidence,mapping,output},schemas,lenses));
  errors.push(...schemaErrors(review,schemas.execution_review,"review"));
  errors.push(...schemaErrors(discovery,schemas.discovery,"discovery"));
  if(errors.length)return errors;
  errors.push(...discoveryErrors(discovery,role,evidence,mapping,output));
  const norm=s=>s.replace(/[’‘]/g,"'").replace(/[–—]/g,"-").replace(/-\s*\n\s*(?=[a-z])/g,"").replace(/\s+/g," ").trim();
  const doc=norm(review.document_text);
  if(!doc||doc!==norm(review.reviewed_document_text))errors.push("review not bound to final document text");
  if(review.generator_pass.trim()===review.reviewer_pass.trim())errors.push("review must be a separate pass");
  if(review.coverage!=="pass")errors.push("complete document coverage review not passed");
  if(output.document_status!=="passed")errors.push("final document checks not passed");
  const claimIds=output.claims.map(c=>c.id);
  if(!unique(review.claims.map(c=>c.claim_id))||review.claims.length!==claimIds.length||review.claims.some(c=>!claimIds.includes(c.claim_id)))errors.push("review claim coverage mismatch");
  const es=new Map(evidence.map(e=>[e.id,e]));
  for(const claim of output.claims){
    const r=review.claims.find(x=>x.claim_id===claim.id);
    if(!r)continue;
    if(norm(claim.text)!==norm(r.reviewed_text)||!doc.includes(norm(claim.text)))errors.push("review or final document claim text mismatch: "+claim.id);
    if(Object.values(r.dimensions).some(v=>v==="unsupported"||v==="uncertain")||!r.reason.trim())errors.push("semantic dimension review not passed: "+claim.id);
    if(r.verdict!=="entailed")errors.push("semantic review not passed: "+claim.id);
    if(!unique(r.evidence_ids)||r.evidence_ids.length!==claim.evidence_ids.length||r.evidence_ids.some(i=>!claim.evidence_ids.includes(i)))errors.push("review evidence coverage mismatch: "+claim.id);
    for(const id of claim.evidence_ids)if(!r.support.some(s=>s.evidence_id===id))errors.push("review lacks source excerpt: "+claim.id);
    for(const s of r.support){
      const e=es.get(s.evidence_id);
      const fields=e?[e.context,e.problem,e.contribution,e.mechanism,...e.outcomes,...e.metrics.flatMap(m=>[m.scope,m.period,m.baseline_or_denominator,String(m.value)+" "+m.unit])]:[];
      if(!claim.evidence_ids.includes(s.evidence_id)||!norm(s.excerpt)||!fields.some(f=>norm(f).includes(norm(s.excerpt))))errors.push("review source excerpt not found in evidence record: "+claim.id);
    }
  }
  const elig=role.eligibility;
  if(review.eligibility.length!==elig.length||!unique(review.eligibility.map(e=>e.requirement))||elig.some(e=>!review.eligibility.some(r=>r.requirement===e.requirement&&r.status===e.status&&r.acknowledgement.trim())))errors.push("eligibility review does not preserve role assessment");
  return errors;
}
export {normalize,schemaErrors,semanticErrors,validateBundle,validateExecution};
