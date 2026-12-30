// Only the low-resolution field under the glass is drawn here. The sleeves
  // use the originals. Both passes use the same fractional carousel position.
  const backdrop=browse.querySelector('.fx-frost');
  const field=document.createElement('canvas');
  field.className='fx-shift';field.hidden=true;backdrop.append(field);
  const brush=typeof Image!=='undefined'&&field.getContext?.('2d',{alpha:false});
  const swatches=new Map();
  let shadeFrame=0,lastShade=0;
  function sizeField(w,h){
    if(!brush)return;
    const ratio=192/Math.max(1,w,h),x=Math.round(w*ratio),y=Math.round(h*ratio);
    if(x&&y&&(x!==field.width||y!==field.height)){
      field.width=x;field.height=y;field.hidden=true;lastShade=0
    }
  }
  function shadeLater(){
    if(shadeFrame||queueOpen())return;
    shadeFrame=requestAnimationFrame(()=>{
      shadeFrame=0;
      if(!frame)drawField()
    })
  }
  function prime(row){
    if(!brush||reduce||!row?.cover)return null;
    const src=row.cover;
    if(swatches.has(src))return swatches.get(src);
    if(!src.startsWith('data:image/'))return null;
    const swatch={tile:null};
    swatches.set(src,swatch);
    if(swatches.size>36)swatches.delete(swatches.keys().next().value);
    const img=new Image();
    img.decoding='async';
    img.onload=()=>{
      if(swatches.get(src)!==swatch||!img.width||!img.height)return;
      const tile=document.createElement('canvas'),side=192;
      const ratio=side/Math.max(img.width,img.height);
      tile.width=Math.max(1,Math.round(img.width*ratio));tile.height=Math.max(1,Math.round(img.height*ratio));
      const pen=tile.getContext('2d',{alpha:false});
      if(!pen)return;
      pen.drawImage(img,0,0,tile.width,tile.height);
      swatch.tile=tile;
      if(data.length&&(data[mod(Math.floor(position))].cover===src||data[mod(Math.ceil(position))].cover===src))shadeLater();
    };
    img.src=src;
    return swatch
  }
  function paintTile(image,offset,opacity){
    if(!image||opacity<=0)return;
    // Zoom out toward the centre. The extra image area covers every pixel during a pan.
    const w=field.width,h=field.height;
    const z=Math.max(w/image.width,h/image.height)*(1+.19*Math.abs(offset));
    const tw=image.width*z,th=image.height*z;
    brush.globalAlpha=opacity;
    brush.drawImage(image,(w-tw)*.5+(mm?0:w*.089*offset),(h-th)*.5+(mm?h*.089*offset:0),tw,th)
  }
  function drawField(){
    if(!data.length||queueOpen())return;
    const current=data[index()];
    if(!brush||reduce){
      if(current.cover!==undefined||!backdrop._visible)showWall(browse,current.cover,current.tone||section?.tone);
      return
    }
    const from=Math.floor(position),t=position-from;
    const a=data[mod(from)],b=data[mod(from+1)];
    const one=prime(a)?.tile,two=prime(b)?.tile;
    if((!one&&!two)||(t===0&&!one)){
      // Hold the previous image during a slow Music response; never show a blank frame.
      if(current.cover===''||field.hidden&&!backdrop._visible){
        field.hidden=true;showWall(browse,current.cover,current.tone||section?.tone)
      }
      return
    }
    const blend=one&&two?t*t*(3-2*t):two?1:0;
    const dt=lastShade?clamp((stamp-lastShade)/1000,.001,.05):1/60;
    // Blend successive frames during fast coasting so alternating light/dark
    // artwork stays fluid. Slow drags are exactly reversible, with no delay.
    const tau=coasting?clamp((Math.abs(speed)-3)*.006,0,.13):0;
    const alpha=tau&&!field.hidden?1-Math.exp(-dt/tau):1;
    const amount=blend*alpha;
    if(amount<1)paintTile(one,-t,alpha===1?1:(alpha-amount)/(1-amount));
    paintTile(two,1-t,amount);
    brush.globalAlpha=1;lastShade=stamp;
    if(field.hidden){
      field.hidden=false;
      if(backdrop._fade){backdrop._fade.cancel();backdrop._fade=null}
      if(backdrop._visible&&field.animate)field.animate([{opacity:0},{opacity:1}],{duration:185,easing:'ease-out'})
    }
  }
  function prepareNearby(){
    for(const d of [0,1,-1,2,-2]){
      const song=data[mod(index()+d)];
      prime(song)
    }
    warmCovers()
  }

  // Keep a single outgoing layer. Playback identity, not an expected queue index,
  // drives the blend. The Music app owns the actual audio crossfade.
  let tail=null;
  function clearTail(){
    if(!tail)return;
    const old=tail;tail=null;old.fade.cancel();old.layer.remove()
  }
  function blendTrack(before,after){
    if(!after.playing){clearTail();return}
    if(!before.song||!after.song||before.song.id===after.song.id)return;
    clearTail();
    if(reduce||document.hidden||gesture||wheelActive||entering||!before.playing)return;
    if(!impact.visible()&&(section?.id!==after.pid||data[index()]?.id!==before.song.id))return;
    const from=before.song.cover||listed(before.pid)?.songs?.find(item=>item.id===before.song.id)?.cover;
    if(!from||from===after.song.cover)return;
    const host=backdrop;
    const layer=document.createElement('div');
    if(!layer.animate)return;
    layer.className='fx-wall fx-afterglow';layer.style.zIndex='4';
    photo(layer,from);host.append(layer);
    const left=before.song.seconds-before.elapsed;
    const natural=before.song.seconds>0&&left>=-1&&left<=7.5&&after.elapsed<8;
    const duration=natural?Math.max(700,6000-1000*after.elapsed):520;
    const fade=layer.animate([{opacity:1},{opacity:0}],{duration,easing:'ease-in-out',fill:'forwards'});
    tail={fade,layer};
    fade.onfinish=()=>{layer.remove();if(tail?.layer===layer)tail=null}
  }
