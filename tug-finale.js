'use strict';
window.TugFinale=function({sound}){
  const $=s=>document.querySelector(s),D=TugDraw,key='skyclass-santa-finalist-draw-v2';let used=[],signature='',selected=null,drawing=false;
  const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  try{const old=JSON.parse(localStorage.getItem(key)||'{}');if(Array.isArray(old.used)){used=old.used;signature=String(old.signature||'');}if([26,27].includes(old.count))$('#class-count').value=String(old.count);if(typeof old.names==='string')$('#class-names').value=old.names.slice(0,2400);}catch{}
  const roster=()=>D.roster($('#class-count').value,$('#class-names').value);
  function refresh(){const r=roster(),s=JSON.stringify(r.map(p=>p.name));if(signature!==s){used=[];signature=s;selected=null;$('#start-match').disabled=true;$('#red-name').value='';$('#blue-name').value='';}const left=r.filter(p=>!used.includes(p.id)).length;$('#draw-progress').textContent=left===0?'Everyone has had a turn. The next draw starts a fresh cycle.':left+' of '+r.length+' students still waiting for a turn.';$('#class-grid').innerHTML=r.map(p=>`<span class="seat ${used.includes(p.id)?'already-drawn':''}" title="${esc(p.name)}">${p.seat}</span>`).join('');$('#draw-finalists').disabled=!$('#practice-ready').checked||drawing;}
  function save(){try{localStorage.setItem(key,JSON.stringify({used,signature,count:Number($('#class-count').value),names:$('#class-names').value.slice(0,2400)}));}catch{$('#draw-progress').textContent+=' Draw history cannot be saved in this browser.';}}
  const random=()=>{const a=new Uint32Array(1);crypto.getRandomValues(a);return a[0]/4294967296;};
  $('#practice-ready').onchange=refresh;$('#class-count').onchange=refresh;$('#class-names').oninput=refresh;
  $('#draw-finalists').onclick=()=>{if(drawing||!$('#practice-ready').checked)return;refresh();drawing=true;$('#draw-finalists').disabled=true;const r=roster(),pick=D.pick(r,used,random),dialog=$('#finalist-reveal');$('#finalist-accept').hidden=true;$('#reveal-status').textContent='The whole class is in the draw…';dialog.showModal();sound.say('draw');const began=performance.now();let tick=0;
    function spin(now){const age=now-began;if(age<6500){if(now-tick>85){tick=now;for(let i=0;i<2;i++)$('#draw-slot-'+i).textContent=r[Math.floor(random()*r.length)].name;sound.effect('tick');}requestAnimationFrame(spin);return;}
      selected=pick.players;used=pick.used;selected.forEach((p,i)=>{$('#draw-slot-'+i).textContent=p.name;$('#'+(i===0?'red':'blue')+'-name').value=p.name;});$('#reveal-status').textContent='Your two finalists! Class, cheer them on!';$('#finalist-accept').hidden=false;$('#start-match').disabled=false;drawing=false;save();refresh();sound.effect('finish');sound.say('finalists');
    }requestAnimationFrame(spin);
  };
  $('#finalist-reveal').addEventListener('cancel',e=>e.preventDefault());$('#finalist-accept').onclick=()=>{sound.stop();$('#finalist-reveal').close();$('#start-match').focus();};
  $('#preview-announcer').onclick=()=>{if(sound.isMuted()){sound.toggle();$('#sound').textContent='🔊 Sound on';$('#sound').setAttribute('aria-pressed','false');}sound.say('start');};
  refresh();return {ready:()=>!!selected,refresh};
};
