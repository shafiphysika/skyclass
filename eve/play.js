const $=id=>document.getElementById(id),ui=$('ui'),cfg=SKY_CONFIG,db=window.supabase?.createClient(cfg.supabaseUrl,cfg.supabaseKey,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}})
const icons=['🛷','🎧','🎁','🧦','🔎','🔥','🛡️','🪢'],hats=['🎀','🤠','👑','🎩','🎓','🧢','🪖','🎅','🦄'],url=new URLSearchParams(location.search)
let code,user,guest=false,m=-1,i=0,mask=0,done={},busy=false,hat=0,jump=-2000,shield=false,channel,players={},game='',team=0,peer=0,stream,rec,clip,ctx,muted=false,run=0,mode='',win=false
const btn=(s,f,c='')=>'<button class="'+c+'" onclick="'+f+'">'+s+'</button>',esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;'),mix=a=>[...a].sort(()=>Math.random()-.5),count=n=>n.toString(2).split('1').length-1,points=n=>n>=160?1+(count(n%32)>=4):0,total=()=>Object.values(done).reduce((s,n)=>s+points(n),0),key=()=>guest?'sample':'eve-'+user.class.id+'-'+user.student.id
let intro=new Audio('eve/speech/intro.mp3')
function sound(hz,length=.16,type='sine',finish=hz,delay=0,level=.06){
 if(muted)return
 ctx??=new (window.AudioContext||window.webkitAudioContext)();if(ctx.state==='suspended')ctx.resume()
 const o=ctx.createOscillator(),v=ctx.createGain(),t=ctx.currentTime+delay
 o.type=type;o.frequency.setValueAtTime(hz,t);o.frequency.exponentialRampToValueAtTime(finish,t+length)
 o.connect(v);v.connect(ctx.destination);v.gain.setValueAtTime(.0001,t);v.gain.linearRampToValueAtTime(level,t+.01);v.gain.exponentialRampToValueAtTime(.0001,t+length);o.start(t);o.stop(t+length+.01)
}
function tone(ok){(ok?[523,659,784,1047]:[392,330]).forEach((f,j)=>sound(f,.32,'sine',f,j*.085));sound(ok?175:190,.23,'triangle',ok?350:85)}
function narrate(k){voice.pause();intro.pause();if(muted)return;voice.src='eve/speech/'+k+'.mp3';voice.play().catch(()=>{if($('hint')&&voice.error)$('hint').textContent='Tap Listen · 點選重播'})}
function picture(n){let f=$('pin');if(!n)f.value='';else if(f.value.length<4)f.value+=n}

