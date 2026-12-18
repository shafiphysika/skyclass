const parts=["/cookie/book-04862321c5-0.bin", "/cookie/book-04862321c5-1.bin", "/cookie/book-04862321c5-2.bin", "/cookie/book-04862321c5-3.bin"]
export async function onRequest({request,env}){
 const headers={'Content-Type':'application/vnd.openxmlformats-officedocument.presentationml.presentation','Content-Disposition':'attachment; filename="Gingerbread in Disguise - Story and Games.pptx"','Content-Length':'66746678'}
 if(request.method==='HEAD')return new Response(null,{headers})
 const {readable,writable}=new TransformStream()
 async function assemble(){
  try{
   for(const p of parts){
    const part=await env.ASSETS.fetch(new URL(p,request.url).href)
    if(!part.ok)throw Error('Missing part')
    await part.body.pipeTo(writable,{preventClose:true})
   }
   await writable.close()
  }catch(e){await writable.abort(e)}
 }
 assemble()
 return new Response(readable,{headers})
}
