window.TugSound=function(){
  'use strict';
  const words={start:'Tug of war is starting! Red side! Blue side! Get ready to pull!',draw:'Class finale! Who will be our two finalists? Let the lucky draw begin!',finalists:'Our two finalists are ready! Everyone, cheer them on!',win:'What a pull! We have a winner! Amazing teamwork!',tie:'An incredible tie! A big cheer for both finalists!'};
  const clips=Object.fromEntries(Object.keys(words).map(k=>{const a=new Audio('tug-announce-'+k+'.mp3');a.preload='auto';a.id='tug-audio-'+k;a.hidden=true;document.body.append(a);return[k,a];}));
  let muted=false,ctx=null,bed=null,friction=null;try{muted=localStorage.getItem('skyclass-santa-tug-muted-v2')==='true';}catch{}
  function unlock(){const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;if(!ctx){ctx=new AC();bed=ctx.createGain();bed.gain.value=0;bed.connect(ctx.destination);friction=ctx.createOscillator();friction.type='triangle';friction.frequency.value=74;friction.connect(bed);friction.start();}if(ctx.state==='suspended')ctx.resume().catch(()=>{});}
  function stop(){Object.values(clips).forEach(a=>{a.pause();a.currentTime=0;});if('speechSynthesis'in window)speechSynthesis.cancel();if(bed&&ctx)bed.gain.setTargetAtTime(0,ctx.currentTime,.05);}
  function say(k){stop();if(muted||!clips[k])return;unlock();let failed=false;const fallback=()=>{if(failed||muted)return;failed=true;if('speechSynthesis'in window){const u=new SpeechSynthesisUtterance(words[k]);u.lang='en-US';u.rate=1.03;speechSynthesis.speak(u);}};clips[k].onerror=fallback;clips[k].play().catch(fallback);}
  function tone(freq,when,duration,volume=.12,type='sine'){if(!ctx)return;const o=ctx.createOscillator(),g=ctx.createGain();o.type=type;o.frequency.value=freq;g.gain.setValueAtTime(.0001,when);g.gain.exponentialRampToValueAtTime(volume,when+.012);g.gain.exponentialRampToValueAtTime(.0001,when+duration);o.connect(g);g.connect(ctx.destination);o.start(when);o.stop(when+duration+.01);}
  function effect(k){if(muted)return;unlock();if(!ctx)return;const t=ctx.currentTime;if(k==='whistle'){tone(1800,t,.18,.09);tone(2300,t+.19,.32,.1);}else if(k==='tick'){tone(660,t,.045,.04,'triangle');}else if(k==='retry'){tone(260,t,.15,.05);}else if(k==='finish'){[523,659,784,1047].forEach((f,i)=>tone(f,t+i*.12,.34,.1));}else{[659,880,1047].forEach((f,i)=>tone(f,t+i*.07,.18,.07));}}
  function update(active,force){if(!ctx||!bed)return;const time=ctx.currentTime;bed.gain.setTargetAtTime(active&&!muted?.006+Math.min(1,force/90)*.011:0,time,.15);friction.frequency.setTargetAtTime(64+force*.35+Math.sin(time*8)*7,time,.15);}
  function toggle(){muted=!muted;stop();try{localStorage.setItem('skyclass-santa-tug-muted-v2',String(muted));}catch{}if(!muted)effect('success');return muted;}
  return {say,effect,stop,update,toggle,isMuted:()=>muted};
};