function login(){ui.innerHTML='<section><form><img src="eve/cover.jpg" alt="The Night Before Christmas"><h2>Christmas Eve Missions · 平安夜任務</h2><input id=uid placeholder="Student ID · 學生帳號" required autocapitalize=none autocomplete=username><input id=pin type=password placeholder="PIN · 密碼" required autocomplete=current-password maxlength=4><small>Tap your four secret pictures · 點選四個密碼圖案</small><div>'+Array.from('🐶🐱🦊🐼🐸🐵🦁🐰').map((pic,n)=>'<button type=button class=mini onclick="picture('+(n+1)+')">'+pic+'</button>').join('')+'<button type=button class=mini onclick="picture(0)">↺</button></div><button>Start 開始</button><small>Use your Skyclass card · Example: snowfox12</small><output id=msg></output></form>'+btn('Practice · 練習（不計分）','demo()','mini')+'</section>';document.querySelector('form').onsubmit=async e=>{e.preventDefault();if($('uid').value.trim().toLowerCase()==='demo-eve'){
if($('pin').value!=='1234'){$('msg').textContent='Check the demo picture order · 請確認順序';return}
guest=true;user={student:{name:'Christmas Explorer',points:0},class:{name:'Demo'}};enter();return}
$('msg').textContent='Checking…';try{code=await rpc('sky_user_login',{p_user:$('uid').value.trim().toLowerCase(),p_pin:$('pin').value});if(!code)throw Error('Check your ID and PIN · 請確認帳號及密碼');user=await rpc('sky_family_view',{p_code:code});if(user?.access!=='student'||!user.assign.some(a=>a.id==='eve26-0'))throw Error('Ask your teacher to activate Christmas Eve Missions · 請老師開啟遊戲');for(let n=0;n<8;n++){let v=user.homeResults?.['eve26-'+n]?.best||0;if(v)done[n]=v}enter()}catch(err){if($('msg'))$('msg').textContent=err.message}}}
async function rpc(name,args){let {data,error}=await db.rpc(name,args);if(error)throw Error('Skyclass unavailable · 請檢查網路');return data}
function demo(){guest=true;user={student:{name:'Practice',points:0},class:{name:'Demo'}};enter()}
function enter(){hat=Number(localStorage.getItem(key()))||0;intro.play().catch(()=>{});let n=Number(url.get('m'));if(n>=1&&n<=8)start(n-1);else home()}
function head(){return '<header>'+btn('🗺 Map','home()','mini')+esc(user.student.name)+' · '+esc(user.class.name)+' '+((guest?'Practice · ':'')+'★ '+total()+'/16')+btn('👤 Profile','profile()','mini')+btn(muted?'🔇':'🔊','mute(this)','mini')+btn('Exit','location.replace(location.pathname)','mini')+'</header>'}
function mute(b){muted=!muted;intro.pause();voice.pause();b.textContent=muted?'🔇':'🔊'}
function stop(){clearInterval(loop);voice.pause();run++;m=-1;busy=false;release();voice.pause();if(channel)db.removeChannel(channel);channel=null;game='';peer=0;mask=0;players={};mode=''}
function home(){stop();ui.innerHTML=head()+'<h1>Christmas Eve Missions</h1><small>Choose a mission · 選擇任務</small><article>'+names.map((s,n)=>btn('<b>'+icons[n]+'</b>'+ (n+1)+' · '+s+'<small>'+zh[n]+' · '+(done[n]>=160?'★ '+points(done[n])+'/2':Math.floor((done[n]||0)/32)+'/5')+'</small>','start('+n+')')).join('')+'</article>'}
function profile(){stop();ui.innerHTML=head()+'<section><h2>'+hats[hat]+' '+esc(user.student.name)+'</h2>Skyclass '+Number(user.student.points||0)+' · Christmas ★ '+total()+'/16 · 🪙 '+coins()+'<small>1 ★ Finish · 1 ★ Get 4/5 first try · 完成一分，答對四題再一分</small>'+hats.map((s,n)=>btn(n<=coins()/30?s:'🔒'+30*n,'wear('+n+')','mini')).join('')+'<table>'+names.map((s,n)=>{let v=done[n]||0;return '<tr><td>'+s+'</td><td>'+Array.from({length:5},(_,j)=>j>=Math.floor(v/32)?'○':v&(1<<j)?'✅':'❌').join(' ')+'</td><td>★ '+points(v)+'</td></tr>'}).join('')+'</table></section>'}
function bonus(){return Number(sessionStorage.getItem(key()+"-bonus"))||0}
function coins(){return bonus()+Object.values(done).reduce((s,n)=>s+10*count(n%32)+10*points(n),0)}
function wear(n){if(n<=coins()/30){hat=n;localStorage.setItem(key(),n);profile()}}
let practice=false
function start(n){stop();narrate('t'+n);m=n;let v=done[m]||0;practice=v>=160;i=practice?0:Math.floor(v/32);mask=practice?0:v%32;shield=false;ui.innerHTML=head()+'<aside></aside><section><h2>'+icons[n]+' '+names[n]+'</h2>'+tasks[n]+'<small>'+tips[n]+'</small>'+btn(practice?'Replay · 不計分':'Go!','begin()')+(n===7&&!guest?btn('Live class · 全班','lobby()'):'')+'</section>'}
function begin(){intro.pause();tone(true);mode='play';question()}
let target,choices,words,built=[],spoken=false
function question(){release();busy=false;spoken=false;win=false;let [p,...a]=clues[m][i].split('|');target=a[0];choices=mix(a);let html=''
if(m===3){words=mix(p.split(' '));built=[];html='<output id=line>…</output>'+words.map((w,n)=>btn(w,'addWord('+n+',this)')).join('')+btn('↺','question()','mini');p='Build the sentence · 排列句子'}
else if(m===5){html=btn('🎙 Record 錄音','record(this)')+btn('Say to a partner · 對同學說','reveal()','mini')+'<div id=playback></div><div id=options></div>'}
else html=options()
ui.innerHTML=head()+'<aside>'+(m===0?btn('⬆ Jump','leap()'):m===7?'<header id=score></header>':'')+'</aside><section>'+icons[m]+' '+names[m]+' · '+(i+1)+'/5 '+(practice?'Practice':'')+'<h2 id=prompt>'+ (m===1?'Listen · 聽一聽':p)+'</h2>'+btn('🔊 Listen','listen()','mini')+btn('繁中 Help','help()','mini')+'<output id=hint></output>'+html+'</section>'
listen();if(m===7)score()}
function options(){return choices.map((a,n)=>btn((m===2?'🔑 ':m===4?'🔍 ':m===6?'🛡️ ':'')+a,'answer('+n+')')).join('')}
let voice=new Audio()
function listen(){narrate('q'+(m*5+i))}
function help(){$('hint').textContent=hints[m*5+i];narrate('h'+(m*5+i))}
function addWord(n,b){b.disabled=true;built.push(words[n]);sound(290+60*built.length,.21,"triangle",680);$('line').textContent=built.join(' ');if(built.length===words.length)finish(built.join(' ')===clues[m][i],clues[m][i])}
function answer(n){finish(choices[n]===target,target)}
function release(){if(rec?.state==='recording')rec.stop();stream?.getTracks().forEach(t=>t.stop());if(clip)URL.revokeObjectURL(clip);clip=null}
function reveal(){if(rec?.state==='recording')rec.stop();$('prompt').textContent=clues[m][i].split('|')[0].replace(target,'_____');$('options').innerHTML=options()}
async function record(b){voice.pause();if(rec?.state==='recording'){rec.stop();return}let token=run;try{let s=await navigator.mediaDevices.getUserMedia({audio:true});if(token!==run||!b.isConnected){s.getTracks().forEach(t=>t.stop());return}stream=s;let r=rec=new MediaRecorder(s),parts=[];r.ondataavailable=e=>parts.push(e.data);r.onstop=()=>{s.getTracks().forEach(t=>t.stop());if(!b.isConnected)return;clip=URL.createObjectURL(new Blob(parts,{type:r.mimeType}));$('playback').innerHTML='<audio controls src="'+clip+'"></audio>';b.disabled=true;b.textContent='Recorded';reveal()};r.start();b.textContent='⏹ Stop';setTimeout(()=>{if(r.state==='recording')r.stop()},8000)}catch{stream?.getTracks().forEach(t=>t.stop());b.textContent='Use partner mode 請對同學說'}}
async function finish(ok,correct){if(busy)return;busy=true;voice.pause();release();voice.pause();win=ok;tone(ok);narrate(ok?'good':'oops');if(ok)mask|=1<<i;let value=(i+1)*32+mask
let d=document.createElement('dialog');ui.append(d);d.innerHTML='<b>'+(ok?'🎉':'💡')+'</b><h1>'+(ok?'Nice work!':'Keep going!')+'</h1>'+(ok?'答對了 · +10 🪙':'再加油 · '+correct)+'<p>'+hints[m*5+i]+'</p><output id=status></output>';d.showModal();d.oncancel=e=>e.preventDefault();if(game)broadcast('pull',{game,id:me,n:count(mask),end:i===4})
async function save(){try{if(!guest&&!practice){$('status').textContent='Saving…';if(!await rpc('sky_family_play',{p_code:code,p_assign:'eve26-'+m,p_score:value,p_total:191}))throw Error()}if(!practice)done[m]=value;$('status').textContent=guest||practice?'Practice · 練習':'✓ Skyclass';let next=document.createElement('button');next.textContent=i===4?'Finish · 完成':'Next →';next.onclick=()=>{d.remove();arcade(ok,()=>{if(++i<5)question();else complete()})};d.append(next)}catch{$('status').textContent='Not saved · 尚未儲存';let b=document.createElement('button');b.textContent='Retry save';b.onclick=()=>{b.remove();save()};d.append(b)}}save()}
function complete(){narrate('end');mode='end';ui.innerHTML=head()+'<aside></aside><section><h1>'+count(mask)+' / 5</h1>'+ (practice?'Practice':('★ '+points(done[m])+' / 2'))+'<p id=score></p>'+btn('My report','profile()')+btn('Map','home()')+'</section>';if(m===7)score()}

