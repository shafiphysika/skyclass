const parts=["/eve/book-0.bin", "/eve/book-1.bin", "/eve/book-2.bin", "/eve/book-3.bin"]
export async function onRequest({request,env}){
 const headers={'Content-Type':'application/vnd.openxmlformats-officedocument.presentationml.presentation','Content-Disposition':'attachment; filename="The Night Before Christmas - Final Classroom Edition.pptx"','Content-Length':'60184623'}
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
