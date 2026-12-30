// Estimate pen paths from the fonts on this device. Thin a small alpha mask,
// follow each connected line with a turning penalty, then spread the times
// back to the original shape. Nothing leaves the device.
function traceInk(image,latin){
  const {width:w,height:h,data}=image,N=w*h;
  const skin=new Uint8Array(N),path=new Uint8Array(N),field=new Uint32Array(N);
  const near=[-w,1-w,1,1+w,w,w-1,-1,-1-w];
  for(let i=w+1;i<N-w-1;i++)if(i%w&&i%w!==w-1)skin[i]=path[i]=Number(data[i*4+3]>54);
  let changed=true;
  for(let k=0;changed&&k<16;k++){
    changed=false;
    for(let side=0;side<2;side++){
      const clear=[];
      for(let i=w+1;i<N-w-1;i++)if(path[i]){
        const a=path[i-w],b=path[i+1],c=path[i+w],d=path[i-1];
        if(side?(a*b*d||a*c*d):(a*b*c||b*c*d))continue;
        let neighbors=0,edges=0,prev=path[i-1-w];
        for(let n=0;n<8;n++){const v=path[i+near[n]];edges+=v>prev;neighbors+=v;prev=v}
        if(neighbors>1&&neighbors<7&&edges===1)clear.push(i)
      }
      if(clear.length)changed=true;
      for(const i of clear)path[i]=0
    }
  }
  const seeds=[],queue=[];
  for(let i=0;i<N;i++)if(path[i]){
    let count=0;for(const d of near)count+=path[i+d];
    const x=i%w,y=Math.floor(i/w);
    seeds.push([i,latin?x+.1*y+(count>1?18:0):y+.54*x+(count>1?42:0)])
  }
  seeds.sort((a,b)=>a[1]-b[1]);
  let time=0;
  for(const [start] of seeds){
    if(!path[start])continue;
    let i=start,dx=0,dy=0;
    time+=3;
    while(i>=0){
      path[i]=0;field[i]=++time;queue.push(i);
      let best=-Infinity,pick=-1,nx=0,ny=0;
      for(const d of near){
        const j=i+d;if(!path[j])continue;
        const vx=j%w-i%w,vy=Math.floor(j/w)-Math.floor(i/w);
        const score=(vx*dx+vy*dy+.08*vx+.09*vy)/Math.hypot(vx,vy);
        if(score>best){best=score;pick=j;nx=vx;ny=vy}
      }
      dx=nx+.38*dx;dy=ny+.38*dy;i=pick
    }
  }
  for(let k=0;k<queue.length;k++){
    const i=queue[k];
    for(const d of near){
      const j=i+d;
      if(!field[j]&&skin[j]){field[j]=field[i];queue.push(j)}
    }
  }
  return {field,total:Math.max(1,time)}
}
function titleParts(title){
  const match=title.match(/^(.{1,})\s*([（(][^()（）]+[）)])$/u);
  if(match&&match[1].trim())return [match[1].trim(),match[2]];
  if(Array.from(title).length<15)return [title];
  const chars=Array.from(title),half=chars.length/2;
  let pivot=Math.round(half),best=half;
  for(let i=1;i<chars.length;i++)if(/\s|[·・—]/u.test(chars[i])&&Math.abs(i-half)<best){pivot=i;best=Math.abs(i-half)}
  if(best===half&&!/[\u3040-\u9fff]/u.test(title))return [title];
  return [chars.slice(0,pivot).join('').trim(),chars.slice(pivot).join('').trim()].filter(Boolean)
}
function scriptFilm(canvas,create,name,sheet){
  const W=canvas.width,H=canvas.height,g=canvas.getContext('2d');
  const rows=titleParts(name),parts=[];
  const east=/[\u3040-\u9fff\uac00-\ud7af]/u;
  let units=0,glyph=0,mainScale=0;
  for(let r=0;r<rows.length;r++){
    const text=rows[r],sub=r>0&&/^[（(]/.test(text);
    const tokens=text.match(/[\u3040-\u9fff\uac00-\ud7af]|[^\u3040-\u9fff\uac00-\ud7af\s]{1,14}|\s+/gu)||[];
    let x=0;const row=[];
    for(let k=0;k<tokens.length;k++){
      const t=tokens[k];
      if(!t.trim()){x+=.24;continue}
      const cn=east.test(t);
      const font=size=>cn?size+'px "Xingkai SC","LingWai SC","Kaiti SC","STKaiti","Songti SC","KaiTi",serif':
        'bold '+size+'px "Snell Roundhand","Brush Script MT","Bradley Hand",cursive';
      g.font=font(96);
      const advance=sheet&&cn?.91:Math.max(.2,g.measureText(t).width/96);
      const item={cn,t,font,x,advance};
      row.push(item);x+=advance-(cn?.035:0)
    }
    const scale=Math.min(W*(sub?.65:.8)/(x+.33),H*(sub?.213:r?.408:rows.length>1?.46:.525),sub?mainScale*.56:Infinity);
    if(!r)mainScale=scale;
    const cy=rows.length===1?.51:sub?.755:r?.733:/^[（(]/.test(rows[1])?.351:.29;
    if(r)units+=60;
    for(const [k,item] of row.entries()){
      const {cn,t,font,advance}=item;
      const px=Math.max(56,Math.min(276,Math.ceil(scale*1.14)));
      const high=create(Math.ceil(px*(advance+.68)),Math.ceil(px*1.53));
      const ink=high.getContext('2d');
      ink.font=font(px);ink.fillStyle='#fff1da';ink.strokeStyle='#fff2dc';
      const metric=ink.measureText(t);
      const center=(metric.actualBoundingBoxAscent-metric.actualBoundingBoxDescent)/2;
      const base=high.height/2+(Number.isFinite(center)?center:px*.31);
      if(cn&&sheet&&/[\u3400-\u9fff]/u.test(t)){
        const s=px*1.36;
        ink.save();ink.translate(high.width*.5,high.height*.5);ink.transform(1,0,-.045,1,0,0);
        ink.drawImage(sheet,(glyph%6)*256,Math.floor(glyph/6)*256,256,256,-s/2,-s/2,s,s);
        glyph++;ink.restore()
      }else{
      ink.save();ink.translate(.34*px,base);ink.transform(1,0,cn?-.135:0,1,0,0);
      ink.lineJoin='round';ink.lineWidth=px*(cn?.011:.008);ink.strokeText(t,0,0);ink.fillText(t,0,0);ink.restore();
      }
      const f=Math.min(1,61/px),w=Math.ceil(f*high.width),h=Math.ceil(f*high.height);
      const mask=create(w,h),c=mask.getContext('2d',{willReadFrequently:true});
      c.drawImage(high,0,0,w,h);
      const img=c.getImageData(0,0,w,h);
      const {field,total}=traceInk(img,!cn),length=Math.max(60,Math.min(total,(cn?320:Math.max(140,95*t.length))));
      parts.push({high,img,mask,c,field,total,at:units,length,scale:scale/px,
        x:(item.x-x/2+advance*.5)*scale,y:H*(cy-.5)+(cn?Math.sin(k*2)*scale*.027:0),angle:cn?Math.cos(k*2.43)*.035:0});
      units+=length+14
    }
  }
  const active=create(W,H),pen=active.getContext('2d');
  const end=Math.min(4620,Math.max(1770,1450+units*1.86));
  function draw(ms){
    const progress=(ms/end)*units;
    g.clearRect(0,0,W,H);g.save();g.translate(W/2,H/2);g.rotate(-.048);
    for(const p of parts){
      if(progress<p.at)continue;
      const {high,img,mask,c,field,total,scale}=p;
      const pct=Math.min(1,(progress-p.at)/p.length);
      if(pct>=1){
        g.save();g.translate(p.x,p.y);g.rotate(p.angle);g.scale(scale,scale);
        g.drawImage(high,-high.width/2,-high.height/2);g.restore();continue
      }
      const data=img.data;let tip=-1,min=Infinity;
      for(let i=0;i<field.length;i++){
        const t=field[i],d=pct*total-t;
        data[i*4+3]=t?Math.max(0,Math.min(255,255*(d+1.75)/2.75)):0;
        if(t&&Math.abs(d)<min){min=Math.abs(d);tip=i}
      }
      c.putImageData(img,0,0);
      pen.clearRect(0,0,W,H);
      pen.save();pen.translate(W/2+p.x,H/2+p.y);pen.rotate(p.angle);pen.scale(scale,scale);pen.translate(-high.width/2,-high.height/2);
      pen.drawImage(high,0,0);pen.globalCompositeOperation='destination-in';
      pen.drawImage(mask,0,0,high.width,high.height);pen.restore();
      g.drawImage(active,-W/2,-H/2);
      if(tip!==-1){
        g.save();g.translate(p.x,p.y);g.rotate(p.angle);
        const x=((tip%mask.width+.5)/mask.width-.5)*scale*high.width;
        const y=((Math.floor(tip/mask.width)+.5)/mask.height-.5)*scale*high.height;
        const rad=H*.052,glow=g.createRadialGradient(x,y,0,x,y,rad);
        glow.addColorStop(0,'#fff8dabe');glow.addColorStop(.25,'#ffc27974');glow.addColorStop(1,'#ffba6f00');
        g.fillStyle=glow;g.fillRect(x-rad,y-rad,2*rad,2*rad);g.restore()
      }
    }
    g.restore()
  }
  return {draw,end}
}
const handwriting=(()=>{
  const stage=q('.fx-impact'),button=q('.fx-ink'),canvas=button.querySelector('canvas');
  const create=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c};
  let frame=0,current='',bitmap='',done=false,serial=0;
  function stop(){
    ++serial;cancelAnimationFrame(frame);frame=0;
    current='';bitmap='';done=false;button.hidden=true;stage.classList.remove('writing');
    button.style.opacity='';button.style.transform='';
    q('.fx-lines').inert=false;lyrics.reflect()
  }
  function ready(){if(done&&stage.classList.contains('has-lyrics'))stop()}
  function show(raw,png,still=false){
    stop();const name=String(raw||'').trim();
    if(!name||reduce||!canvas.getContext?.('2d'))return;
    const mine=serial;
    current=name;bitmap=png;
    const sheet=png?.startsWith('data:image/png;base64,')?new Image():null;
    if(sheet)sheet.src=png;
    const w=Math.round(Math.min(1632,Math.max(600,(button.parentElement.clientWidth||960)*Math.min(2,window.devicePixelRatio||1))));
    const h=Math.round(w*(mm?.32:.38));
    canvas.width=w;canvas.height=h;
    canvas.style.objectFit='contain';
    stage.classList.add('writing');button.hidden=false;button.style.opacity='0';
    button.setAttribute('aria-label',name+' · 跳过手写');
    q('.fx-lines').inert=true;lyrics.reflect();
    let film=null,start=null,wait=0;
    const run=ts=>{
      if(serial!==mine)return;
      try{
        if(!film&&sheet&&!sheet.complete&&wait++<5){frame=requestAnimationFrame(run);return}
        if(!film)film=scriptFilm(canvas,create,name,sheet?.naturalWidth?sheet:null);
        if(start===null)start=ts;
        const finish=film.end+690,ms=still?finish:ts-start;
        const fading=stage.classList.contains('has-lyrics');
        film.draw(Math.min(ms,film.end));
        button.style.opacity=String(Math.min(1,ms/170,fading?Math.max(0,(finish-ms)/320):1));
        if(ms<finish){frame=requestAnimationFrame(run);return}
        done=true;frame=0;film=null;
        if(fading)stop();
        else button.setAttribute('aria-label',name+' · 重播手写')
      }catch{stop()}
    };
    frame=requestAnimationFrame(run)
  }
  button.onclick=()=>show(current,bitmap,!done);
  return {show,stop,ready,steady:t=>{if(t&&!current)show(t.name,t.ink,true)}}
})();
