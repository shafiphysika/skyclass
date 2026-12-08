/* Original animated artwork. Every hand is drawn on the same continuous rope. */
window.TugScene=function(canvas){
  'use strict';
  const c=canvas.getContext('2d'),W=1600,H=510,reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
  let stretch=1;const resize=()=>{stretch=Math.max(1,Math.min(1.8,(canvas.clientWidth/W)/(canvas.clientHeight/H)));};resize();new ResizeObserver(resize).observe(canvas);
  function path(points,stroke,width=1,fill){c.beginPath();points.forEach((p,i)=>i?c.lineTo(...p):c.moveTo(...p));if(fill){c.closePath();c.fillStyle=fill;c.fill();}if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.lineCap='round';c.lineJoin='round';c.stroke();}}
  function ellipse(x,y,rx,ry,fill){c.beginPath();c.ellipse(x,y,rx,ry,0,0,Math.PI*2);c.fillStyle=fill;c.fill();}
  function rect(x,y,w,h,r,fill){c.beginPath();c.roundRect(x,y,w,h,r);c.fillStyle=fill;c.fill();}
  function tree(x,y,k){c.save();c.translate(x,y);c.scale(k,k);rect(-6,-10,12,35,2,'#4e6672');for(let i=0;i<3;i++){const top=-130+i*36;path([[0,top],[-42-i*7,top+65],[44+i*7,top+65]],null,0,i%2?'#1d6e69':'#256b68');path([[0,top],[-33-i*6,top+45],[-5,top+37],[12,top+45],[34+i*6,top+45]],null,0,'#e8f9f8');}c.restore();}
  function cabin(x,y){c.save();c.translate(x,y);rect(0,0,215,120,5,'#715441');for(let i=0;i<6;i++)rect(-4,i*20,222,5,2,'#493c36');path([[-22,0],[105,-81],[237,0]],'#5b4440',10,'#e6f7f8');path([[-22,0],[105,-81],[237,0]],'#fff',7);rect(145,-68,22,41,3,'#885e51');rect(31,26,42,43,4,'#ffd98a');rect(145,26,42,43,4,'#ffd98a');path([[52,26],[52,70]],'#8c6548',4);path([[31,48],[73,48]],'#8c6548',4);path([[166,26],[166,70]],'#8c6548',4);path([[145,48],[187,48]],'#8c6548',4);rect(91,41,37,79,8,'#b8533d');ellipse(119,86,3,3,'#ffd979');rect(24,85,170,22,5,'#355e57');c.font='bold 12px sans-serif';c.textAlign='center';c.fillStyle='#fff3bf';c.fillText('SANTA’S WORKSHOP',110,100);for(let i=0;i<10;i++)ellipse(i*23+5,7+Math.sin(i*.7)*7,4,5,['#ff7777','#ffd85d','#62dec7'][i%3]);c.restore();}
  function flag(x,color,label){path([[x,267],[x,418]],'#826a56',6);path([[x,269],[x-46,280],[x,299]],null,0,color);ellipse(x,418,21,4,'#b7d6dd');c.font='bold 12px sans-serif';c.textAlign='center';c.fillStyle=color;c.fillText(label,x,440);}
  // The helpers grip at y=326. Torso, elbows and knees work around those fixed hands.
  function helper(x,mirror,team,index,t,power,winning){
    c.save();c.translate(x,0);c.scale(mirror,1);
    const pulse=reduce?0:Math.sin(t*5.2+index*.8),strain=power/65,bob=pulse*(2+strain*2),shift=-strain*8;
    const hip={x:-5+shift,y:367+bob},shoulder={x:-29+shift-pulse*2,y:286+bob},head={x:-34+shift-pulse*2,y:250+bob};
    const coat=team===0?'#c7384e':'#236db3',dark=team===0?'#90283b':'#184f8b',light=team===0?'#ef6675':'#5aa4e4',skin=['#f1bf91','#b77b55','#df9d6f'][index];
    ellipse(0,423,53,9,'#52839630');
    // Bent knees and heavy planted boots: no floating feet or sliding walk cycles.
    path([[hip.x,hip.y],[14,395],[39,416]],'#173f59',20);path([[hip.x-10,hip.y],[-29,389],[-38,416]],'#244f68',21);
    rect(24,409,42,16,7,'#28353f');rect(-57,410,37,15,7,'#28353f');rect(22,423,45,3,1,'#729399');rect(-59,423,41,3,1,'#729399');
    const g=c.createLinearGradient(-49,0,22,0);g.addColorStop(0,dark);g.addColorStop(.5,coat);g.addColorStop(1,light);
    path([[shoulder.x-23,shoulder.y-8],[shoulder.x+17,shoulder.y-7],[hip.x+26,hip.y+5],[hip.x-27,hip.y+10]],'#ffffff',3,g);
    path([[hip.x-27,hip.y-4],[hip.x+23,hip.y-8]],'#f0e7cf',10);path([[shoulder.x+3,shoulder.y+10],[hip.x+7,hip.y-15]],dark,2);ellipse(hip.x+7,hip.y-28,3,3,'#ffe499');
    // Far arm is bent and under the rope; near arm overlaps it at the grip.
    path([[shoulder.x-1,shoulder.y+14],[1+shift,321+bob],[43,326]],dark,18);path([[shoulder.x+12,shoulder.y+17],[16+shift,345+bob],[54,326]],light,18);
    path([[42,326],[55,326]],'#ecf6e9',17);path([[49,326],[60,325]],'#d5e7e4',12);
    rect(head.x-8,head.y+24,18,18,6,skin);ellipse(head.x,head.y,26,31,skin);ellipse(head.x+24,head.y+5,7,10,skin);
    path([[head.x-22,head.y-8],[head.x-19,head.y-25],[head.x+3,head.y-31],[head.x+20,head.y-14]],null,0,['#5b3e30','#302a26','#68422b'][index]);
    ellipse(head.x+9,head.y+1,2.5,3.5,'#222e38');path([[head.x+4,head.y-10],[head.x+16,head.y-13]],'#47382d',3);path([[head.x+8,head.y+18],[head.x+16,head.y+15]],'#824e3b',2);
    ellipse(head.x+17,head.y+11,5,3,'#e18976');path([[head.x-25,head.y-19],[head.x-6,head.y-63],[head.x+30,head.y-31]],null,0,coat);rect(head.x-29,head.y-26,58,13,5,'#fff4df');ellipse(head.x-6,head.y-63,10,10,'#fff4df');
    path([[head.x-16,head.y+30],[head.x+15,head.y+30]],'#ffda69',12);path([[head.x-15,head.y+34],[head.x-37-pulse*3,head.y+51]],'#ffda69',11);
    // A visible puff of breath and heel snow convey effort without shaking the scene.
    if(!reduce){const breathe=(t*.6+index*.25)%1;ellipse(head.x+34+breathe*22,head.y+14-breathe*12,5+breathe*9,3+breathe*4,`rgba(255,255,255,${(1-breathe)*.55})`);if(power>8){for(let j=0;j<4;j++)ellipse(-61-((t*70+j*17)%38),416-((t*35+j*9)%17),2,2,'#fff');}}
    if(winning){c.font='24px sans-serif';c.fillStyle='#ffe56d';c.fillText('★',head.x-43,head.y-75);}
    c.restore();
  }
  function draw(s,t,mode){
    const active=mode==='playing',motion=reduce?0:t,delta=s.position*180,effort=active?1:0;
    c.clearRect(0,0,W,H);const sky=c.createLinearGradient(0,0,0,H);sky.addColorStop(0,'#319cbb');sky.addColorStop(.5,'#b8e3e2');sky.addColorStop(1,'#fff0d2');c.fillStyle=sky;c.fillRect(0,0,W,H);
    const glow=c.createRadialGradient(800,100,5,800,100,380);glow.addColorStop(0,'#fff1bbaa');glow.addColorStop(1,'#fff1bb00');c.fillStyle=glow;c.fillRect(300,0,1000,350);ellipse(800,92,44,44,'#fff0bb');
    path([[0,245],[170,92],[340,245],[520,62],[770,270],[1015,85],[1240,260],[1400,80],[1600,235],[1600,380],[0,380]],null,0,'#6ca9b8');
    path([[98,155],[170,92],[242,158],[197,142],[171,157],[148,137]],null,0,'#e0f2f1');path([[438,135],[520,62],[609,143],[555,122],[522,139],[500,119]],null,0,'#e4f5f1');path([[1340,140],[1400,80],[1470,144],[1420,130],[1395,145]],null,0,'#e4f5f1');
    path([[0,280],[240,244],[430,275],[700,247],[1050,269],[1350,240],[1600,277],[1600,510],[0,510]],null,0,'#c7e7e7');
    for(const [x,y,k]of[[70,280,.85],[160,270,.65],[405,257,.5],[1240,259,.5],[1450,280,.85],[1550,285,1]])tree(x,y,k);cabin(260,190);cabin(1125,190);
    path([[0,358],[300,340],[750,354],[1110,339],[1600,355],[1600,510],[0,510]],null,0,'#f3fbf9');ellipse(800,416,695,49,'#c2dfe3');ellipse(800,419,680,40,'#e2f1ef');
    // Centre chalk and finish lines stay fixed while the rope and both teams move.
    c.setLineDash([9,10]);path([[800,359],[800,466]],'#789ba1',3);c.setLineDash([]);path([[620,367],[620,456]],'#d64b5c88',4);path([[980,367],[980,456]],'#2581c088',4);flag(620,'#bf2e46','RED');flag(980,'#1765a4','BLUE');
    // Rope shadow is separate from the raised, tightly braided rope.
    path([[160+delta,421],[1440+delta,421]],'#4f7b8230',6);
    c.save();c.translate(0,423);c.scale(1,stretch);c.translate(0,-423);
    for(let i=0;i<3;i++){helper(235+i*125+delta,1,0,i,motion*effort,s.teams[0].force,s.winner===0);helper(1365-i*125+delta,-1,1,i,motion*effort+1,s.teams[1].force,s.winner===1);}
    const vibe=active&&!reduce?Math.sin(t*27)*Math.min(1.6,.3+(s.teams[0].force+s.teams[1].force)/55):0;
    c.save();c.shadowColor='#3a342b55';c.shadowBlur=4;c.shadowOffsetY=3;path([[160+delta,326],[800+delta,326+vibe],[1440+delta,326]],'#795029',9);c.restore();path([[160+delta,323.5],[800+delta,323.5+vibe],[1440+delta,323.5]],'#dcaf65',4);
    c.save();c.beginPath();c.rect(160+delta,320,1280,11);c.clip();for(let x=154+delta;x<1448+delta;x+=12)path([[x,320],[x+9,332]],'#a67537',2);c.restore();
    // Gloves close over the rope, rather than passing behind it.
    for(let i=0;i<3;i++){for(const [x,mir]of[[235+i*125+delta,1],[1365-i*125+delta,-1]]){ellipse(x+54*mir,324,8,8,'#eff8e8');path([[x+51*mir,320],[x+51*mir,327]],'#9ab7ad',1);}}
    rect(792+delta,318+vibe,16,18,3,'#ec4256');path([[795+delta,335+vibe],[784+delta+Math.sin(motion*7)*3,367],[803+delta,359],[814+delta,369],[806+delta,335+vibe]],null,0,'#e64459');c.restore();
    for(let i=0;i<40;i++){const x=(i*173.7+motion*(7+i%4))%W,y=(i*61+motion*(12+i%9))%H;ellipse(x,y,1.3+i%3*.4,1.3+i%3*.4,'#ffffffbb');}
    // Festoon lights and crowd make this a place, rather than a progress bar.
    c.beginPath();c.moveTo(0,28);c.quadraticCurveTo(800,128,1600,28);c.strokeStyle='#245f61';c.lineWidth=3;c.stroke();for(let i=0;i<27;i++){const x=i*61.5,y=28+200*(x/W)*(1-x/W);ellipse(x,y+6,5,7,['#ffe696','#ff7a87','#82e3cf'][i%3]);}
    if(s.winner!==null&&s.winner!=='draw'&&!reduce){for(let i=0;i<55;i++){c.save();c.translate((i*113+motion*15)%W,(i*71+motion*65)%H);c.rotate(motion+i);c.fillStyle=['#ffe179','#e83e5c','#308aca','#5bbd98'][i%4];c.fillRect(-3,-5,6,10);c.restore();}}
  }
  return {draw};
};

