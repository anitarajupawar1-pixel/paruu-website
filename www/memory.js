const Mem=(()=>{
let db=null;
function open(){return new Promise((res,rej)=>{
  if(db)return res(db);
  const r=indexedDB.open("paruu",1);
  r.onupgradeneeded=()=>r.result.createObjectStore("mem",{keyPath:"id",autoIncrement:true});
  r.onsuccess=()=>{db=r.result;res(db);};
  r.onerror=()=>rej(r.error);
});}
async function embed(text,type){
  const key=localStorage.getItem("k");
  const ac=new AbortController();const to=setTimeout(()=>ac.abort(),4000);
  try{
    const res=await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-embedding-001:embedContent",{
      method:"POST",signal:ac.signal,
      headers:{"Content-Type":"application/json","x-goog-api-key":key},
      body:JSON.stringify({content:{parts:[{text}]},taskType:type,outputDimensionality:256})
    });
    if(!res.ok)return null;
    const v=(await res.json()).embedding.values;
    const n=Math.sqrt(v.reduce((a,b)=>a+b*b,0))||1;
    return v.map(x=>x/n);
  }catch(e){return null;}finally{clearTimeout(to);}
}
async function all(){
  const d=await open();
  return new Promise((res,rej)=>{
    const r=d.transaction("mem").objectStore("mem").getAll();
    r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);
  });
}
async function save(text){
  try{
    if(text.trim().length<12)return;
    const vec=await embed(text,"RETRIEVAL_DOCUMENT");
    if(!vec)return;
    const d=await open();
    d.transaction("mem","readwrite").objectStore("mem").add({text,vec,ts:Date.now()});
  }catch(e){}
}
async function recall(q){
  try{
    const items=await all();
    if(!items.length)return "";
    const qv=await embed(q,"RETRIEVAL_QUERY");
    if(!qv)return "";
    const top=items.map(m=>({m,s:m.vec.reduce((a,b,i)=>a+b*qv[i],0)}))
      .filter(x=>x.s>0.5).sort((a,b)=>b.s-a.s).slice(0,4);
    if(!top.length)return "";
    return "\n\nPurani baatein jo tumhe yaad hain (sirf kaam aaye to use karo, warna ignore karo):\n"+
      top.map(x=>"- ("+new Date(x.m.ts).toLocaleDateString("en-IN")+") "+x.m.text).join("\n");
  }catch(e){return "";}
}
return {save,recall,all};
})();
