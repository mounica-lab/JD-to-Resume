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
          if(mr.kind==="target"||mr.kind==="estimated"||mr.kind==="derived_estimate"){if(!mr.qualification.trim()||/^(none|n\/a|not applicable)$/i.test(mr.qualification.trim()))add("estimate/target missing qualification");}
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
function calculateMetric(d,resolve){
 const a=resolve(d.baseline),v=d.volume?resolve(d.volume):null;
 const unary=["ratio_to_reduction","ratio_to_percent"].includes(d.operation);
 const b=d.comparison?resolve(d.comparison):null;
 const fail=msg=>{throw Error(msg)};
 if(!a||(!unary&&!b))fail("unresolved raw metric input");
 if(unary){if(b||v||a.unit!=="ratio"||a.lo<0||a.hi>1)fail("ratio conversion requires one bounded fraction in [0,1]");}
 else if(a.unit!==b.unit)fail("incompatible input units");
 else if(a.type!==b.type)fail("incompatible measurement meaning");
 if(a.lo<0||b?.lo<0||v?.lo<0)fail("negative input outside supported calculation contract");
 if(d.operation==="total_time_saved"){
  if(!v||!["lead_time","other"].includes(a.type)||!a.unit.endsWith(" per item")||!["seconds per item","minutes per item","hours per item","days per item"].includes(a.unit)||v.unit!=="items")fail("total time saved requires time per item and matched item volume");
 }else if(v)fail("unexpected volume input");
 const denominatorOps=["relative_increase","relative_reduction","factor_increase","comparison_ratio","rate_percent"];
 if(denominatorOps.includes(d.operation)&&a.lo<=0)fail("zero or negative denominator");
 if(d.operation==="rate_percent"&&b.hi>a.lo)fail("rate numerator exceeds denominator");
 if(d.operation==="percentage_point_change"&&(a.unit!=="percent"||a.hi>100||b.hi>100))fail("percentage-point change requires rates in percent");
 if(d.operation==="rate_percent"&&["percent","percentage_points","ratio"].includes(a.unit))fail("rate requires compatible counts, not percentages or ratios");
 const formula=(x,y,z)=>{
  switch(d.operation){
   case "ratio_to_reduction":return (1-x)*100;
   case "ratio_to_percent":return x*100;
   case "relative_increase":return (y-x)/x*100;
   case "relative_reduction":return (x-y)/x*100;
   case "absolute_increase":return y-x;
   case "absolute_reduction":return x-y;
   case "factor_increase":case "comparison_ratio":return y/x;
   case "rate_percent":return y/x*100;
   case "percentage_point_change":return y-x;
   case "total_time_saved":return (x-y)*z;
   default:fail("unknown operation");
  }
 };
 const corners=[a.lo,a.hi].flatMap(x=>(b?[b.lo,b.hi]:[0]).flatMap(y=>(v?[v.lo,v.hi]:[1]).map(z=>formula(x,y,z))));
 const low=Math.min(...corners),high=Math.max(...corners);
 if(!Number.isFinite(low)||!Number.isFinite(high))fail("nonfinite calculation");
 if(["relative_increase","relative_reduction","absolute_increase","absolute_reduction","total_time_saved","percentage_point_change"].includes(d.operation)&&low<0)fail("range does not establish claimed improvement direction");
 if(d.operation==="factor_increase"&&low<1)fail("range does not establish factor increase");
 const ranged=a.lo!==a.hi||!!(b&&b.lo!==b.hi)||!!(v&&v.lo!==v.hi);
 let value;
 switch(d.report_mode){
  case "point":if(ranged)fail("point calculation requires point inputs");value=low;break;
  case "conservative":value=d.operation==="comparison_ratio"?high:low;break;
  case "midpoint_inputs":value=formula((a.lo+a.hi)/2,b?(b.lo+b.hi)/2:0,v?(v.lo+v.hi)/2:1);break;
  case "range_lower":value=low;break;
  case "range_upper":value=high;break;
  default:fail("unknown reporting mode");
 }
 const unrounded=value,step=d.rounding_step;
 if(step>0){
  // Round outward for a stated range; otherwise do not increase a claimed benefit.
  const upper=d.report_mode==="range_upper"||(d.report_mode!=="range_lower"&&d.operation==="comparison_ratio");
  const scaled=value/step;if(!Number.isFinite(scaled))fail("invalid rounding precision");
  value=(upper?Math.ceil(scaled-1e-10):Math.floor(scaled+1e-10))*step;
  if(Math.abs(value)<1e-12)value=0;
 }
 const approximate=a.estimated||!!b?.estimated||!!v?.estimated||ranged||Math.abs(value-unrounded)>1e-9;
 const unit=["relative_increase","relative_reduction","rate_percent","ratio_to_reduction","ratio_to_percent"].includes(d.operation)?"percent":d.operation==="percentage_point_change"?"percentage_points":["factor_increase","comparison_ratio"].includes(d.operation)?"ratio":d.operation==="total_time_saved"?a.unit.slice(0,-9):a.unit;
 return {low,high,value,unit,kind:approximate?"derived_estimate":"derived",type:a.type};
}
function metricAuditErrors(audit,role,evidence,mapping,output,discovery){
 const errors=[],add=m=>errors.push(m),ek=new Map(evidence.map(e=>[e.id,e]));
 const key=r=>r.evidence_id+":"+r.metric_id,near=(a,b)=>Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=1e-8*Math.max(1,Math.abs(a),Math.abs(b));
 const derived=m=>m&&["derived","derived_estimate"].includes(m.kind),verified=e=>e&&["user_confirmed","corroborated"].includes(e.verification);
 const entries=new Map(),rows=new Set(),used=new Set(output.claims.flatMap(c=>c.metric_refs.map(key))),inputs=new Set(),derivations=new Map();
 if(audit.role_id!==role.role_id)add("metric audit role mismatch");
 if(audit.final_review!=="pass"||!audit.review_reason.trim())add("quantitative review not passed");
 const selected=new Set([...output.claims.flatMap(c=>c.evidence_ids),...mapping.stories.map(s=>s.evidence_id),...discovery.requirements.flatMap(r=>r.candidates.filter(c=>c.disposition==="selected").map(c=>c.evidence_id))]);
 for(const row of audit.records){
  const e=ek.get(row.evidence_id);
  if(rows.has(row.evidence_id))add("duplicate metric audit evidence row");rows.add(row.evidence_id);
  if(!e){add("metric audit evidence unresolved");continue}
  if(row.discovery_status!=="complete"||!row.source_search.trim())add("metric discovery incomplete: "+row.evidence_id);
  if(!e.metrics.length&&(!row.no_metric_reason.trim()||/^(none|n\/a|not applicable)$/i.test(row.no_metric_reason.trim())))add("missing no-metric reason: "+row.evidence_id);
  if(row.metrics.length!==e.metrics.length||!unique(row.metrics.map(m=>m.metric_id))||e.metrics.some(m=>!row.metrics.some(x=>x.metric_id===m.id)))add("metric inventory coverage mismatch: "+row.evidence_id);
  for(const item of row.metrics){
   const m=e.metrics.find(x=>x.id===item.metric_id),k=row.evidence_id+":"+item.metric_id;
   if(!m){add("metric audit record unresolved: "+k);continue}
   entries.set(k,{item,m,e});
   if(!item.reason.trim())add("metric selection reason missing: "+k);
   if(item.scope_review==="pending"||(item.disposition!=="excluded"&&item.scope_review!=="pass"))add("metric scope review not passed: "+k);
   if((item.disposition==="selected")!==used.has(k))add("metric disposition/claim mismatch: "+k);
   if(item.disposition==="selected"&&!verified(e))add("selected metric evidence not verified: "+k);
  }
 }
 for(const id of selected)if(!rows.has(id))add("selected evidence missing metric audit: "+id);
 for(const k of used)if(!entries.has(k))add("claim metric absent from audit: "+k);
 // Raw intervals must resolve to independently sourced, non-target observations with matching
 // definitions within the interval. Across baseline/comparison, comparability remains a reviewed judgment.
 const resolve=g=>{
  const l=entries.get(key(g.low)),h=entries.get(key(g.high));
  if(!l||!h)throw Error("unresolved raw metric input");
  for(const z of [l,h])if(!verified(z.e)||derived(z.m)||z.m.kind==="target"||z.item.scope_review!=="pass")throw Error("derived input is unverified, target, or derived");
  if(l.m.unit!==h.m.unit||l.item.measurement_type!==h.item.measurement_type||l.m.scope!==h.m.scope||l.m.period!==h.m.period||l.m.baseline_or_denominator!==h.m.baseline_or_denominator||l.m.value>h.m.value)throw Error("inconsistent source interval");
  for(const r of [g.low,g.high])inputs.add(key(r));
  return {lo:l.m.value,hi:h.m.value,unit:l.m.unit,type:l.item.measurement_type,estimated:l.m.kind==="estimated"||h.m.kind==="estimated"};
 };
 for(const d of audit.derivations){
  const k=key(d.result),target=entries.get(k);
  if(derivations.has(k)){add("duplicate metric derivation: "+k);continue}
  derivations.set(k,d);
  if(!target||!derived(target.m)){add("derivation result not a derived metric: "+k);continue}
  if(d.comparability!=="confirmed"||!d.comparability_reason.trim()||!d.reporting_reason.trim()){add("derivation comparability/reporting unresolved: "+k);continue}
  try{
   const got=calculateMetric(d,resolve);
   if(!near(d.calculated_low,got.low)||!near(d.calculated_high,got.high)||!near(target.m.value,got.value)||target.m.unit!==got.unit||target.m.kind!==got.kind)add("derived calculation/value/unit/kind mismatch: "+k);
   if(target.item.measurement_type!==got.type)add("derived measurement meaning changed: "+k);
  }catch(e){add(e.message+": "+k)}
 }
 for(const [k,z] of entries){
  if(derived(z.m)&&!derivations.has(k))add("derived metric lacks calculation: "+k);
  if(z.item.disposition==="input_only"&&!inputs.has(k))add("unused input-only metric: "+k);
  if(z.item.disposition==="excluded"&&inputs.has(k))add("used calculation input marked excluded: "+k);
 }
 // An interval endpoint is not a standalone estimate. Require both endpoints in the same claim.
 // A single rounded/conservative point is allowed when its rationale and approximation are preserved.
 for(const [k,d] of derivations){
  if(!used.has(k)||!["range_lower","range_upper"].includes(d.report_mode))continue;
  const signature=x=>JSON.stringify([x.operation,x.baseline,x.comparison,x.volume??null]);
  const opposite=d.report_mode==="range_lower"?"range_upper":"range_lower";
  const pair=[...derivations].find(([other,x])=>used.has(other)&&x.report_mode===opposite&&signature(x)===signature(d));
  if(!pair||output.claims.some(c=>c.metric_refs.some(r=>key(r)===k)&&!c.metric_refs.some(r=>key(r)===pair[0])))add("derived range endpoint missing paired bound: "+k);
 }
 return errors;
}
function synthesisErrors(audit,evidence,output){
 const errors=[],add=m=>errors.push(m),ev=new Map(evidence.map(e=>[e.id,e])),claims=new Map(output.claims.map(c=>[c.id,c]));
 const key=x=>x.evidence_id+":"+x.metric_id;
 const present=new Map(),groups=new Map(),metricGroups=new Map(),inventories=new Map(audit.records.map(r=>[r.evidence_id,r]));
 const substantive=v=>typeof v==="string"&&v.trim()&&!/^(none|n\/a|not applicable|unknown|pending)$/i.test(v.trim());
 for(const row of audit.synthesis){
  const c=claims.get(row.claim_id),tag=": "+row.claim_id;
  if(present.has(row.claim_id)||!c){add("duplicate or unresolved synthesis claim"+tag);continue}
  present.set(row.claim_id,row);
  if(row.coverage_review!=="pass"||!substantive(row.search_summary))add("cross-story coverage review not passed"+tag);
  if(!unique(row.contribution_evidence_ids)||!unique(row.searched_evidence_ids)||row.searched_evidence_ids.some(i=>!ev.has(i))||row.contribution_evidence_ids.some(i=>!c.evidence_ids.includes(i)||!row.searched_evidence_ids.includes(i))||c.evidence_ids.some(i=>!row.searched_evidence_ids.includes(i)))add("cross-story contribution or search references unresolved"+tag);
  const refs=c.metric_refs.map(key);
  if(!unique(refs)||!unique(row.links.map(key))||refs.some(k=>!row.links.some(l=>key(l)===k&&l.disposition==="used")))add("synthesis metric coverage mismatch"+tag);
  let direct=false;
  for(const l of row.links){
   const k=key(l),m=ev.get(l.evidence_id)?.metrics.find(x=>x.id===l.metric_id),record=inventories.get(l.evidence_id)?.metrics.find(x=>x.metric_id===l.metric_id);
   if(!m||!record||!row.searched_evidence_ids.includes(l.evidence_id))add("synthesis outcome source unresolved"+tag+" "+k);
   if(!substantive(l.reason))add("synthesis relationship reason missing"+tag);
   if((l.disposition==="used")!==refs.includes(k))add("synthesis disposition/claim mismatch"+tag+" "+k);
   if(l.disposition==="excluded"){
    if(l.wording!=="omit")add("excluded relationship must not be expressed"+tag);
    continue;
   }
   if(!c.evidence_ids.includes(l.evidence_id)||record?.disposition!=="selected")add("synthesized source not bound to final claim"+tag);
   if(l.relationship==="unestablished")add("unestablished outcome relationship used"+tag);
   if(Object.values(l.checks).some(v=>v==="incompatible"||v==="unknown"))add("unresolved cross-story compatibility"+tag+" "+k);
   if(l.wording==="omit"||(l.relationship==="shared_outcome"&&l.wording!=="bounded_outcome")||(l.relationship==="contextual_scale"&&l.wording!=="context_only")||(l.relationship==="direct_impact"&&!["direct_causal","bounded_outcome"].includes(l.wording)))add("outcome wording exceeds attribution"+tag+" "+k);
   if(l.relationship==="direct_impact"&&(!substantive(l.causal_support)||Object.values(l.checks).some(v=>v!=="confirmed")||m?.kind==="target"))add("direct impact requires confirmed source relationship"+tag);
   if(l.wording==="direct_causal"){direct=true;if(!c.causal_claim)add("causal wording missing claim causal review"+tag)}
   if(metricGroups.has(k)&&metricGroups.get(k)!==l.outcome_group)add("same metric assigned conflicting outcome groups"+tag);
   metricGroups.set(k,l.outcome_group);
   if(!groups.has(l.outcome_group))groups.set(l.outcome_group,[]);
   groups.get(l.outcome_group).push({claim:c.id,reuse:l.reuse_reason});
  }
  if(c.causal_claim&&refs.length&&!direct&&!substantive(row.nonmetric_causal_reason))add("causal claim requires direct metric or separately reviewed nonmetric causation"+tag);
 }
 for(const c of output.claims)if(!present.has(c.id))add("missing claim synthesis review: "+c.id);
 for(const [g,uses] of groups){
  if(new Set(uses.map(x=>x.claim)).size>1&&uses.some(x=>!substantive(x.reuse)))add("repeated outcome group lacks reuse justification: "+g);
 }
 return errors;
}
function validateExecution(bundle,schemas,lenses) {
  const errors=[];
  if(!bundle||typeof bundle!=="object"||Array.isArray(bundle))return ["execution must be an object"];
  const required=["role","evidence","mapping","output","review","discovery","metric_audit"];
  for(const k of required)if(!Object.hasOwn(bundle,k))errors.push("execution missing "+k);
  for(const k of Object.keys(bundle))if(!required.includes(k))errors.push("unexpected execution record "+k);
  if(errors.length)return errors;
  const {role,evidence,mapping,output,review,discovery,metric_audit}=bundle;
  errors.push(...validateBundle({role,evidence,mapping,output},schemas,lenses));
  errors.push(...schemaErrors(review,schemas.execution_review,"review"));
  errors.push(...schemaErrors(discovery,schemas.discovery,"discovery"));
  errors.push(...schemaErrors(metric_audit,schemas.metric_audit,"metric_audit"));
  if(errors.length)return errors;
  errors.push(...discoveryErrors(discovery,role,evidence,mapping,output));
  errors.push(...metricAuditErrors(metric_audit,role,evidence,mapping,output,discovery));
  errors.push(...synthesisErrors(metric_audit,evidence,output));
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
