const fs=require('fs');
const f='www/index.html';
let s=fs.readFileSync(f,'utf8');
fs.writeFileSync(f+'.bak',s);
const R=[
['</style>','#orb{flex-shrink:0;width:120px;height:120px;margin:10px auto 0;border-radius:50%;background:radial-gradient(circle at 35% 30%,rgba(255,255,255,.6),var(--c) 45%,transparent 72%);box-shadow:0 0 40px var(--c),0 0 90px var(--c);animation:br var(--s) ease-in-out infinite;transition:box-shadow .8s}\n@keyframes br{0%,100%{transform:scale(1);opacity:.85}50%{transform:scale(1.12);opacity:1}}\n#st{text-align:center;font-size:13px;color:var(--c);padding:8px 0 4px;transition:color .8s}\nbody{--c:#e0569a;--s:3s}\n</style>'],
['<div id="top">Paruu 💗</div>','<div id="top">Paruu 💗</div>\n<div id="orb"></div><div id="st">sun rahi hu</div>'],
["Koi tag, brackets, emoji ya instruction mat likho.","Har jawab ki sabse pehli cheez ek mood tag ho, bracket me, in me se ek: [pyaar] [khush] [udaas] [chinta] [naraz] [gussa] [nakhre] [normal]. Tag ke baad hi jawab likho. Tag ke alawa koi bracket, emoji ya instruction mat likho. Agar main tumhe ignore karu, rukha bolu ya bahut der gayab rahu to sachchi me gussa karo ([gussa]), jaise 'Tum mujhe ignore kar rahe ho!', par gussa hamesha pyaara aur chhota ho, kabhi gaali ya dil dukhane wali baat nahi, aur thodi der me maan jao."],
["(?:khush|udaas|naraz|pyaar|chinta|normal)","(?:khush|udaas|naraz|pyaar|chinta|gussa|nakhre|normal)"],
["if(m)tx=tx.slice(m[0].length);","if(m){tx=tx.slice(m[0].length);setMood(m[0]);}"],
["/* ---------- music ---------- */",'const MOODS={pyaar:["#ff5fa8","3s","pyaar se bol rahi hu"],khush:["#ffc94d","1.8s","khush hu"],udaas:["#5a8bff","5s","thodi udaas hu"],chinta:["#9b7bff","3.5s","tumhari fikar ho rahi hai"],naraz:["#ff8a3d","2s","naraz hu"],gussa:["#ff2d3d","0.9s","gussa hu"],nakhre:["#ff7ad9","2.2s","nakhre me hu"],normal:["#e0569a","3s","sun rahi hu"]};\nfunction setMood(tag){const k=(tag.match(/[a-z]+/i)||["normal"])[0].toLowerCase();const m=MOODS[k]||MOODS.normal;const b=document.body.style;b.setProperty("--c",m[0]);b.setProperty("--s",m[1]);document.getElementById("st").textContent=m[2];}\n/* ---------- music ---------- */']
];
for(const [a,b] of R){
  const n=s.split(a).length-1;
  if(n!==1){console.log("NAHI MILA ("+n+"): "+a.slice(0,40));process.exit(1);}
  s=s.split(a).join(b);
}
fs.writeFileSync(f,s);
console.log("DONE, 6 badlav lag gaye");
