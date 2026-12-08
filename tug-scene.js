/* Detailed character sprites remain attached to their moving rope grip. */
window.TugScene=function(canvas){
  'use strict';const c=canvas.getContext('2d'),W=1600,reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const assets={};for(const [key,file]of Object.entries({red:'tug-red-elf.png',blue:'tug-blue-elf.png',arena:'tug-winter-arena.png'})){const img=new Image();img.src=file;assets[key]=img;}
  let H=510,scale=1;function resize(){const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;const d=Math.min(devicePixelRatio||1,2);canvas.width=Math.round(w*d);canvas.height=Math.round(h*d);scale=canvas.width/W;H=canvas.height/scale;}new ResizeObserver(resize).observe(canvas);resize();
  function line(p,color,width){c.beginPath();p.forEach((v,i)=>i?c.lineTo(...v):c.moveTo(...v));c.strokeStyle=color;c.lineWidth=width;c.lineCap='round';c.lineJoin='round';c.stroke();}
  function oval(x,y,rx,ry,fill){c.beginPath();c.ellipse(x,y,rx,ry,0,0,Math.PI*2);c.fillStyle=fill;c.fill();}
  function flag(x,color,label){const y=H*.78;line([[x,y-40],[x,H*.94]],'#ead8ae',5);c.beginPath();c.moveTo(x,y-40);c.lineTo(x-40,y-26);c.lineTo(x,y-10);c.fillStyle=color;c.fill();c.font='bold 14px Nunito,sans-serif';c.textAlign='center';c.fillStyle='white';c.shadowColor='#132b4c';c.shadowBlur=4;c.fillText(label,x,H*.99-9);c.shadowBlur=0;}
  function character(img,x,y,mirror,t,force,win){if(!img.complete||!img.naturalWidth)return;const h=H*.79,w=h*img.naturalWidth/img.naturalHeight,lean=reduce?0:Math.sin(t*4)*.006+Math.min(65,force)*.00010;c.save();c.translate(x,y);c.scale(mirror,1);c.rotate(-lean);c.shadowColor='#13264033';c.shadowBlur=12;c.shadowOffsetY=4;c.drawImage(img,-w*.83,-h*.445,w,h);c.restore();if(win){c.font='28px serif';c.textAlign='center';c.fillStyle='#ffe479';c.fillText('★',x-mirror*w*.42,H*.07+8);}}
  function draw(s,time,mode){
    c.setTransform(scale,0,0,scale,0,0);c.clearRect(0,0,W,H);const t=reduce?0:time,active=mode==='playing',delta=s.position*180,h=H*.79,y=H*.9-h*.555,bg=assets.arena;
    c.fillStyle='#173e6f';c.fillRect(0,0,W,H);if(bg.complete&&bg.naturalWidth){const k=Math.max(W/bg.naturalWidth,H/bg.naturalHeight),bh=bg.naturalHeight*k;c.drawImage(bg,0,(H-bh)*.43,W,bh);}
    oval(800,H*.91,570,H*.045,'#e5f6ff55');oval(560+delta,H*.91,100,H*.023,'#152f4e40');oval(1040+delta,H*.91,100,H*.023,'#152f4e40');c.setLineDash([7,9]);line([[800,H*.60],[800,H*.96]],'#fff8d9aa',3);c.setLineDash([]);flag(620,'#f05065','RED FINISH');flag(980,'#53c9ff','BLUE FINISH');
    const tremble=active&&!reduce?Math.sin(time*30)*Math.min(1.3,.2+(s.teams[0].force+s.teams[1].force)/80):0;
    c.save();c.shadowColor='#1e263b66';c.shadowBlur=5;c.shadowOffsetY=3;line([[390+delta,y],[800+delta,y+tremble],[1210+delta,y]],'#60370e',12);c.restore();line([[390+delta,y-2],[800+delta,y-2+tremble],[1210+delta,y-2]],'#dbab60',7);line([[390+delta,y-4],[1210+delta,y-4]],'#ffe7a9',2);
    c.save();c.beginPath();c.rect(390+delta,y-7,820,14);c.clip();for(let x=383+delta;x<1220+delta;x+=13)line([[x,y-8],[x+10,y+7]],'#96612c',2);c.restore();character(assets.red,560+delta,y,1,t,active?s.teams[0].force:0,s.winner===0);character(assets.blue,1040+delta,y,-1,t+1,active?s.teams[1].force:0,s.winner===1);
    c.fillStyle='#f24464';c.beginPath();c.moveTo(790+delta,y-9);c.lineTo(811+delta,y-9);c.lineTo(819+delta,y+58);c.lineTo(800+delta,y+45);c.lineTo(784+delta,y+60);c.closePath();c.fill();line([[791+delta,y],[810+delta,y]],'#ffbac4',5);
    for(let i=0;i<36;i++)oval((i*197.3+t*(10+i%5))%W,(i*51+t*(11+i%8))%H,1.1+i%3*.6,1.1+i%3*.6,'#ffffffa8');if(s.winner!==null&&!reduce)for(let i=0;i<60;i++){c.save();c.translate((i*137+t*13)%W,(i*97+t*63)%H);c.rotate(t+i);c.fillStyle=['#ffdf70','#f25b73','#6ad8ff'][i%3];c.fillRect(-3,-5,6,11);c.restore();}
  }return {draw};
};
