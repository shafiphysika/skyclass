(()=>{
  'use strict';
  const $=s=>document.querySelector(s),C=TugCore,scene=TugScene($('#field')),A=TugSound();
  const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const shuffle=a=>{const b=a.slice();for(let i=b.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[b[i],b[j]]=[b[j],b[i]];}return b;};
  const bank=[...SANTA_DATA.quiz,...SANTA_DATA.vocabulary.map(([word,meaning],i,a)=>({q:'What does “'+word+'” mean?',options:[meaning,a[(i+2)%a.length][1],a[(i+5)%a.length][1]],answer:0}))];
  const storeKey='skyclass-santa-tug-v1';let state=C.create(),mode='setup',names=['Santa Crew','Snow Crew'],decks=[[],[]],view=[null,null],lastFrame=0,count=3,lastResult=null,lastClock='',lastLead='',saved=true;
  function history(){try{const h=JSON.parse(localStorage.getItem(storeKey)||'[]');return Array.isArray(h)?h.filter(r=>r&&Array.isArray(r.names)&&Array.isArray(r.correct)&&Array.isArray(r.attempts)).slice(-20):[];}catch{return [];}}
  function labels(){names.forEach((name,i)=>{$('#name-'+i).textContent=name;$('#team-title-'+i).textContent=(i===0?'🎅 ':'❄️ ')+name;});$('.rope-state').setAttribute('aria-label','Rope position; left is '+names[0]+' and right is '+names[1]);}
  function configure(){
    mode='setup';A.pauseMusic();$('#pause').disabled=true;$('#setup').showModal();finale.refresh();$('#draw-finalists').focus();
  }
  $('#setup').addEventListener('cancel',e=>e.preventDefault());
  const classroom=TugClassroom({onPlay:p=>{finale.assign(p);$('#setup-form').requestSubmit();}});
  const finale=TugFinale({sound:A,classroom});
  $('#setup-form').onsubmit=e=>{
    e.preventDefault();if(!finale.ready())return;names=[$('#red-name').value.trim()||'Santa Crew',$('#blue-name').value.trim()||'Snow Crew'];
    state=C.create(Number($('#duration').value));view=[null,null];decks=[shuffle(bank),shuffle(bank)];labels();lastResult=null;lastClock='';lastLead='';
    $('#setup').close();$('#pause').disabled=false;$('#pause').textContent='Ⅱ Pause';$('#clock-label').textContent='Get ready!';$('#match-note').textContent='Read. Answer. Pull together!';
    $('#arena-message').textContent='TAKE YOUR SIDE. GRIP THE ROPE!';$('#countdown').hidden=false;count=7;mode='countdown';lastFrame=performance.now();A.armMusic();A.say('start');
    renderQuestion(0);renderQuestion(1);A.effect('success');
  };
  function getQuestion(i){const t=state.teams[i],round=t.question;if(round>0&&round%bank.length===0)decks[i]=shuffle(bank);const q=decks[i][round%bank.length];return {q:q.q,options:shuffle(q.options.map((text,j)=>({text,correct:j===q.answer}))),token:round};}
  function renderQuestion(i){
    if(!decks[i].length)return;
    const q=getQuestion(i);view[i]=q;$('#station-'+i).classList.remove('success','missed');$('#question-'+i).textContent=q.q;$('#round-'+i).textContent='QUESTION '+(q.token+1);
    $('#feedback-'+i).textContent=i===0?'Your answers pull ← left.':'Your answers pull right →.';
    $('#answers-'+i).innerHTML=q.options.map((o,j)=>`<button data-team="${i}" data-answer="${j}" ${mode==='playing'?'':'disabled'}><span>${'ABC'[j]}</span>${esc(o.text)}</button>`).join('');
    $('#answers-'+i).querySelectorAll('button').forEach(b=>b.onclick=()=>submit(i,Number(b.dataset.answer),q));
  }
  function submit(i,index,q){
    if(mode!=='playing'||view[i]!==q)return;const selected=q.options[index];if(!selected||!C.answer(state,i,q.token,selected.correct))return;
    const buttons=$('#answers-'+i).querySelectorAll('button');buttons.forEach((b,j)=>{b.disabled=true;if(q.options[j].correct)b.classList.add('correct');if(j===index&&!selected.correct)b.classList.add('wrong');});
    const card=$('#station-'+i);card.classList.remove('success','missed');void card.offsetWidth;card.classList.add(selected.correct?'success':'missed');
    $('#feedback-'+i).textContent=selected.correct?'💪 POWER PULL! Keep it going, '+names[i]+'!':'Good try! Answer: '+q.options.find(o=>o.correct).text;
    A.effect(selected.correct?'success':'retry');
  }
  function setPaused(){if(!['playing','countdown'].includes(mode))return;pausedMode=mode;mode='paused';$('#pause-dialog').showModal();A.pauseMusic();A.stop();$('#resume').focus();}
  let pausedMode='playing';$('#pause').onclick=setPaused;
  $('#resume').onclick=()=>{$('#pause-dialog').close();lastFrame=performance.now();A.armMusic();mode=pausedMode;};
  $('#pause-dialog').addEventListener('cancel',e=>{e.preventDefault();$('#resume').click();});
  $('#new-match').onclick=()=>{$('#pause-dialog').close();configure();};
  $('#end-match').onclick=()=>{$('#pause-dialog').close();state.manual=true;C.finish(state);finish();};
  document.addEventListener('visibilitychange',()=>{if(document.hidden)setPaused();});
  function soundLabel(){const muted=A.isMuted();$('#sound').setAttribute('aria-pressed',String(muted));$('#sound').textContent=muted?'🔇 Sound off':'🔊 Sound on';}soundLabel();
  $('#sound').onclick=()=>{A.toggle();soundLabel();};
  function musicLabel(){const on=A.musicEnabled();$('#music').textContent=on?'🎵 Music on':'🎵 Music off';$('#music').setAttribute('aria-pressed',String(on));}musicLabel();
  $('#music').onclick=()=>{A.toggleMusic();musicLabel();};$('#preview-music').onclick=()=>{A.previewMusic();musicLabel();soundLabel();};$('#music-volume').value=String(A.volume()*100);$('#music-volume').oninput=e=>A.setVolume(Number(e.target.value)/100);
  $('#fullscreen').onclick=async()=>{try{if(document.fullscreenElement){await document.exitFullscreen();}else if(document.documentElement.requestFullscreen){await document.documentElement.requestFullscreen();}else{$('#instruction').textContent='For a larger view on this iPad, rotate to landscape.';}}catch{$('#instruction').textContent='Try landscape view for a larger arena.';}};
  document.addEventListener('fullscreenchange',()=>{$('#fullscreen').textContent=document.fullscreenElement?'⛶ Exit full screen':'⛶ Full screen';});
  function finish(){
    if(mode==='result')return;mode='result';$('#pause').disabled=true;$('#countdown').hidden=true;
    A.pauseMusic();const winner=state.winner;lastResult={...finale.info(),at:new Date().toISOString(),names:names.slice(),correct:state.teams.map(t=>t.correct),attempts:state.teams.map(t=>t.attempts),winner,seconds:Math.round(Number($('#duration').value)-state.remaining),reason:state.manual?'teacher':state.remaining===0?'time':'line'};
    try{const h=history();h.push(lastResult);localStorage.setItem(storeKey,JSON.stringify(h.slice(-20)));saved=true;}catch{saved=false;}
    $('#result-title').textContent=winner==='draw'?'A brilliant team tie!':names[winner]+' wins!';
    $('#result-reason').textContent=winner==='draw'?'Both crews held the rope in balance. Great teamwork!':state.manual?'Round ended. '+names[winner]+' had the lead.':state.remaining===0?'Time’s up! '+names[winner]+' had the lead.':'The ribbon crossed your finish line. What a pull!';
    $('#arena-message').textContent=winner==='draw'?'GREAT TEAMWORK!':names[winner].toUpperCase()+' WINS!';$('#clock-label').textContent='Match complete';
    $('#result-scores').innerHTML=state.teams.map((t,i)=>`<div><h3>${i===0?'🎅':'❄️'} ${esc(names[i])}</h3><b>${t.correct}</b>correct answers<small>${t.attempts} attempts · ${t.attempts?Math.round(t.correct/t.attempts*100):0}% accuracy</small></div>`).join('');
    $('#saved-note').textContent=saved?'✓ Match report saved on this device. No class points were changed.':'This browser could not save. Download the match report before leaving.';
    $('#result').showModal();$('#rematch').focus();A.say(state.winner==='draw'?'tie':'win');A.effect('finish');
  }
  $('#result').addEventListener('cancel',e=>e.preventDefault());$('#rematch').onclick=()=>{$('#result').close();configure();};$('#return-map').onclick=()=>{location.href='santa-surprise';};
  $('#download').onclick=()=>{if(!lastResult)return;const r=lastResult;const cell=v=>'"'+String(v).replace(/^[=+@\-\t\r]/,"'$&").replace(/"/g,'""')+'"';const rows=[['Santa Snowdown match report',r.at],['Winner',r.winner==='draw'?'Draw':r.names[r.winner]],['Class',r.className||''],['Phase',r.phase||''],['Round',r.round||''],['Elapsed seconds',r.seconds],['Team','Correct answers','Attempts','Accuracy']];r.names.forEach((name,i)=>rows.push([name,r.correct[i],r.attempts[i],(r.attempts[i]?Math.round(r.correct[i]/r.attempts[i]*100):0)+'%']));const blob=new Blob(['\uFEFF'+rows.map(row=>row.map(cell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'});const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='Santa_Tug_of_War_Report.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
  $('#results-link').onclick=()=>{const h=history();$('#history-list').innerHTML=h.length?h.slice().reverse().map(r=>`<article><b>${esc(r.names[0])} ${esc(r.correct[0])} — ${esc(r.correct[1])} ${esc(r.names[1])}</b><br>${esc(r.winner==='draw'?'Draw':(r.names[r.winner]||'Team')+' wins')} · ${esc(new Date(r.at).toLocaleString())}</article>`).join(''):'<p>Your completed matches will appear here.</p>';$('#history').showModal();};$('#history-close').onclick=()=>$('#history').close();
  function hud(){
    const seconds=Math.ceil(state.remaining),clock=Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');if(clock!==lastClock){$('#clock').textContent=clock;lastClock=clock;$('.clock').classList.toggle('urgent',seconds<=15);}
    state.teams.forEach((t,i)=>{$('#score-'+i).textContent=t.correct;$('#tries-'+i).textContent=t.attempts;$('#force-'+i).style.width=Math.min(100,t.force/65*100)+'%';});
    const lead=Math.abs(state.position)<.025?'The rope is balanced':names[state.position<0?0:1]+' is pulling ahead!';if(lead!==lastLead){$('#lead').textContent=lead;lastLead=lead;}
    $('.rope-state').setAttribute('aria-valuenow',Math.round(state.position*100));
  }
  function frame(now){
    const dt=Math.max(0,lastFrame?(now-lastFrame)/1000:0);lastFrame=now;
    if(mode==='countdown'){count-=dt;$('#countdown').textContent=count>3?'GRIP THE ROPE!':Math.ceil(count)>0?Math.ceil(count):'PULL!';if(count<=-.55){mode='playing';A.effect('whistle');$('#countdown').hidden=true;$('#clock-label').textContent='Keep pulling!';$('#arena-message').textContent='ANSWER TO POWER YOUR PULL!';document.querySelectorAll('.answers button').forEach(b=>b.disabled=false);}}
    if(mode==='playing'){C.advance(state,dt);if(state.winner!==null)finish();else state.teams.forEach((team,i)=>{if(view[i]&&view[i].token!==team.question&&team.cooldown===0)renderQuestion(i);});}
    A.update(mode==='playing',state.teams[0].force+state.teams[1].force);hud();scene.draw(state,mode==='paused'?frozenTime:now/1000,mode);if(mode!=='paused')frozenTime=now/1000;requestAnimationFrame(frame);
  }
  let frozenTime=0;configure();const invitation=classroom.invitation();if(invitation)finale.assign(invitation);requestAnimationFrame(frame);
})();

