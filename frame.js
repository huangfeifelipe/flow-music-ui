// Only change the shelf viewport. Keep the player's original artwork intact.
  function frameInsets(rgba,n){
    const limit=Math.floor(n*.088),lo=Math.floor(n*.035),hi=n-lo;
    function band(index){
      const ratio=depth=>{
        let white=0;
        for(let j=lo;j<hi;j++){
          const p=4*index(depth,j),r=rgba[p],g=rgba[p+1],b=rgba[p+2];
          const min=Math.min(r,g,b);
          if(min>231&&Math.max(r,g,b)-min<18)white++
        }
        return white/(hi-lo)
      };
      let w=0;
      while(w<=limit&&ratio(w)>.985)w++;
      if(!w||w>limit)return 0;
      // A border must end in a sustained transition. Tiny writing on a white field is content.
      let inside=0;
      for(let d=w+1;d<=w+5;d++)inside+=ratio(d);
      if(inside>3.68)return 0;
      return (w+.85)/n
    }
    const left=band((d,j)=>n*j+d),right=band((d,j)=>n*j+n-1-d);
    const top=band((d,j)=>n*d+j),bottom=band((d,j)=>n*(n-1-d)+j);
    const inset=Math.max(left+right,top+bottom);
    if(!inset)return null;
    return {size:(100/(1-inset)).toFixed(3)+'%',
      position:(50+50*(left-right)/inset).toFixed(2)+'% '+(50+50*(top-bottom)/inset).toFixed(2)+'%'}
  }
  function fitArtwork(row,el){
    const src=row.cover;
    const apply=frame=>{
      if(el._fitted!==src)return;
      if(frame){
        el.style.setProperty('--art-fill',frame.size);
        el.style.setProperty('--art-origin',frame.position);
      }
    };
    if(!src||el._fitted===src||typeof Image==='undefined')return;
    el._fitted=src;
    el.style.removeProperty('--art-fill');el.style.removeProperty('--art-origin');
    if(row._frameSource!==src){
      row._frameSource=src;
      row._frame=new Promise(done=>{
        const im=new Image();
        if(!port)im.crossOrigin='anonymous';
        im.decoding='async';
        im.onerror=()=>done(null);
        im.onload=()=>{
          try{
            if(!im.width||Math.abs(im.width/im.height-1)>.035){done(null);return}
            const n=192,canvas=document.createElement('canvas');
            canvas.width=canvas.height=n;
            const ctx=canvas.getContext('2d',{willReadFrequently:true});
            ctx.drawImage(im,0,0,n,n);
            done(frameInsets(ctx.getImageData(0,0,n,n).data,n));
          }catch{done(null)}
        };
        im.src=src
      })
    }
    row._frame.then(apply)
  }
