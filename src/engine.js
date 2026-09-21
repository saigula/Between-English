/* Pure deterministic assessment. No remote services, language model, or free-text scoring. */
(function(root){
'use strict';
function equal(a,b){return Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((x,i)=>x===b[i]);}
function evaluate(step,answer){
 if(!step||!['choice','pick','order','build'].includes(step.type))return {ok:false,invalid:true,why:'未知的交互类型。'};
 if(step.type==='choice'){
  const option=step.options.find(x=>x.id===answer);
  if(!option)return {ok:false,invalid:true,why:'无效选项。'};
  return {ok:option.ok===true,reply:option.reply,why:option.why,tag:option.tag||'meaning',label:option.text};
 }
 if(step.type==='pick'){
  const object=step.objects.find(x=>x.id===answer);
  if(!object)return {ok:false,invalid:true,why:'无效物品。'};
  return {ok:answer===step.target,reply:answer===step.target?'Yes, that is the right one.':'That does not match the request. Please check the details.',why:answer===step.target?'实际物品与请求的条件一致。':'这件物品与请求的至少一个条件不符。重新检查特征。',tag:'matching',label:object.label};
 }
 if(step.type==='order'){
  if(!Array.isArray(answer)||answer.some(x=>!step.items.some(i=>i.id===x))||new Set(answer).size!==answer.length)return {ok:false,invalid:true,why:'无效操作卡。'};
  const ok=equal(answer,step.correct);
  return {ok,reply:ok?'The steps are in the right order. We can continue.':'That order breaks the instructions. Let us check what comes first.',why:ok?'每一步满足前置关系，流程得以完成。':'顺序与明确说明的前置条件不符。点击流程中的卡片可撤回重排。',tag:'sequence',label:answer.map(id=>step.items.find(i=>i.id===id).text).join(' → ')};
 }
 if(!Array.isArray(answer)||answer.some(x=>typeof x!=='string'||!step.tokens.includes(x))||new Set(answer).size!==answer.length)return {ok:false,invalid:true,why:'无效词块。'};
 const ok=step.answers.some(a=>equal(a,answer));
 return {ok,reply:ok?'Understood. We can act on that.':'The message is not clear enough for this task yet.',why:ok?'组成了本题预设接受的表达，关键意思已经传达。':'这组词块没有组成当前题库接受的表达。这里只检查预设组合，不评价所有可能的自然英语。',tag:'expression',label:answer.join(' ')};
}
function expected(step){if(step.type==='choice')return step.options.find(x=>x.ok).id;if(step.type==='pick')return step.target;if(step.type==='order')return step.correct.slice();return step.answers[0].slice();}
function firstWithoutHelp(record,step){return Boolean(record.attempts?.length&&record.attempts[0].correct&&!(record.hintLevel>0)&&!record.transcript&&!record.demonstrated&&!(step.listen&&((record.audioCount||0)>1||record.slowAudio||!(record.audioFinishedCount>0))));}
function summarize(session,mission){
 const steps=session.steps;const unaided=steps.filter((r,i)=>firstWithoutHelp(r,mission.steps[i])).length;
 const repaired=steps.reduce((n,r)=>n+r.attempts.filter(a=>!a.correct).length,0);
 const supported=steps.filter((r,i)=>r.hintLevel>0||r.transcript||r.demonstrated||(mission.steps[i].listen&&((r.audioCount||0)>1||r.slowAudio))).length;
 const fresh=session.seenBefore===false;
 return {unaided,repaired,supported,total:mission.steps.length,fresh,allUnaided:unaided===mission.steps.length,formal:session.mode!=='preview',delayed:session.mode==='review'&&(session.delayMs||0)>=72*3600000,transfer:session.mode==='review'&&(session.delayMs||0)>=72*3600000&&fresh&&unaided===mission.steps.length};
}
function validateContent(data){
 const errors=[];const ids=new Set();
 for(const m of data.missions){
  if(ids.has(m.id))errors.push(`Duplicate mission ${m.id}`);ids.add(m.id);
  if(!data.skills.some(x=>x.id===m.skill))errors.push(`Unknown skill ${m.id}`);
  if(!data.scenes.some(x=>x.id===m.scene))errors.push(`Unknown scene ${m.id}`);
  if(m.steps.length!==3)errors.push(`Step count ${m.id}`);
  m.steps.forEach((s,i)=>{
   if(!evaluate(s,expected(s)).ok)errors.push(`Expected answer rejected ${m.id}/${i}`);
   if(s.type==='choice'&&!s.options.some(x=>!x.ok))errors.push(`Missing distractor ${m.id}/${i}`);
   if(s.type==='build')for(const answer of s.answers)if(!evaluate(s,answer).ok)errors.push(`Alternative rejected ${m.id}/${i}`);
   if(s.type==='pick'&&!s.objects.some(x=>x.id===s.target))errors.push(`Target missing ${m.id}/${i}`);
  });
 }
 return errors;
}
const api={evaluate,expected,firstWithoutHelp,summarize,validateContent};root.BetweenEngine=api;if(typeof module!=='undefined')module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