login()
const me=crypto.randomUUID(),world=$('world'),g=world.getContext('2d')
let roster=[],pulls={},ends={},stage=0,last=-1,sparks=0,combo=0
function broadcast(event,payload){channel?.send({type:'broadcast',event,payload})}
function lobby(){
if(channel)return
let room='eve26-'+user.class.id
channel=db.channel(room,{config:{presence:{key:me}}})
ui.innerHTML=head()+'<aside></aside><section><h2>Rope arena · 拔河</h2><p id=room>Connecting…</p><div id=go></div></section>'
channel.on('presence',{event:'sync'},()=>{if(game||!$('room'))return;roster=Object.keys(channel.presenceState()).sort();$('room').textContent=roster.length+' players · 同學到齊後再開始';$('go').innerHTML=roster.length>=2?btn('Pairs · 雙人','launch(0)')+btn('Teams · 全班','launch(1)')+btn('Draw two · 抽兩位','launch(2)'):''})
.on('broadcast',{event:'ready'},({payload})=>join(payload)).on('broadcast',{event:'pull'},({payload:p})=>{if(game===p.game&&roster.includes(p.id)){pulls[p.id]=Math.max(pulls[p.id]||0,Math.min(5,Number(p.n)||0));if(p.end)ends[p.id]=1;score()}})
.subscribe(async s=>{if(s==='SUBSCRIBED')await channel.track({ready:true});else if($('room'))$('room').textContent='Reconnect · 請重新連線'})
}
function launch(type){let p={ids:mix(roster),type,game:crypto.randomUUID()};broadcast('ready',p);join(p)}
function join(p){if(game||!channel||!p.ids.includes(me))return;game=p.game;let k=p.ids.indexOf(me);roster=p.type===2?p.ids.slice(0,2):p.type===1?p.ids:p.ids.slice(k-k%2,k-k%2+2);pulls={};ends={};team=roster.indexOf(me)%2;if(team<0){ui.innerHTML=head()+'<aside></aside><section>Final · 觀戰<p id=score></p></section>';score();return}begin()}
function score(){if(!$('score'))return;if(!game||roster.length===1){peer=Math.min(i,3);$('score').textContent='🔵 '+count(mask)+' — '+peer+' 🔴 CPU';return}
if(team>=0){pulls[me]=count(mask);if(i===5)ends[me]=1}
let avg=t=>{let a=roster.filter((_,j)=>j%2===t);return a.length?a.reduce((s,id)=>s+(pulls[id]||0),0)/a.length:Math.min(i,3)}
let a=avg(0),b=avg(1);peer=b-a+count(mask);$('score').textContent=(team<0?'Final':team?'You 🔴':'You 🔵')+' · '+a.toFixed(1)+' — '+b.toFixed(1)+(roster.every(id=>ends[id])?(a===b?' Tie!':a>b?' 🔵 wins!':' 🔴 wins!'):'')}
function disc(x,y,r,c){g.fillStyle=c;g.beginPath();g.arc(x,y,r,0,7);g.fill()}
function emoji(s,x,y,z){g.font=z+'px "Segoe UI Emoji","Apple Color Emoji",sans-serif';g.textAlign='center';g.fillText(s,x,y)}
function line(x,y,X,Y,w,c){g.strokeStyle=c;g.lineWidth=w;g.lineCap='round';g.beginPath();g.moveTo(x,y);g.lineTo(X,Y);g.stroke()}
function cookie(x,y,t,size,dir=1,rope=false){
 g.save();g.translate(x,y);g.scale(size*dir,size)
 const step=Math.sin(t*10),bounce=Math.abs(step)*4
 for(const side of [-1,1]){
  line(side*13,-5,side*18+step*side*7,19-bounce,8,'#9f502d')
  line(side*18+step*side*7,18-bounce,side*18+step*side*7+5,21-bounce,7,'#523228')
 }
 g.translate(0,-bounce)
 disc(-5,-10,19,'#b16b3c')
 disc(13,-32,18,'#c6854b')
 for(const side of [-1,1]){
  line(12+side*8,-45,12+side*14,-66,4,'#f0c180')
  line(12+side*12,-57,12+side*20,-62,3,'#f0c180')
 }
 disc(20,-36,3,'#2b1d25');disc(29,-29,6,'#ff5363')
 line(-2,-21,18,-20,5,dir<0?'#f74b69':'#4fe4ff')
 if(rope)line(5,-13,37,-6,6,'#b16b3c')
 g.restore()
}
let lastDraw=0;function draw(ms){
requestAnimationFrame(draw);if(ms-lastDraw<32)return;lastDraw=ms;let W=innerWidth,H=innerHeight,t=ms/1000;if(world.width!==W||world.height!==H){world.width=W;world.height=H}
let c=g.createLinearGradient(0,0,0,H);c.addColorStop(0,['#1b478d','#332085','#076790','#982e59','#342257','#7234ab','#154453','#2c4586'][m]||'#172451');c.addColorStop(1,['#fb8e73','#17eddb','#50cfcd','#ffc464','#a06a52','#ff86bd','#e57948','#88c8fe'][m]||'#5262b1');g.fillStyle=c;g.fillRect(0,0,W,H)
let zone=document.querySelector('aside')?.getBoundingClientRect(),y=zone?zone.bottom-40:H*.91,sz=Math.min(1.4,W/670,zone?zone.height/140:1)
disc(W*.82,120,48,'#ffefc7')
for(let j=0;j<16;j++){let x=(j*130-t*(m===0?45:7)+260000)%2080-100;emoji(['🌲','🌙','🎁','🧦','🏘️','🔥','🏠','🎄'][m]||'🎄',x,y+15,85+23*Math.sin(j*3))}
g.fillStyle='#ffffff40';g.fillRect(0,y+26,W,H)
for(let j=0;j<85;j++)disc((j*137+15*Math.sin(t+j)+W)%W,(j*83+t*(14+j%29))%H,1+j%3,'#ffffff99')
if(m===7){let mid=W*(.5+.042*(peer-count(mask)))+Math.sin(t*7)*6
for(let k of [-1,1])for(let j=0;j<3;j++)cookie(mid+k*W*(.12+j*.075)+Math.sin(t*7)*6,y,t+j*.12,sz*.84,-k,true)
line(mid-W*.31,y-6,mid+W*.31,y-6,10,'#784423');line(mid-W*.31,y-8,mid+W*.31,y-8,4,'#ffd78d');emoji('🚩',mid,y,38);return}
let x=W*(m<0?.5:.24),dy=0
if(m===0){let ox=W*(1-((t*.28)%1));emoji('🪵',ox,y+20,45);dy=Math.max(0,Math.sin(Math.min(1,(ms-jump)/750)*Math.PI))*85;if(Math.abs(ox-x)<7&&dy>25&&last!==Math.floor(t*.28)){last=Math.floor(t*.28);sparks=ms;tone(true)}if(ms-sparks<700)emoji('✨',x,y-95,38)}
if(m===1)for(let j=0;j<15;j++){let h=12+32*Math.abs(Math.sin(t*4+j));line(W*.42+j*W*.02,y-h,W*.42+j*W*.02,y+h,7,'#acefff')}
if(m===2){emoji('⛵',W*.51,y+Math.sin(t*3)*9,80);emoji(win?'💎':'🧰',W*.74,y,62)}
if(m===3){line(0,y+30,W,y+30,18,'#40235c');for(let j=0;j<8;j++)emoji('📦',(t*58+j*W/8)%W,y+23,32)}
if(m===4)for(let j=0;j<5;j++)emoji(j<i?'✅':'🔒',W*(.42+j*.1),y+5*Math.sin(t*3+j),32)
if(m===5)for(let j=0;j<6;j++)emoji('✨',W*.55+Math.cos(t+j)*60,y-35+Math.sin(t+j)*46,30)
if(m===6){emoji('🛡️',W*.43,y,72);emoji('🖐️',W*(.72+.16*Math.cos(t*2)),y,78)}
cookie(x,y-dy,t,sz)}
requestAnimationFrame(draw)

