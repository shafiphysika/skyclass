(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.SantaCore=factory();})(typeof globalThis!=='undefined'?globalThis:this,function(){
 'use strict';
 const MISSIONS=[
  {key:'reading',icon:'📖',title:'Chimney Detectives',skill:'Reading',task:'Find the story clues.',total:14,kind:'quiz',chapter:0},
  {key:'listening',icon:'🎧',title:'Moonlight Sounds',skill:'Listening',task:'Listen for the magic words.',total:8,kind:'quiz',chapter:0},
  {key:'vocabulary',icon:'🎁',title:'Secret Word Gifts',skill:'Vocabulary',task:'Unwrap eight word meanings.',total:8,kind:'quiz',chapter:0},
  {key:'writing',icon:'✏️',title:'Elf Word Workshop',skill:'Writing',task:'Repair the missing story words.',total:16,kind:'quiz',chapter:1},
  {key:'sequence',icon:'🛷',title:'Christmas Story Trail',skill:'Sequencing',task:'Put the night back in order.',total:8,kind:'quiz',chapter:1},
  {key:'mission',icon:'💛',title:'Kindness Cabin',skill:'Kindness',task:'Choose how a helpful hero acts.',total:6,kind:'quiz',chapter:1},
  {key:'speaking',icon:'🎤',title:'Santa’s Voice Studio',skill:'Speaking',task:'Practise six speaking challenges.',total:6,kind:'practice',chapter:2},
  {key:'team',icon:'🤝',title:'Sleigh Crew Challenge',skill:'Teamwork',task:'Take turns and solve story clues.',total:14,kind:'quiz',chapter:2},
  {key:'memory',icon:'🃏',title:'The Lost Gift Chest',skill:'Bonus memory',task:'Find eight magic word pairs.',total:8,kind:'memory',chapter:2}
 ];
 const byKey=Object.fromEntries(MISSIONS.map(m=>[m.key,m]));
 const number=(v,min,max)=>Math.max(min,Math.min(max,Number.isFinite(Number(v))?Number(v):min));
 const text=(v,n)=>String(v||'').replace(/[\u0000-\u001f]/g,'').trim().slice(0,n);
 function newProfile(name,avatar){return {id:'p'+Date.now().toString(36)+Math.random().toString(36).slice(2,9),name:text(name,32)||'Snow Fox',avatar:['fox','owl','bear','rabbit'].includes(avatar)?avatar:'fox',results:{},drafts:{}};}
 function cleanRun(run,m){
  if(!run||typeof run!=='object'||!text(run.id,80)||Number(run.total)!==m.total)return null;
  const score=number(run.score,0,m.total),ratio=score/m.total;
  return {id:text(run.id,80),score,total:m.total,coins:20+Math.round(ratio*80),stars:ratio>=.9?3:ratio>=.7?2:1,seconds:Math.round(number(run.seconds,0,7200)),finishedAt:Number.isFinite(Date.parse(run.finishedAt))?new Date(run.finishedAt).toISOString():new Date().toISOString()};
 }
 function finish(profile,key,run){
  const m=byKey[key];if(!m)throw Error('Unknown mission');const next=cleanRun(run,m);if(!next)throw Error('Invalid mission result');
  const result=profile.results[key]||{best:null,attempts:[],count:0};
  if(result.attempts.some(a=>a.id===next.id))return {delta:0,best:result.best,duplicate:true};
  const before=result.best?.coins||0;result.attempts.push(next);result.attempts=result.attempts.slice(-20);result.count=(result.count||0)+1;
  if(!result.best||next.score>result.best.score)result.best=next;
  profile.results[key]=result;delete profile.drafts[key];return {delta:(result.best.coins-before),best:result.best,duplicate:false};
 }
 function normalize(input){
  let value=input;try{if(typeof input==='string')value=JSON.parse(input);}catch{return {version:2,active:null,profiles:[]};}
  const store={version:2,active:null,profiles:[]};if(!value||!Array.isArray(value.profiles))return store;
  for(const p of value.profiles.slice(0,60)){
   if(!p||!text(p.id,80)||store.profiles.some(q=>q.id===p.id))continue;
   const clean=newProfile(p.name,p.avatar);clean.id=text(p.id,80);
   for(const m of MISSIONS){
    const saved=p.results?.[m.key];if(saved&&Array.isArray(saved.attempts)){
     const runs=saved.attempts.map(r=>cleanRun(r,m)).filter(Boolean);
     const best=cleanRun(saved.best,m);if(best&&(runs.some(r=>r.id===best.id)||Number(saved.count)>=20))runs.push(best);
     for(const r of runs)finish(clean,m.key,r);
     if(clean.results[m.key])clean.results[m.key].count=Math.max(clean.results[m.key].count,Math.round(number(saved.count,0,10000)));
    }
    const d=p.drafts?.[m.key];if(d&&typeof d==='object'&&!Array.isArray(d)){
     const encoded=JSON.stringify(d);if(encoded.length<40000)clean.drafts[m.key]=JSON.parse(encoded);
    }
   }
   store.profiles.push(clean);
  }
  store.active=store.profiles.some(p=>p.id===value.active)?value.active:null;return store;
 }
 function merge(older,incoming){
  const a=normalize(older),b=normalize(incoming),out={version:2,active:b.active,profiles:[]};
  for(const id of new Set([...a.profiles,...b.profiles].map(p=>p.id))){
   const left=a.profiles.find(p=>p.id===id),right=b.profiles.find(p=>p.id===id);
   if(!left||!right){out.profiles.push(right||left);continue;}
   const p=newProfile(right.name,right.avatar);p.id=id;
   for(const m of MISSIONS){
    const l=left.results[m.key],r=right.results[m.key];
    const all=[...(l?.attempts||[]),...(r?.attempts||[]),l?.best,r?.best].filter(Boolean);
    const unique=[...new Map(all.map(run=>[run.id,run])).values()].sort((a,b)=>Date.parse(a.finishedAt)-Date.parse(b.finishedAt));
    for(const run of unique)finish(p,m.key,run);
    if(p.results[m.key])p.results[m.key].count=Math.max(p.results[m.key].count,l?.count||0,r?.count||0);
    const dl=left.drafts[m.key],dr=right.drafts[m.key];
    const draft=!dl?dr:!dr?dl:Number(dl.updatedAt||0)>Number(dr.updatedAt||0)?dl:dr;
    if(draft&&!all.some(run=>run.id===draft.id))p.drafts[m.key]=draft;
   }
   out.profiles.push(p);
  }
  return out;
 }
 function stats(p){
  const rows=report(p),done=rows.filter(r=>r.done),coins=done.reduce((s,r)=>s+r.coins,0),stars=done.reduce((s,r)=>s+r.stars,0);
  return {completed:done.length,coins,stars,rank:done.length===9?'Christmas Hero':done.length>=6?'Sleigh Captain':done.length>=3?'Magic Helper':'Gift Explorer',badges:[done.length>=3,done.length>=6,done.length>=9],next:MISSIONS.find(m=>!p.results[m.key]?.best)?.key||null};
 }
 function report(p){return MISSIONS.map(m=>{
  const r=p.results?.[m.key],b=r?.best;return {...m,done:!!b,score:b?.score||0,coins:b?.coins||0,stars:b?.stars||0,attempts:r?.count||r?.attempts?.length||0,seconds:r?.attempts?.reduce((s,a)=>s+a.seconds,0)||0,scoreLabel:b?(m.kind==='practice'?`${b.score}/${m.total} practices`:m.kind==='memory'?`${Math.round(b.score/m.total*100)}% memory efficiency`:`${Number(b.score.toFixed(1))}/${m.total}`):'Not completed'};
 });}
 function csvCell(v){const s=String(v??'');return '"'+(/^[=+@\-\t\r]/.test(s)?"'":'')+s.replace(/"/g,'""')+'"';}
 return {MISSIONS,byKey,newProfile,finish,normalize,merge,stats,report,csvCell};
});
