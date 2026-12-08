const fs=require('fs');
const f='www/index.html';
let s=fs.readFileSync(f,'utf8');
const R=[
['err=m+": "+res.status;continue;','err+=m.replace("gemini-","")+": "+res.status+" | ";continue;'],
['}catch(e){err=m+": "+(e.name||e);}}','}catch(e){err+=m.replace("gemini-","")+": "+(e.name||e)+" | ";}}']
];
fs.writeFileSync(f+'.bak4',s);
for(const [a,b] of R){
  const n=s.split(a).length-1;
  if(n!==1){console.log("NAHI MILA ("+n+"): "+a.slice(0,40));process.exit(1);}
  s=s.split(a).join(b);
}
fs.writeFileSync(f,s);
console.log("DONE, 2 badlav lag gaye");