let loop
function leap(){jump=performance.now();sound(240,.34,'triangle',890)}

const challenges=['Jump over the log! · 跳過木頭','Repeat the melody · 依序重播旋律','Sail to the chest. Avoid rocks! · 避開礁石找寶箱','Pack the matching treat · 包裝相同的甜點','Find the matching clues · 找出相同線索','Light the stars in order · 按數字順序點亮星星','Stop the hungry hands · 點擊手掌保護餅乾','Pull when the flag is green · 綠色時拉繩']
function arcade(ok,advance){
 if(game||!ok){advance();return}
 voice.pause()
 const token=run
 ui.innerHTML=head()+'<aside></aside><section class=quest><h2>'+challenges[m]+'</h2><small id=goal>+5 🪙</small><div id=board></div><div id=controls></div><button class=mini id=skip>Skip · 跳過</button></section>'
 const field=$('board'),bar=$('controls'),note=$('goal')
 let ended=false,hit=0,time=performance.now(),life=2
 function later(fn,ms){setTimeout(()=>{if(!ended&&token===run&&field.isConnected)fn()},ms)}
 function end(won){if(ended)return;ended=true;clearInterval(loop);if(won){sessionStorage.setItem(key()+'-bonus',bonus()+5);tone(true);field.innerHTML='<b>✨ +5 🪙 ✨</b>';bar.innerHTML='';note.textContent='Bonus!';setTimeout(()=>{if(token===run)advance()},780)}else advance()}
 $('skip').onclick=()=>end(false)
 function keybtn(el,label,fn){let b=document.createElement('button');b.textContent=label;b.onclick=()=>{if(!ended)fn(b)};el.append(b);return b}
 function miss(){sound(230,.23,'triangle',100);note.textContent='Try again · 再試一次'}
 function tick(fn){loop=setInterval(()=>{if(token!==run||!field.isConnected){clearInterval(loop);return}fn((performance.now()-time)/1000)},30)}
 if(m===0){
  field.innerHTML='<span class=runner>🍪</span><span class=log>🪵</span>';let height=0,at=-5,runner=field.firstChild,log=field.lastChild
  let hop=()=>{if(height<1){at=performance.now()/1000;leap()}}
  keybtn(bar,'Jump 跳！',hop);field.onclick=hop
  tick(t=>{let x=100-((t*(35+i*3))%115);height=Math.max(0,Math.sin(Math.min(1,(performance.now()/1000-at)/.87)*Math.PI))*82;runner.style.bottom=height+'px';log.style.left=x+'%';if(x>16&&x<20){if(height>38)end(true);else miss()}})
 }
 if(m===1){
  let seq=Array.from({length:3+Math.floor(i/2)},()=>Math.floor(Math.random()*4)),freq=[392,494,587,784],buttons=[],showing=false
  function ring(n){sound(freq[n],.5);buttons[n].animate([{background:'#fff',transform:'scale(1.27)'},{transform:'scale(1)'}],380)}
  function replay(){if(showing)return;showing=true;hit=0;note.textContent='Listen · 聽';seq.forEach((v,j)=>later(()=>ring(v),j*590+240));later(()=>{showing=false;note.textContent='Your turn · 換你了'},seq.length*590+250)}
  buttons=['🔴','🟡','🟢','🔵'].map((l,n)=>keybtn(field,l,()=>{if(showing)return;ring(n);if(n!==seq[hit]){hit=0;miss()}else if(++hit===seq.length)end(true);else note.textContent=hit+' / '+seq.length}))
  keybtn(bar,'↻ Replay',replay);replay()
 }
 if(m===2){
  let pos=0,rocks=[[2,5],[4,6],[1,7],[5,8],[2,4,9]][i];field.className='sea'
  function move(n){if(rocks.includes(n)||Math.abs(n%4-pos%4)+Math.abs(Math.floor(n/4)-Math.floor(pos/4))!==1){miss();return}pos=n;sound(330,.24,'sine',650);if(pos===11)end(true);else paint()}
  function paint(){field.innerHTML='';for(let j=0;j<12;j++)keybtn(field,j===pos?'⛵':j===11?'💎':rocks.includes(j)?'🪨':'🌊',()=>move(j))}
  note.textContent='Tap a neighboring wave · 點選旁邊的海浪';paint()
 }
 if(m===3){
  const foods=['🍩','🍪','🧁','🥨'];let order=mix(foods),pos=-1
  function orderNext(){note.textContent='📦 '+order[hit]+'   '+hit+'/3'}
  orderNext();field.innerHTML='<span class=log></span>';let item=field.firstChild
  tick(t=>{pos=Math.floor(t/1.25)%4;item.textContent=foods[pos];item.style.left=(t%1.25)*69+'%'})
  keybtn(bar,'📦 Pack',()=>{if(foods[pos]===order[hit]){sound(530,.25,'triangle',990);if(++hit===3)end(true);else orderNext()}else{miss();later(orderNext,420)}})
 }
 if(m===4){
  let first=null,frozen=false;let pack=mix(['👢','🩰','🪞','🌰']).slice(0,3);mix([...pack,...pack]).forEach(v=>keybtn(field,'❓',b=>{if(frozen||first===b)return;sound(510,.16);b.textContent=v;if(!first){first=b;return}if(first.textContent===v){first.disabled=b.disabled=true;first=null;if(++hit===3)end(true)}else{frozen=true;later(()=>{first.textContent=b.textContent='❓';first=null;frozen=false},720)}}))
 }
 if(m===5){
  let a=mix([1,2,3,4,5]);a.forEach(n=>{let b=keybtn(field,'★'+n,b=>{if(n!==hit+1){miss();return}sound(330*Math.pow(1.15,n),.43);b.disabled=true;b.textContent='🌟';if(++hit===5)end(true)});b.style.animation='drift '+(1+Math.random())+'s infinite alternate ease-in-out'})
 }
 if(m===6){
  let spots=Array.from({length:5},()=>keybtn(field,'🍪',b=>{if(b.textContent==='🖐️'){b.textContent='🛡️';sound(330,.27,'triangle',1050);note.textContent=++hit+' / 4';if(hit===4)end(true)}else miss()}))
  function attack(){spots.forEach(b=>b.textContent='🍪');spots[Math.floor(Math.random()*5)].textContent='🖐️';sound(126,.2,'triangle',54);later(attack,1560-135*i)}attack()
 }
 if(m===7){
  let ready=false;field.innerHTML='<div class=track><span>🚩</span></div>';let flag=field.querySelector('span')
  tick(t=>{let x=50+46*Math.sin(t*(2.4+i*.29));flag.style.left=x+'%';ready=Math.abs(x-50)<17;flag.textContent=ready?'🟢':'🚩'})
  keybtn(bar,'Pull! 拉！',()=>{if(!ready){miss();return}ready=false;sound(135,.29,'triangle',55);note.textContent=++hit+' / 3';if(hit===3)end(true)})
 }
}

let beat=0
setInterval(()=>{
 if(m<0||muted||document.hidden||busy||mode!=='play'||!voice.paused||rec?.state==='recording'||$('playback')?.querySelector('audio'))return
 let root=[196,261.63,220,246.94,164.81,293.66,174.61,146.83][m],n=[0,7,12,7,4,7,14,12,5,9,12,9,7,11,14,7][beat%16]
 sound(root*2**(n/12),.29,m===7?'triangle':'sine',root*2**(n/12),0,.013)
 if(beat%4===0)sound(m===7?180:110,.26,'sine',49,0,.037)
 beat++
},360)
