const games=["https://www.gimkit.com/practice/6b254adf03fff8ddac100de5", "https://learningapps.org/watch?v=prb4hmbyn26", "https://play.blooket.com/solo?id=6b254a17b8740ce20fc5b335", "https://www.educaplay.com/game/31885718-gingerbread_in_disguise_escape_the_bakery.html", "https://wayground.com/join?gc=55348379&source=liveDashboard", "https://learningapps.org/watch?v=pbnz8jmek26", "https://kahoot.it/challenge/02908247?challenge-id=09fd0425-61de-4b8e-be59-2597a23a4f9b_1797606645710", "https://www.baamboozle.com/game/5197968"]
export async function onRequestPost({request}) {
 const reply=(status,body)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store'}})
 try {
  const {code}=await request.json()
  if(typeof code!=='string'||!code||code.length>256)return reply(403,{locked:true})
  const key='sb_publishable_bbdp9bjREL6-hsPJe3NKsw_SuVrDoOK'
  const res=await fetch('https://wbqmmorxibobndpfxwbz.supabase.co/rest/v1/rpc/sky_family_view',{method:'POST',headers:{apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify({p_code:code})})
  if(!res.ok)return reply(503,{retry:true})
  const u=await res.json()
  const complete=u?.access==='student'&&u.assign?.some(a=>a.id==='gb26-0')&&games.every((_,i)=>Number(u.homeResults?.['gb26-'+i]?.best)>=160)
  return complete?reply(200,{games}):reply(403,{locked:true})
 }catch{return reply(503,{retry:true})}
}
