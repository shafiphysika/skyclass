'use strict';
window.TugFinale=function({sound,classroom}){
  const $=s=>document.querySelector(s),D=TugDraw,key='skyclass-rudolph-finalist-draw-v3';let used=[],signature='',selected=null,drawing=false,scope='',scopes={},assigned=null;
  const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  try{const old=JSON.parse(localStorage.getItem(key)||'{}');if(old.scopes&&typeof old.scopes==='object'&&!Array.isArray(old.scopes))scopes=old.scopes;}catch{}
  const roster=()=>classroom.roster();
  function refresh(){const r=roster(),nextScope=classroom.id(),s=JSON.stringify(r.map(p=>[p.id,p.name]));if(nextScope!==scope){scope=nextScope;const old=scopes[scope]||{};used=Array.isArray(old.used)?old.used:[];signature=String(old.signature||'');selected=null;assigned=null;}
    if(signature!==s){used=[];signature=s;selected=null;assigned=null;}if(!selected){$('#start-match').disabled=true;$('#red-name').value='';$('#blue-name').value='';}
    const left=r.filter(p=>!used.includes(p.id)).length;$('#draw-progress').textContent=left===0?'Everyone has had a turn. The next draw starts a fresh cycle.':left+' of '+r.length+' students still waiting for a turn.';$('#class-grid').innerHTML=r.map(p=>`<span class="seat ${used.includes(p.id)?'already-drawn':''}" title="${esc(p.name)}">${p.seat}</span>`).join('');$('#draw-finalists').disabled=!$('#practice-ready').checked||drawing;
  }
  function save(){try{scopes[scope]={used,signature};localStorage.setItem(key,JSON.stringify({scopes}));}catch{$('#draw-progress').textContent+=' Draw history cannot be saved in this browser.';}}
  const random=()=>{const a=new Uint32Array(1);crypto.getRandomValues(a);return a[0]/4294967296;};
  $('#practice-ready').onchange=refresh;$('#class-count').onchange=refresh;$('#class-names').oninput=refresh;document.addEventListener('tug-class-changed',refresh);
  $('#draw-finalists').onclick=()=>{if(drawing||!$('#practice-ready').checked)return;refresh();drawing=true;assigned=null;$('#draw-finalists').disabled=true;const r=roster(),pick=D.pick(r,used,random),dialog=$('#finalist-reveal');$('#finalist-accept').hidden=true;$('#reveal-status').textContent=classroom.name()+': the whole class is in the draw…';dialog.showModal();sound.say('draw');const began=performance.now();let tick=0;
    function spin(now){if(now-began<6500){if(now-tick>85){tick=now;for(let i=0;i<2;i++)$('#draw-slot-'+i).textContent=r[Math.floor(random()*r.length)].name;sound.effect('tick');}requestAnimationFrame(spin);return;}
      selected=pick.players;used=pick.used;selected.forEach((p,i)=>{$('#draw-slot-'+i).textContent=p.name;$('#'+(i===0?'red':'blue')+'-name').value=p.name;});$('#reveal-status').textContent='Your two finalists! Class, cheer them on!';$('#finalist-accept').hidden=false;$('#start-match').disabled=false;drawing=false;save();refresh();sound.say('finalists');sound.effect('finish');
    }requestAnimationFrame(spin);
  };
  function assign(p){assigned=p;selected=p.players;document.body.classList.add('pair-match');$('#setup-title').textContent=p.className+' · Pair match';$('#setup-intro').textContent='Two players, one iPad. Read your own side and answer to pull!';selected.forEach((s,i)=>$('#'+(i===0?'red':'blue')+'-name').value=s.name);$('#start-match').disabled=false;$('#start-match').textContent='Start this pair match! →';$('#back-to-class').hidden=!!classroom.invitation();}
  $('#back-to-class').onclick=()=>{assigned=null;selected=null;document.body.classList.remove('pair-match');$('#setup-title').textContent='Choose your class and final challengers';$('#setup-intro').textContent='Play whole-class pair rounds first. Then draw two students for the class final!';$('#start-match').textContent='Start the finalist showdown! →';refresh();};
  $('#finalist-reveal').addEventListener('cancel',e=>e.preventDefault());$('#finalist-accept').onclick=()=>{sound.stop();$('#finalist-reveal').close();$('#start-match').focus();};
  $('#preview-announcer').onclick=()=>{if(sound.isMuted()){sound.toggle();$('#sound').textContent='🔊 Sound on';$('#sound').setAttribute('aria-pressed','false');}sound.say('start');};
  refresh();return{ready:()=>!!selected,refresh,assign,info:()=>assigned?{className:assigned.className,phase:'Pair round',round:assigned.round,pairId:assigned.id}:{className:classroom.name(),phase:'Class final',round:0,pairId:''}};
};
