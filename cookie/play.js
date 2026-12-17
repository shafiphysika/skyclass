const $=id=>document.getElementById(id),ui=$('ui'),cfg=SKY_CONFIG,db=window.supabase?.createClient(cfg.supabaseUrl,cfg.supabaseKey,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}})
const icons=['🛷','🎧','🏴‍☠️','🏭','🔎','🏰','🛡️','🪢'],hats=['🎀','🤠','👑','🎩','🎓','🧢','🪖','🎅','🦄'],url=new URLSearchParams(location.search)
let code,user,guest=false,m=-1,i=0,mask=0,done={},busy=false,hat=0,jump=-2000,shield=false,channel,players={},game='',team=0,peer=0,stream,rec,clip,ctx,muted=false,run=0,mode='',win=false
const btn=(s,f,c='')=>'<button class="'+c+'" onclick="'+f+'">'+s+'</button>',esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;'),mix=a=>[...a].sort(()=>Math.random()-.5),count=n=>n.toString(2).split('1').length-1,points=n=>n>=160?1+(count(n%32)>=4):0,total=()=>Object.values(done).reduce((s,n)=>s+points(n),0),key=()=>guest?'sample':'cookie-'+user.class.id+'-'+user.student.id
function tone(ok){if(muted)return;ctx??=new AudioContext();ctx.resume();(ok?[523,659,784]:[392,294]).forEach((f,j)=>{let o=ctx.createOscillator(),g=ctx.createGain(),t=ctx.currentTime+j*.12;o.frequency.value=f;o.connect(g);g.connect(ctx.destination);g.gain.setValueAtTime(.07,t);g.gain.exponentialRampToValueAtTime(.0001,t+.32);o.start(t);o.stop(t+.33)})}
let intro=new Audio('cookie/start.mp3')
function say(s,cn=false){intro.pause();speechSynthesis.cancel();if(muted)return;let a=new SpeechSynthesisUtterance(s);a.lang=cn?'zh-TW':'en-US';a.voice=speechSynthesis.getVoices().find(v=>v.lang===a.lang&&/Samantha|Mei-Jia|Yating|Aria|Jenny|Zira|Ava|Hsiao/i.test(v.name))||null;a.rate=.85;a.pitch=1.11;speechSynthesis.speak(a)}
function picture(n){let f=$('pin');if(!n)f.value='';else if(f.value.length<4)f.value+=n}
function login(){ui.innerHTML='<section><form><img src="cookie/cover.jpg" alt="Gingerbread in Disguise"><h2>Cookie Escape · 薑餅大冒險</h2><input id=uid placeholder="Student ID · 學生帳號" required autocapitalize=none autocomplete=username><input id=pin type=password placeholder="PIN · 密碼" required autocomplete=current-password maxlength=4><small>Tap your four secret pictures · 點選四個密碼圖案</small><div>'+Array.from('🐶🐱🦊🐼🐸🐵🦁🐰').map((pic,n)=>'<button type=button class=mini onclick="picture('+(n+1)+')">'+pic+'</button>').join('')+'<button type=button class=mini onclick="picture(0)">↺</button></div><button>Start 開始</button><small>Use your Skyclass card · Example: snowfox12</small><output id=msg></output></form>'+btn('Practice · 練習（不計分）','demo()','mini')+'</section>';document.querySelector('form').onsubmit=async e=>{e.preventDefault();if($('uid').value.trim().toLowerCase()==='demo-ginger'){
if($('pin').value!=='1234'){$('msg').textContent='Check the demo picture order · 請確認順序';return}
guest=true;user={student:{name:'Ginger',points:0},class:{name:'Demo'}};enter();return}
$('msg').textContent='Checking…';try{code=await rpc('sky_user_login',{p_user:$('uid').value.trim().toLowerCase(),p_pin:$('pin').value});if(!code)throw Error('Check your ID and PIN · 請確認帳號及密碼');user=await rpc('sky_family_view',{p_code:code});if(user?.access!=='student'||!user.assign.some(a=>a.id==='gb26-0'))throw Error('Ask your teacher to activate Cookie Escape · 請老師開啟遊戲');for(let n=0;n<8;n++){let v=user.homeResults?.['gb26-'+n]?.best||0;if(v)done[n]=v}enter()}catch(err){if($('msg'))$('msg').textContent=err.message}}}
async function rpc(name,args){let {data,error}=await db.rpc(name,args);if(error)throw Error('Skyclass unavailable · 請檢查網路');return data}
function demo(){guest=true;user={student:{name:'Practice',points:0},class:{name:'Demo'}};enter()}
function enter(){hat=Number(localStorage.getItem(key()))||0;intro.play().catch(()=>{});let n=Number(url.get('m'));if(n>=1&&n<=8)start(n-1);else home()}
function head(){return '<header>'+btn('🗺 Map','home()','mini')+esc(user.student.name)+' · '+esc(user.class.name)+' '+((guest?'Practice · ':'')+'★ '+total()+'/16')+btn('👤 Profile','profile()','mini')+btn(muted?'🔇':'🔊','mute(this)','mini')+btn('Exit','location.replace(location.pathname)','mini')+'</header>'}
function mute(b){muted=!muted;intro.pause();speechSynthesis.cancel();b.textContent=muted?'🔇':'🔊'}
function stop(){voice.pause();run++;m=-1;busy=false;release();speechSynthesis.cancel();if(channel)db.removeChannel(channel);channel=null;game='';peer=0;mask=0;players={};mode=''}
function home(){stop();ui.innerHTML=head()+'<h1>Cookie Escape</h1><small>Choose a mission · 選擇任務</small><article>'+names.map((s,n)=>btn('<b>'+icons[n]+'</b>'+ (n+1)+' · '+s+'<small>'+zh[n]+' · '+(done[n]>=160?'★ '+points(done[n])+'/2':Math.floor((done[n]||0)/32)+'/5')+'</small>','start('+n+')')).join('')+'</article>'}
function profile(){stop();ui.innerHTML=head()+'<section><h2>'+hats[hat]+' '+esc(user.student.name)+'</h2>Skyclass '+Number(user.student.points||0)+' · Cookie ★ '+total()+'/16 · 🪙 '+coins()+'<small>1 ★ Finish · 1 ★ Get 4/5 first try · 完成一分，答對四題再一分</small>'+hats.map((s,n)=>btn(n<=coins()/30?s:'🔒'+30*n,'wear('+n+')','mini')).join('')+'<table>'+names.map((s,n)=>{let v=done[n]||0;return '<tr><td>'+s+'</td><td>'+Array.from({length:5},(_,j)=>j>=Math.floor(v/32)?'○':v&(1<<j)?'✅':'❌').join(' ')+'</td><td>★ '+points(v)+'</td></tr>'}).join('')+'</table></section>'}
function coins(){return Object.values(done).reduce((s,n)=>s+10*count(n%32)+10*points(n),0)}
function wear(n){if(n<=coins()/30){hat=n;localStorage.setItem(key(),n);profile()}}
let practice=false
function start(n){stop();m=n;let v=done[m]||0;practice=v>=160;i=practice?0:Math.floor(v/32);mask=practice?0:v%32;shield=false;ui.innerHTML=head()+'<aside></aside><section><h2>'+icons[n]+' '+names[n]+'</h2>'+tasks[n]+'<small>'+tips[n]+'</small>'+btn(practice?'Replay · 不計分':'Go!','begin()')+(n===7&&!guest?btn('Live class · 全班','lobby()'):'')+'</section>'}
function begin(){intro.pause();tone(true);mode='play';question()}
let target,choices,words,built=[],spoken=false
function question(){release();busy=false;spoken=false;win=false;let [p,...a]=clues[m][i].split('|');target=a[0];choices=mix(a);let html=''
if(m===3){words=mix(p.split(' '));built=[];html='<output id=line>…</output>'+words.map((w,n)=>btn(w,'addWord('+n+',this)')).join('')+btn('↺','question()','mini');p='Build the sentence · 排列句子'}
else if(m===5){html=btn('🎙 Record 錄音','record(this)')+btn('Say to a partner · 對同學說','reveal()','mini')+'<div id=playback></div><div id=options></div>'}
else html=options()
ui.innerHTML=head()+'<aside>'+(m===0?btn('⬆ Jump','jump=performance.now()'):m===7?'<header id=score></header>':'')+'</aside><section>'+icons[m]+' '+names[m]+' · '+(i+1)+'/5 '+(practice?'Practice':'')+'<h2 id=prompt>'+ (m===1?'Listen · 聽一聽':p)+'</h2>'+btn('🔊 Listen','listen()','mini')+btn('繁中 Help','help()','mini')+'<output id=hint></output>'+html+'</section>'
if(m===1){muted=false;listen()};if(m===7)score()}
function options(){return choices.map((a,n)=>btn((m===2?'🔑 ':m===4?'🔍 ':m===6?'🛡️ ':'')+a,'answer('+n+')')).join('')}
let voice=new Audio()
function listen(){if(muted)return;if(m===1){voice.src='cookie/listen'+i+'.mp3';voice.play().catch(()=>say(clues[1][i].split('|')[0]));return}say(clues[m][i].split('|')[0])}
function help(){$('hint').textContent=hints[m*5+i];say(hints[m*5+i].split(' ').at(-1),true)}
function addWord(n,b){b.disabled=true;built.push(words[n]);$('line').textContent=built.join(' ');if(built.length===words.length)finish(built.join(' ')===clues[m][i],clues[m][i])}
function answer(n){finish(choices[n]===target,target)}
function release(){if(rec?.state==='recording')rec.stop();stream?.getTracks().forEach(t=>t.stop());if(clip)URL.revokeObjectURL(clip);clip=null}
function reveal(){if(rec?.state==='recording')rec.stop();$('prompt').textContent=clues[m][i].split('|')[0].replace(target,'_____');$('options').innerHTML=options()}
async function record(b){if(rec?.state==='recording'){rec.stop();return}let token=run;try{let s=await navigator.mediaDevices.getUserMedia({audio:true});if(token!==run||!b.isConnected){s.getTracks().forEach(t=>t.stop());return}stream=s;let r=rec=new MediaRecorder(s),parts=[];r.ondataavailable=e=>parts.push(e.data);r.onstop=()=>{s.getTracks().forEach(t=>t.stop());if(!b.isConnected)return;clip=URL.createObjectURL(new Blob(parts,{type:r.mimeType}));$('playback').innerHTML='<audio controls src="'+clip+'"></audio>';b.disabled=true;b.textContent='Recorded';reveal()};r.start();b.textContent='⏹ Stop';setTimeout(()=>{if(r.state==='recording')r.stop()},8000)}catch{stream?.getTracks().forEach(t=>t.stop());b.textContent='Use partner mode 請對同學說'}}
async function finish(ok,correct){if(busy)return;busy=true;voice.pause();release();speechSynthesis.cancel();win=ok;tone(ok);if(ok)mask|=1<<i;let value=(i+1)*32+mask
let d=document.createElement('dialog');ui.append(d);d.innerHTML='<b>'+(ok?'🎉':'💡')+'</b><h1>'+(ok?'Nice work!':'Keep going!')+'</h1>'+(ok?'答對了 · +10 🪙':'再加油 · '+correct)+'<p>'+hints[m*5+i]+'</p><output id=status></output>';d.showModal();d.oncancel=e=>e.preventDefault();if(game)broadcast('pull',{game,id:me,n:count(mask),end:i===4})
async function save(){try{if(!guest&&!practice){$('status').textContent='Saving…';if(!await rpc('sky_family_play',{p_code:code,p_assign:'gb26-'+m,p_score:value,p_total:191}))throw Error()}if(!practice)done[m]=value;$('status').textContent=guest||practice?'Practice · 練習':'✓ Skyclass';let next=document.createElement('button');next.textContent=i===4?'Finish · 完成':'Next →';next.onclick=()=>{d.remove();if(++i<5)question();else complete()};d.append(next)}catch{$('status').textContent='Not saved · 尚未儲存';let b=document.createElement('button');b.textContent='Retry save';b.onclick=()=>{b.remove();save()};d.append(b)}}save()}
function complete(){mode='end';ui.innerHTML=head()+'<aside></aside><section><h1>'+count(mask)+' / 5</h1>'+ (practice?'Practice':('★ '+points(done[m])+' / 2'))+'<p id=score></p>'+btn('My report','profile()')+btn('Map','home()')+'</section>';if(m===7)score()}
login()
const me=crypto.randomUUID(),world=$('world'),g=world.getContext('2d')
let roster=[],pulls={},ends={},stage=0,last=-1,sparks=0,combo=0
function broadcast(event,payload){channel?.send({type:'broadcast',event,payload})}
function lobby(){
if(channel)return
let room='gb26-'+user.class.id
channel=db.channel(room,{config:{presence:{key:me}}})
ui.innerHTML=head()+'<aside></aside><section><h2>Rope arena · 拔河</h2><p id=room>Connecting…</p><div id=go></div></section>'
channel.on('presence',{event:'sync'},()=>{if(game||!$('room'))return;roster=Object.keys(channel.presenceState()).sort();$('room').textContent=roster.length+' players · 同學到齊後再開始';$('go').innerHTML=roster.length>=2?btn('Pairs · 雙人','launch(0)')+btn('Teams · 全班','launch(1)')+btn('Draw two · 抽兩位','launch(2)'):''})
.on('broadcast',{event:'ready'},({payload})=>join(payload)).on('broadcast',{event:'pull'},({payload:p})=>{if(game===p.game&&roster.includes(p.id)){pulls[p.id]=Math.max(pulls[p.id]||0,Math.min(5,Number(p.n)||0));if(p.end)ends[p.id]=1;score()}})
.subscribe(async s=>{if(s==='SUBSCRIBED')await channel.track({ready:true});else if($('room'))$('room').textContent='Reconnect · 請重新連線'})
}
function launch(type){let p={ids:mix(roster),type,game:crypto.randomUUID()};broadcast('ready',p);join(p)}
function join(p){if(game||!channel||!p.ids.includes(me))return;game=p.game;let k=p.ids.indexOf(me);roster=p.type===2?p.ids.slice(0,2):p.type===1?p.ids:p.ids.slice(k-k%2,k-k%2+2);pulls={};ends={};team=roster.indexOf(me)%2;if(team<0){ui.innerHTML=head()+'<aside></aside><section>Final · 觀戰<p id=score></p></section>';score();return}begin()}
function score(){if(!$('score'))return;if(!game){peer=Math.min(i,3);$('score').textContent='🔵 '+count(mask)+' — '+peer+' 🔴 CPU';return}
if(team>=0){pulls[me]=count(mask);if(i===5)ends[me]=1}
let avg=t=>{let a=roster.filter((_,j)=>j%2===t);return a.length?a.reduce((s,id)=>s+(pulls[id]||0),0)/a.length:Math.min(i,3)}
let a=avg(0),b=avg(1);peer=b-a+count(mask);$('score').textContent=(team<0?'Final':team?'You 🔴':'You 🔵')+' · '+a.toFixed(1)+' — '+b.toFixed(1)+(roster.every(id=>ends[id])?(a===b?' Tie!':a>b?' 🔵 wins!':' 🔴 wins!'):'')}
function disc(x,y,r,c){g.fillStyle=c;g.beginPath();g.arc(x,y,r,0,7);g.fill()}
function emoji(s,x,y,z){g.font=z+'px "Segoe UI Emoji","Apple Color Emoji",sans-serif';g.textAlign='center';g.fillText(s,x,y)}
function line(x,y,X,Y,w,c){g.strokeStyle=c;g.lineWidth=w;g.lineCap='round';g.beginPath();g.moveTo(x,y);g.lineTo(X,Y);g.stroke()}
function cookie(x,y,t,size,dir=1,rope=false){
g.save();g.translate(x,y);g.scale(size*dir,size);let step=Math.sin(t*9),bob=Math.abs(step)*4,c='#df883c'
for(let k of [-1,1]){line(k*10,0,k*14+step*k*10,24-Math.max(0,k*step)*9,15,c);line(k*14,7-bob,rope?37+step*4:k*32,rope?-6:step*k*14-5,13,c)}
g.translate(0,-bob);disc(0,0,20,c);disc(0,-32,29,'#9e471a');disc(0,-34,28,c)
for(let k of [-1,1]){disc(k*10,-35,4,'#301427');disc(k*11,-36,1.5,'white');disc(k*17,-27,4,'#ff826a')}
g.beginPath();g.arc(0,-28,7,.15,3);g.strokeStyle='#542033';g.lineWidth=2;g.stroke();line(-14,-10,14,-10,6,dir<0?'#ff456d':'#55dcff');disc(0,3,4,'white');emoji(dir<0?'🎅':hats[hat],0,-49,38);g.restore()}
function draw(ms){
requestAnimationFrame(draw);let W=innerWidth,H=innerHeight,t=ms/1000;if(world.width!==W||world.height!==H){world.width=W;world.height=H}
let c=g.createLinearGradient(0,0,0,H);c.addColorStop(0,['#1b478d','#332085','#076790','#982e59','#342257','#7234ab','#154453','#2c4586'][m]||'#172451');c.addColorStop(1,['#fb8e73','#17eddb','#50cfcd','#ffc464','#a06a52','#ff86bd','#e57948','#88c8fe'][m]||'#5262b1');g.fillStyle=c;g.fillRect(0,0,W,H)
let zone=document.querySelector('aside')?.getBoundingClientRect(),y=zone?zone.bottom-40:H*.91,sz=Math.min(1.4,W/670,zone?zone.height/140:1)
disc(W*.82,120,48,'#ffefc7')
for(let j=0;j<16;j++){let x=(j*130-t*(m===0?45:7)+260000)%2080-100;emoji(['🌲','🧪','🌴','⚙️','🏘️','🏰','🏠','🎄'][m]||'🎄',x,y+15,85+23*Math.sin(j*3))}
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

