const fs=require('node:fs');const path=require('node:path');const assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');const E=require(path.join(root,'src/engine.js'));const C=JSON.parse(fs.readFileSync(path.join(root,'data/content.json'),'utf8'));let assertions=0;
function check(cond,msg){assert(cond,msg);assertions++;}
check(E.validateContent(C).length===0,'content validation');check(C.missions.length>=36,'minimum corpus coverage');check(C.missions.filter(m=>m.tier==='main').length>=24,'minimum main coverage');check(C.missions.filter(m=>m.tier==='transfer').length>=12,'minimum transfer coverage');
const perm=a=>a.length<=1?[a]:a.flatMap((v,i)=>perm(a.filter((_,j)=>i!==j)).map(p=>[v,...p]));
for(const m of C.missions)for(const [i,s] of m.steps.entries()){
 const where=`${m.id}/${i}`;check(E.evaluate(s,E.expected(s)).ok,where+' accepts expected');
 if(s.type==='choice')for(const o of s.options)check(E.evaluate(s,o.id).ok===o.ok,where+' option '+o.id);
 if(s.type==='pick')for(const o of s.objects)check(E.evaluate(s,o.id).ok===(o.id===s.target),where+' object '+o.id);
 if(s.type==='order')for(const p of perm(s.correct))check(E.evaluate(s,p).ok===(JSON.stringify(p)===JSON.stringify(s.correct)),where+' order');
 if(s.type==='build'){
  for(const a of s.answers)check(E.evaluate(s,a).ok,where+' alternative');
  check(!E.evaluate(s,[]).ok,where+' empty rejected');check(!E.evaluate(s,['INJECTED']).ok,where+' foreign token rejected');
  check(!E.evaluate(s,s.answers[0].slice(0,-1)).ok,where+' incomplete rejected');
 }
}
const m=C.missions[0];const steps=m.steps.map((s,index)=>({index,attempts:[{correct:true}],hintLevel:0,transcript:false,demonstrated:false,audioCount:0,audioFinishedCount:0,completed:true}));
let r={steps,seenBefore:false,mode:'review',delayMs:72*3600000};
check(E.summarize(r,m).transfer,'fresh due transfer');r.seenBefore=true;check(!E.summarize(r,m).transfer,'repeated question not fresh');r.seenBefore=false;r.mode='preview';check(!E.summarize(r,m).formal&&!E.summarize(r,m).transfer,'preview excluded');r.mode='review';r.delayMs=0;check(!E.summarize(r,m).transfer,'early not delayed');r.delayMs=72*3600000;r.steps[0].hintLevel=1;check(!E.summarize(r,m).transfer,'hint disqualifies independent');
const d=C.missions.find(m=>m.skill==='detail').steps[0];const dr={attempts:[{correct:true}],hintLevel:0,audioCount:1,audioFinishedCount:0};check(!E.firstWithoutHelp(dr,d),'started but unfinished clip not pure listening');dr.audioFinishedCount=1;check(E.firstWithoutHelp(dr,d),'one completed normal playback');dr.audioCount=2;check(!E.firstWithoutHelp(dr,d),'replay counted as support');dr.audioCount=1;dr.transcript=true;check(!E.firstWithoutHelp(dr,d),'transcript counted as support');
console.log(JSON.stringify({status:'pass',assertions,missions:C.missions.length,steps:C.missions.reduce((a,m)=>a+m.steps.length,0)},null,2));
