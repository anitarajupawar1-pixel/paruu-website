(function(){
var cv=document.getElementById('orb'),cx=cv.getContext('2d'),W=256;
var im=new Image(),px=null;
function col(){var c=getComputedStyle(document.body).getPropertyValue('--c').trim();
 if(c[0]!=='#')return[224,86,154];
 if(c.length===4)c='#'+c[1]+c[1]+c[2]+c[2]+c[3]+c[3];
 return[parseInt(c.slice(1,3),16),parseInt(c.slice(3,5),16),parseInt(c.slice(5,7),16)];}
function tint(){if(!px)return;var c=col(),o=cx.createImageData(W,W),d=o.data,s=px.data;
 for(var i=0;i<s.length;i+=4){var a=s[i]/255,g=s[i+1]/255,k=a*.5;
  d[i]=c[0]*(1-k)+255*k;d[i+1]=c[1]*(1-k)+255*k;d[i+2]=c[2]*(1-k)+255*k;
  d[i+3]=Math.min(1,a+g*.2)*255;}
 cx.putImageData(o,0,0);}
im.onload=function(){var t=document.createElement('canvas');t.width=t.height=W;var x=t.getContext('2d');x.drawImage(im,0,0,W,W);px=x.getImageData(0,0,W,W);tint();};
im.src='paruu_face.png';
new MutationObserver(tint).observe(document.body,{attributes:true,attributeFilter:['style']});
})();
