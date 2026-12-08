(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.TugCore=factory();})(typeof window!=='undefined'?window:this,function(){
  'use strict';
  const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
  function create(duration=90){return {position:0,velocity:0,remaining:clamp(Number(duration)||90,30,180),winner:null,teams:[0,1].map(()=>({force:0,correct:0,attempts:0,question:0,cooldown:0}))};}
  function answer(s,team,token,correct){
    if(s.winner!==null||![0,1].includes(team))return false;
    const t=s.teams[team];if(token!==t.question||t.cooldown>0)return false;
    t.question++;t.attempts++;t.cooldown=correct?1.15:2.4;
    if(correct){t.correct++;t.force=Math.min(65,t.force+30);}return true;
  }
  function step(s,dt){
    if(s.winner!==null)return s;
    dt=clamp(Number(dt)||0,0,.25);let left=Math.min(dt,s.remaining);
    // Small fixed substeps make the taut rope's momentum independent of refresh rate.
    while(left>1e-9){const h=Math.min(left,1/120);left-=h;
      const a=(s.teams[1].force-s.teams[0].force)*.012;
      s.velocity=clamp((s.velocity+a*h)*Math.exp(-2.5*h),-.38,.38);
      s.position+=s.velocity*h;s.remaining=Math.max(0,s.remaining-h);
      for(const t of s.teams){t.force*=Math.exp(-1.15*h);t.cooldown=Math.max(0,t.cooldown-h);}
      if(Math.abs(s.position)>=1){s.winner=s.position<0?0:1;s.position=clamp(s.position,-1,1);break;}
    }
    if(s.winner===null&&s.remaining<1e-7){s.remaining=0;finish(s);}
    return s;
  }
  function advance(s,elapsed){let left=Math.min(180,Math.max(0,Number(elapsed)||0));while(left>1e-8&&s.winner===null){const dt=Math.min(left,.25);step(s,dt);left-=dt;}return s;}
  function finish(s){if(s.winner===null)s.winner=Math.abs(s.position)>.025?(s.position<0?0:1):s.teams[0].correct===s.teams[1].correct?'draw':s.teams[0].correct>s.teams[1].correct?0:1;return s;}
  return {create,answer,step,advance,finish};
});
