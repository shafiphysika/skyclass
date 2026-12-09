'use strict';
window.TugClassroom=function({onPlay}){
  const $=s=>document.querySelector(s),P=TugPairs,key='skyclass-tug-classroom-v1';
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  let classes=[],saved={},current=null,roundIndex=0,order=[],matches=[],referee=null,results={},owner=null;
  $('#teacher-class').innerHTML='<option value="manual">Student numbers / paste names</option>'+classes.map(c=>`<option value="${esc(c.id)}">${esc(c.name)} · ${c.students.length} students</option>`).join('');
  const initial=classes.find(c=>c.id===saved.classId)||classes.find(c=>/(^|\D)607(\D|$)/.test(c.name));$('#teacher-class').value=initial?.id||'manual';
  const getRoster=()=>current?current.students:TugDraw.roster($('#class-count').value,$('#class-names').value);
  const getName=()=>current?.name||'Class '+$('#class-count').value;
  const getId=()=>current?.id||'manual';
  const shuffle=a=>{const b=a.slice();for(let i=b.length-1;i>0;i--){const r=new Uint32Array(1);crypto.getRandomValues(r);const j=Math.floor(r[0]/4294967296*(i+1));[b[i],b[j]]=[b[j],b[i]];}return b;};
  function save(){if(!owner)return;try{saved.classId=getId();saved.rounds=saved.rounds||{};saved.rounds[getId()]={index:roundIndex,order:order.map(s=>s.id),results};localStorage.setItem(key+'-'+owner,JSON.stringify(saved));}catch{}}
  function choose(){current=classes.find(c=>c.id===$('#teacher-class').value)||null;const r=getRoster(),old=saved.rounds?.[getId()];const valid=old&&Array.isArray(old.order)&&old.order.length===r.length&&old.order.every(id=>r.some(s=>s.id===id));order=valid?old.order.map(id=>r.find(s=>s.id===id)):shuffle(r);roundIndex=valid?Math.max(0,Math.min(119,Number(old.index)||0)):0;results=valid&&old.results&&typeof old.results==='object'?old.results:{};$('#manual-roster').hidden=!!current;$('#class-roster-note').textContent=current?current.name+' · '+r.length+' saved student names loaded.':'Choose a saved class, or use numbers and your own list. Open Skyclass on this teacher device first if your classes are missing.';$('#class-pair-note').textContent=Math.floor(r.length/2)+' pairs can compete at the same time'+(r.length%2?', with one rotating referee.':'.');save();document.dispatchEvent(new Event('tug-class-changed'));}
  function qr(url){const q=qrcode(0,'M');q.addData(url);q.make();return q.createDataURL(4,16);}
  function renderBoard(){const r=getRoster();if(order.length!==r.length||order.some(s=>!r.some(p=>p.id===s.id))){order=shuffle(r);roundIndex=0;results={};}const group=P.round(order,roundIndex);referee=group.referee;matches=group.pairs.map((players,i)=>({id:'r'+(roundIndex+1)+'p'+(i+1),className:getName(),round:roundIndex+1,players}));$('#pair-board-title').textContent=getName()+' · Pair round '+(roundIndex+1);$('#pair-board-note').textContent=matches.length+' pairs play simultaneously. Each pair shares one iPad. Scan your pair’s QR to open your own match.';$('#referee-note').textContent=referee?referee.name+' is the referee this round. Next round rotates the referee and opponents.':'Everyone has an opponent. Next round changes the pairs.';
    $('#pair-cards').innerHTML=matches.map((m,i)=>{const url=P.url(location.origin+location.pathname,m);return `<article class="pair-card"><span class="eyebrow">PAIR ${i+1}</span><h3><span>${esc(m.players[0].name)}</span><small>VS</small><span>${esc(m.players[1].name)}</span></h3><button class="qr-button" data-zoom="${i}" aria-label="Show large QR for pair ${i+1}"><img src="${qr(url)}" alt="Pair ${i+1} game QR"></button><div class="row"><button data-play="${i}">Play this pair</button><button data-copy="${i}">Copy link</button></div><a class="pair-open" href="${esc(url)}" target="_blank" rel="noopener">Open match link ↗</a><label>Teacher records result<select data-result="${esc(m.id)}"><option value="">Not recorded</option><option value="0" ${results[m.id]==='0'?'selected':''}>${esc(m.players[0].name)} wins</option><option value="1" ${results[m.id]==='1'?'selected':''}>${esc(m.players[1].name)} wins</option><option value="draw" ${results[m.id]==='draw'?'selected':''}>Draw</option></select></label></article>`;}).join('');
    $('#pair-cards').querySelectorAll('[data-play]').forEach(b=>b.onclick=()=>{$('#pair-board').close();onPlay(matches[Number(b.dataset.play)]);});$('#pair-cards').querySelectorAll('[data-zoom]').forEach(b=>b.onclick=()=>{const i=Number(b.dataset.zoom),m=matches[i];$('#large-pair-title').textContent='Pair '+(i+1)+': '+m.players.map(p=>p.name).join(' vs ');$('#large-pair-qr').src=qr(P.url(location.origin+location.pathname,m));$('#pair-qr-dialog').showModal();});$('#pair-cards').querySelectorAll('[data-copy]').forEach(b=>b.onclick=async()=>{try{await navigator.clipboard.writeText(P.url(location.origin+location.pathname,matches[Number(b.dataset.copy)]));b.textContent='Copied ✓';}catch{b.textContent='Use the QR instead';}});$('#pair-cards').querySelectorAll('[data-result]').forEach(s=>s.onchange=()=>{results[s.dataset.result]=s.value;save();});save();
  }
  $('#teacher-class').onchange=choose;$('#class-count').addEventListener('change',choose);$('#class-names').addEventListener('change',choose);
  $('#create-pairs').onclick=()=>{renderBoard();$('#pair-board').showModal();};$('#next-pair-round').onclick=()=>{roundIndex++;renderBoard();};$('#pair-board-close').onclick=()=>$('#pair-board').close();$('#pair-qr-close').onclick=()=>$('#pair-qr-dialog').close();$('#print-pairs').onclick=()=>window.print();
  $('#download-pairs').onclick=()=>{const cell=v=>'"'+String(v).replace(/^[=+@\-\t\r]/,"'$&").replace(/"/g,'""')+'"';const rows=[['Class','Round','Pair','Red player','Blue player','Teacher recorded result'],...matches.map((m,i)=>[getName(),roundIndex+1,i+1,m.players[0].name,m.players[1].name,results[m.id]==='draw'?'Draw':['0','1'].includes(results[m.id])?m.players[Number(results[m.id])].name:'Not recorded'])];if(referee)rows.push([getName(),roundIndex+1,'Referee',referee.name,'','']);const blob=new Blob(['\uFEFF'+rows.map(r=>r.map(cell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='Santa_Class_Pair_Round.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
  choose();
  const config=window.SKY_CONFIG;
  if(window.supabase&&config?.supabaseUrl&&config.supabaseKey){
    const client=window.supabase.createClient(config.supabaseUrl,config.supabaseKey);
    let epoch=0;
    client.auth.onAuthStateChange((event)=>{if(event!=='SIGNED_OUT')return;epoch++;owner=null;classes=[];saved={};$('#teacher-class').replaceChildren(new Option('Student numbers / paste names','manual'));choose();if($('#pair-board').open)$('#pair-board').close();if($('#pair-qr-dialog').open)$('#pair-qr-dialog').close();$('#pair-cards').replaceChildren();});
    (async()=>{
      const seen=epoch,{data,error}=await client.auth.getUser();if(error||!data.user||epoch!==seen)return;
      const {data:school,error:failure}=await client.from('sky_schools').select('state').eq('owner',data.user.id).maybeSingle();
      if(failure||epoch!==seen)return;
      owner=data.user.id;classes=P.classes(school?.state||{});
      try{saved=JSON.parse(localStorage.getItem(key+'-'+owner)||'{}')||{};}catch{}
      const select=$('#teacher-class');select.append(...classes.map(c=>new Option(`${c.name} · ${c.students.length} students`,c.id)));
      if(classes.some(c=>c.id===saved.classId))select.value=saved.classId;
      choose();
    })().catch(()=>{});
  }
  return{roster:getRoster,name:getName,id:getId,invitation:()=>P.decode(location.hash)};
};
