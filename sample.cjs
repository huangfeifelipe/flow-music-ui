// Self-contained visual fixtures. All tracks and covers are synthetic.
const colors=['#36c3af','#c85760','#cea061','#6487d2','#aa65ba','#6aa654'];
function tile(i){
  const color=colors[i%colors.length];
  const svg='<svg xmlns="http://www.w3.org/2000/svg" width="480" height="480">'+
    '<defs><linearGradient id="tone" x2="1" y2="1"><stop stop-color="'+color+'"/>'+
    '<stop offset="1" stop-color="#14152a"/></linearGradient></defs>'+
    '<rect width="480" height="480" fill="url(#tone)"/>'+
    '<g fill="none" stroke="#fff" stroke-opacity=".54" stroke-width="2">'+
    Array.from({length:22},(_,k)=>'<ellipse cx="'+(140+i%4*52+k*2)+'" cy="'+(120+k*12)+
      '" rx="'+(204-4*k)+'" ry="'+(32+4*k)+'" transform="rotate('+(i*22)+' 240 240)"/>').join('')+
    '</g></svg>';
  return 'data:image/svg+xml,'+encodeURIComponent(svg)
}
// Original captions for demonstrating timing without any audio or external files.
const phrases=Array.from({length:8},(_,i)=>'示例字幕 '+(i+1));
const lyrics=Array.from({length:45},(_,n)=>{
  const t=4*n;
  const pad=v=>String(v).padStart(2,'0');
  return '['+pad(Math.floor(t/60))+':'+pad(t%60)+'.00]'+phrases[n%phrases.length]
}).join('\n');
module.exports=Array.from({length:12},(_,n)=>({
  id:n?'demo'+n:'daily',name:'Demo '+(n+1),tone:colors[n%colors.length],
  songs:[0,1].map(i=>({name:'Example '+(n+1)+'-'+(i+1),artist:'Demo',demoText:true,lyrics:i?lyrics:'',seconds:180,bpm:102+i*18,cover:tile(n+i*3)}))
}))
