// Album pixels become a shallow relief of points. No microphone or audio samples.
  const impact=(()=>{
    const stage=q('.fx-impact'),title=stage.querySelector('strong'),control=q('.fx-visual');
    const canvas=stage.querySelector('canvas');
    const holder=q('.mine-light');
    let light=null;
    const sw=q('.fx-mine');
    function releaseLight(){if(light){light.dispose();light=null}holder.hidden=true}
    sw.setAttribute('aria-checked',String(lit));
    sw.disabled=reduce||!globalThis.THREE;
    if(sw.disabled){lit=false;sw.setAttribute('aria-checked','false')}
    sw.onclick=()=>{lit=!lit;sw.setAttribute('aria-checked',String(lit));if(!lit)releaseLight();else scheduleImpact()};
    let particles=!reduce, sampled=false;
    const dust=q('.fx-particles');
    function refreshParticles(){
      stage.classList.toggle('image-dj',particles&&sampled&&amount>0&&!stage.classList.contains('still-art'));
      dust.setAttribute('aria-checked',String(particles));
    }
    dust.disabled=reduce;
    dust.onclick=()=>{particles=!particles;refreshParticles();preview=instant();scheduleImpact()};
    const original=q('.fx-original-art'),credit=q('.fx-original small');
    const ambient=document.createElement('div');
    ambient.className='fx-wall';ambient.style.zIndex='3';ambient.hidden=true;backdrop.append(ambient);
    let active=false,engine=null,request=0,birth=0,phase=0,prior=0,current=null,src='',generation=0;
    const strip=q('.fx-tempo'),tap=q('.fx-tap'),meter=q('.fx-meter'),wash=q('.fx-pulse');
    const track=q('.fx-dj-track input'),elapsed=q('.fx-dj-track span'),prev=q('.fx-dj-prev');
    const button=q('.fx-beat-style'),badge=q('.fx-effect-label'),audioOptions=q('.fx-audio-options');
    const styles=[
      ['脉冲','M3 12h4l3-8 4 16 3-8h4'],
      ['涟漪','M4 7a9 9 0 0 0 0 10m16-10a9 9 0 0 1 0 10M8 9a5 5 0 0 0 0 6m8-6a5 5 0 0 1 0 6M12 11v2'],
      ['流光','M3 14Q6 6 10 12T21 9M3 19Q6 11 10 17T21 14M3 9Q6 1 10 7T21 4'],
      ['星尘','M12 2l2.2 7.8L22 12l-7.8 2.2L12 22l-2.2-7.8L2 12l7.8-2.2Z']
    ];
    let styleIndex=0,preview=-Infinity,badgeMotion=null,amount=.75;
    const gains=all('.fx-gain-input');
    function setStrength(level,flash=false){
      if(level==null||!Number.isFinite(+level))return;
      const n=clamp(Math.round(+level),0,100);
      amount=n/100;refreshParticles();
      for(const range of gains){
        range.value=String(n);
        range.style.setProperty('--power',n+'%');
        range.setAttribute('aria-valuetext',n?n+'%':'关闭');
        range.parentNode.querySelector('output').textContent=n+'%'
      }
      if(flash&&active){preview=instant();scheduleImpact()}
    }
    for(const range of gains){
      range.oninput=()=>setStrength(range.value,true);
      range.onchange=()=>{
        setStrength(range.value,true);
        if(port)send('strength',{level:Math.round(amount*100)});
        else try{localStorage.setItem('flow.visualStrength',String(Math.round(amount*100)))}catch{}
      }
    }
    if(!port)try{setStrength(localStorage.getItem('flow.visualStrength'))}catch{}
    button.onclick=()=>{
      if(!active)return;
      styleIndex=(styleIndex+1)%styles.length;
      const [name,path]=styles[styleIndex];
      button.querySelector('path').setAttribute('d',path);
      button.setAttribute('aria-label',button.title='切换鼓点效果 · '+name);
      stage.dataset.effect=String(styleIndex);
      badge.textContent=name;
      badgeMotion?.cancel();
      badgeMotion=badge.animate?.([{opacity:0,transform:'translateY(5px)'},{opacity:1,offset:.13},{opacity:1,offset:.70},{opacity:0,transform:'translateY(-4px)'}],{duration:1180});
      preview=instant();scheduleImpact()
    };
    let scrub=null,offset=0,clockTime=0,renderTime=0,lastText='',seekTarget=null;
    const instant=()=>typeof performance==='undefined'?0:performance.now();
    track.step='0.01';
    const positionAt=ts=>clamp(offset+(now.playing?Math.max(0,ts-clockTime)/1000:0),0,now.song?.seconds||Infinity);
    function displayProgress(at){
      const length=now.song?.seconds;
      track.disabled=!length||!!now.ended;
      if(!scrub)track.value=length?clamp(at/length,0,1)*1000:0;
      const text=time(at||0);
      if(text!==lastText){
        lastText=text;elapsed.textContent=text;
        track.setAttribute('aria-valuetext',text+' / '+time(length||0))
      }
      track.style.setProperty('--elapsed',(Number(track.value)/10).toFixed(3)+'%')
    }
    function seek(seconds,id){
      if(now.ended){notice('播放队列已结束，点播放可重新开始');return}
      if(!active||!id||id!==now.song?.id||current?.id!==id||!Number.isFinite(seconds)||!now.song.seconds)return;
      seconds=clamp(seconds,0,now.song.seconds);
      if(port){
        seekTarget={at:seconds,until:instant()+900};
        send('seek',{tid:id,seconds})
      }else now.elapsed=seconds;
      offset=seconds;clockTime=instant();anchor=clockTime-seconds*1000;
      displayProgress(seconds);lyrics.seek(seconds);scheduleImpact()
    }
    track.oninput=()=>{
      scrub=now.song?.id;
      const at=(now.song?.seconds||0)*Number(track.value)/1000;
      displayProgress(at);lyrics.seek(at)
    };
    track.onpointercancel=()=>{scrub=null;clock(true)};
    track.onblur=()=>{if(scrub)track.onpointercancel()};
    track.onchange=()=>{
      const id=scrub||now.song?.id;scrub=null;
      seek((now.song?.seconds||0)*Number(track.value)/1000,id)
    };
    let anchor=0,manual=0,taps=[],real=false,lastBeat=-Infinity,strength=0;
    function clock(reset=false){
      if(!active||scrub||current?.id!==now.song?.id)return;
      const ts=instant(),raw=now.elapsed||0;
      if(seekTarget&&!reset&&ts<seekTarget.until&&Math.abs(raw-seekTarget.at)>1.4)return;
      seekTarget=null;
      const estimate=positionAt(ts),error=raw-estimate;
      // Correct small polling jitter gently. Seeks and pauses must be immediate.
      offset=reset||!now.playing||Math.abs(error)>.7?raw:estimate+.14*error;
      clockTime=ts;
      displayProgress(offset);lyrics.clock(offset);
      if(!manual)anchor=ts-offset*1000
    }
    function beat(ts){
      if(!now.playing||!active||current?.id!==now.song?.id)return 0;
      if(real)return strength*Math.exp(-Math.max(0,ts-lastBeat)/137);
      let bpm=manual||Number(now.song?.bpm);
      if(!(bpm>=40&&bpm<=260))return 0;
      if(bpm>155)bpm/=2;
      const interval=60000/bpm;
      const f=((ts-anchor)%interval+interval)%interval;
      return (1-Math.exp(-f/14))*Math.exp(-f/132)*1.4
    }
    function label(){
      const bpm=manual||Number(now.song?.bpm);
      tap.textContent=bpm&&now.playing?Math.round(bpm)+' BPM':'点按跟拍';
      audioOptions.hidden=!active||!now.playing;
      meter.hidden=!port||!now.playing;
      meter.setAttribute('aria-pressed',String(real));
      meter.textContent=real?'实时鼓点 · 开':'实时鼓点'
    }
    function halt(){
      if(real)send('pulse',{enabled:false});
      real=false;strength=0;lastBeat=-Infinity
    }
    function receive(ev){
      if(!active||!real)return;
      if(ev.type==='meter'&&!ev.enabled){halt();label();meter.textContent='未连接 · 重试'}
      if(ev.type==='kick'&&now.playing){
        const t=instant();
        if(t-lastBeat>365){strength=clamp(ev.value,0,1);lastBeat=t}
      }
    }
    meter.onclick=e=>{
      if(!port||!active||!now.playing||!e.isTrusted)return;
      if(real)halt();
      else{real=true;send('pulse',{enabled:true})}
      label()
    };
    tap.onclick=()=>{
      if(!active||!now.playing)return;
      halt();
      const t=instant(),gap=t-taps.at(-1);
      if(gap<230||gap>1500)taps=[];
      taps.push(t);if(taps.length>6)taps.shift();
      if(taps.length>1){manual=60000*(taps.length-1)/(t-taps[0]);anchor=t}
      label();if(taps.length===1)tap.textContent='再点一下'
    };
    const vertex=`
      precision highp float;
      attribute vec2 home;
      attribute vec3 color;
      attribute vec3 seed;
      uniform vec2 viewport;
      uniform float size, spacing, age, phase, kick, effect, energy, centerY;
      varying mediump vec4 tint;
      varying mediump vec2 grain;
      void main(){
        vec2 p=home;
        float lum=dot(color,vec3(.2126,.7152,.0722));
        float r=length(p);
        vec2 dir=p/max(r,.001);
        float t=max(0.,age-.13*r);
        float lift=1.-exp(-t*12.);
        float hit=energy*pow(t*5.8,1.2)*exp(1.2-t*6.96);
        float ridge=energy*exp(-100.*pow(abs(r-age*1.75),2.));
        float sparks=step(.936,seed.x);
        float wave=sin(p.x*8.+p.y*4.-phase*1.46)+cos(6.*p.y+phase);
        float flutter=sin(14.*r-2.*phase+wave*.85);
        float edge=smoothstep(.28,.52,max(abs(p.x),abs(p.y)));
        // A continuous directional field combs the sampled cover into a moving relief.
        float slow=phase*.73*min(energy*2.,1.);
        float fold=sin(p.y*9.+p.x*3.2+slow+1.1*sin(p.x*7.-slow));
        float curl=cos(p.x*9.-slow*.84+1.55*fold);
        float silk=sin(p.y*17.-p.x*6.+slow*.92+.82*curl);
        vec2 flow=vec2(fold+.39*silk,curl+.44*fold);
        p+=energy*lift*flow*vec2(.011,.012);
        float theta=.77*curl+.63*fold+.26*silk+.19*wave+(.21+.19*edge)*(seed.x-.5);
        grain=vec2(cos(theta),-sin(theta));
        float loose=seed.x*seed.x*(.0018+.016*edge+.004*abs(wave));
        p+=energy*vec2(wave,flutter)*(.0025+.005*edge)*lift;
        p+=(seed.yz-.5)*(energy*loose+hit*(.04+.1*seed.x));
        float ripple=sin(r*36.-phase*6.);
        if(effect<.5) p+=dir*kick*(.007+.027*seed.y);
        else if(effect<1.5) p+=dir*(energy*.013+.033*kick)*ripple;
        else if(effect<2.5) p.x+=(energy*.018+.063*kick)*sin(p.y*12.+phase*3.);
        else p+=(seed.yz-.5)*seed.x*seed.x*(energy*.10+kick*.49);
        p+=dir*(.020*ridge+hit*(.032+seed.x*seed.x*.116+sparks*seed.y*.78));
        p+=vec2(-dir.y,dir.x)*(.052*hit*(1.-r));
        float spin=energy*.15*sin(phase*.74)-.42*hit;
        float z=.07*(lum-.45)+energy*(.018*wave+.007*flutter)+.18*(seed.y-.5)*hit;
        float depth=z*cos(spin)-p.x*sin(spin);
        p.x=p.x*cos(spin)+z*sin(spin);
        p.y+=energy*.012*sin(phase+.7)*p.x+.034*depth;
        float zoom=(1.-energy*.23*(1.-lift)+.21*hit+.048*kick)/(1.-.47*depth);
        gl_Position=vec4((p*zoom*size*2.)/viewport+vec2(0.,centerY),0.,1.);
        gl_PointSize=max(1.6,spacing*(1.64+.9*seed.z+.35*lum+.42*ridge+.14*hit)*zoom);
        vec3 rgb=pow(color,vec3(.82))*(1.14+.44*hit+.16*kick)+vec3(.045,.057,.073);
        rgb+=vec3(.55,.72,.96)*(ridge*.68+sparks*.6*hit);
        if(effect>.5&&effect<1.5)rgb+=vec3(.12,.32,.48)*kick*(ripple+.5);
        if(effect>1.5&&effect<2.5)rgb=rgb.bgr*vec3(.87,1.,1.12);
        if(effect>2.5)rgb+=vec3(.52,.35,.18)*seed.x*kick;
        rgb*=.9+.14*silk+.16*curl+.28*seed.y;
        rgb+=vec3(.045,.077,.09)*smoothstep(.2,1.,fold)*lum;
        tint=vec4(rgb,.91-.27*hit);
      }`;
    const fragment=`
      precision mediump float;
      varying mediump vec4 tint;
      varying mediump vec2 grain;
      void main(){
        vec2 v=gl_PointCoord-.5;
        vec2 local=vec2(dot(v,grain),dot(v,vec2(-grain.y,grain.x)));
        float d=length(local*vec2(1.,3.85));
        float a=(1.-smoothstep(.18,.5,d))*tint.a;
        gl_FragColor=vec4(tint.rgb*a,a);
      }`;
    function create(){
      const gl=canvas.getContext?.('webgl',{alpha:true,antialias:false,depth:false,powerPreference:'low-power'});
      if(!gl?.createShader)return null;
      const program=gl.createProgram();
      for(const [type,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
        const shader=gl.createShader(type);
        gl.shaderSource(shader,source);gl.compileShader(shader);
        if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))return null;
        gl.attachShader(program,shader);gl.deleteShader(shader)
      }
      gl.linkProgram(program);
      if(!gl.getProgramParameter(program,gl.LINK_STATUS))return null;
      gl.useProgram(program);
      gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
      const uniforms={};
      for(const name of ['viewport','size','spacing','age','phase','kick','effect','energy','centerY'])uniforms[name]=gl.getUniformLocation(program,name);
      const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
      for(const [name,n,offset] of [['home',2,0],['color',3,2],['seed',3,5]]){
        const a=gl.getAttribLocation(program,name);gl.enableVertexAttribArray(a);
        gl.vertexAttribPointer(a,n,gl.FLOAT,false,32,offset*4)
      }
      let n=0;
      function load(img){
        n=mm?128:228;
        let pixels;
        if(img){
          try{
            const tile=document.createElement('canvas');tile.width=tile.height=n;
            const ctx=tile.getContext('2d');
            ctx.drawImage(img,0,0,n,n);pixels=ctx.getImageData(0,0,n,n).data
          }catch{}
        }
        sampled=!!pixels;refreshParticles();
        const points=new Float32Array(n*n*8);
        let seed=7139;
        const rand=()=>{seed=(Math.imul(seed,1664525)+1_013_904_223)>>>0;return seed/(2**32)};
        for(let i=0;i<n*n;i++){
          const j=i*8,x=(i%n+.5)/n-.5,y=.5-(Math.floor(i/n)+.5)/n;
          points[j]=x+(rand()-.5)*.69/n;points[j+1]=y+(rand()-.5)*.69/n;
          if(pixels){
            for(let k=0;k<3;k++)points[j+2+k]=pixels[i*4+k]/255
          }else{
            const v=.5+.5*Math.sin(24*Math.hypot(x,y)+6*Math.sin(4*x));
            points[j+2]=.14+.58*v;points[j+3]=.31+.43*v;points[j+4]=.52+.4*v
          }
          points[j+5]=rand();points[j+6]=rand();points[j+7]=rand()
        }
        gl.bufferData(gl.ARRAY_BUFFER,points,gl.STATIC_DRAW)
      }
      function draw(age,phase,kick){
        const dpr=Math.min(2,window.devicePixelRatio||1);
        const w=Math.round(canvas.clientWidth*dpr),h=Math.round(canvas.clientHeight*dpr);
        if(!w||!h)return;
        if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;gl.viewport(0,0,w,h)}
        const centered=!mm&&stage.classList.contains('writing')&&!stage.classList.contains('has-lyrics');
        gl.uniform1f(uniforms.centerY,centered?.10:.077);
        const side=centered?Math.min(w*.74,h*.63):stage.classList.contains('has-lyrics')?Math.min(w*.77,h*(root.classList.contains('is-cinema')&&!mm?.695:.666)):Math.min(w*.72,h*.58);
        gl.uniform2f(uniforms.viewport,w,h);
        gl.uniform1f(uniforms.size,side);gl.uniform1f(uniforms.spacing,side/n*1.24);
        gl.uniform1f(uniforms.effect,styleIndex);gl.uniform1f(uniforms.energy,amount);
        gl.uniform1f(uniforms.kick,kick);gl.uniform1f(uniforms.age,age);gl.uniform1f(uniforms.phase,phase);
        gl.clear(gl.COLOR_BUFFER_BIT);gl.drawArrays(gl.POINTS,0,n*n)
      }
      return {load,draw}
    }
    function scheduleImpact(){
      if(active&&!reduce&&typeof Image!=='undefined'&&!request&&!document.hidden)request=requestAnimationFrame(draw)
    }
    function draw(ts){
      request=0;
      if(!active||document.hidden)return;
      if(!birth)birth=ts;
      if(prior&&amount>0&&now.playing)phase+=Math.min(50,ts-prior)/1000;
      prior=ts;
      const age=(ts-birth)/1000;
      if(!scrub&&now.playing&&ts-renderTime>=1000/40){
        renderTime=ts;
        const t=positionAt(ts);
        lyrics.clock(t);
        if(!root.classList.contains('bar-away'))displayProgress(t)
      }
      const pulse=amount*clamp(Math.max(beat(ts),Math.exp(-Math.max(0,ts-preview)/195)),0,1);
      if(lit&&!mm&&amount>0){
        try{
          if(!light){holder.hidden=false;light=mineLayer(holder)}
          light.draw(ts,phase,pulse,styleIndex,current?.tone||section?.tone);
        }catch(err){releaseLight();lit=false;sw.setAttribute('aria-checked','false');sw.title='图形暂不可用';console.warn(err.name)}
      }else if(light)releaseLight();
      wash.style.opacity=String(.1+pulse*.41);
      wash.style.transform='scale('+(1+pulse*.15)+')';
      backdrop.style.scale=String(1+pulse*.065);
      if(stage.classList.contains('has-lyrics')||stage.classList.contains('image-dj'))engine.draw(age,phase,pulse);
      if(stage.classList.contains('image-dj'))original.style.scale='1';
      else original.style.scale=String(1+.024*pulse);
      if(now.playing||age<1.35||ts-preview<1200)scheduleImpact()
    }
    function picture(url){
      ambient.hidden=!url;if(url)photo(ambient,url);
      if(original._flowTile!==url){
        photo(original,url);original.classList.toggle('ready',!!url);
        if(url&&!reduce)original.animate?.([{opacity:.43,transform:'scale(.965)'},{opacity:1,transform:'none'}],
          {duration:400,easing:'cubic-bezier(.21,.78,.22,1)'})
      }
      if(stage.classList.contains('still-art'))photo(canvas,url);
      if(reduce||typeof Image==='undefined'||url===src)return;
      sampled=false;refreshParticles();src=url;const serial=++generation;
      const cached=swatches.get(src)?.tile;
      if(cached){engine.load(cached);scheduleImpact();return}
      if(!src){engine.load(null);scheduleImpact();return}
      const image=new Image();image.crossOrigin='anonymous';
      const done=img=>{
        if(serial!==generation||!active)return;
        engine.load(img);scheduleImpact()
      };
      image.onload=()=>done(image);image.onerror=()=>done(null);image.src=url
    }
    let passes=[],incoming=null;
    function clearPass(){
      incoming?.cancel();incoming=null;
      for(const [disc,animation] of passes){animation.cancel();disc.remove()}
      passes=[];
    }
    function changeDisc(oldCover,newCover,dir){
      clearPass();
      if(reduce||document.hidden||mm||!vinyl)return;
      const ease='cubic-bezier(.2,.76,.2,1)';
      function plate(cover,leaving){
        if(!cover)return;
        const disc=document.createElement('div');
        if(!disc.animate)return;
        disc.className='cd-pass';disc.setAttribute('aria-hidden','true');
        const label=document.createElement('i');photo(label,cover);disc.append(label);stage.append(disc);
        const pose=(x,tilt,roll,z)=>'translate(-50%,-50%) perspective(1000px) translate3d('+dir*x+'%,0,0) rotateY('+dir*tilt+'deg) rotateZ('+dir*roll+'deg) scale('+z+')';
        const anim=disc.animate(leaving?[
          {transform:pose(0,0,0,1),opacity:.95},
          {transform:pose(-70,47,-47,.85),opacity:.9,offset:.57},
          {transform:pose(-174,69,-115,.64),opacity:0}
        ]:[
          {transform:pose(155,-64,108,.66),opacity:0},
          {transform:pose(72,-43,56,.84),opacity:1,offset:.24},
          {transform:pose(0,0,0,1),opacity:.96,offset:.67},
          {transform:pose(0,0,-8,1.025),opacity:0}
        ],{duration:leaving?510:760,easing:leaving?'cubic-bezier(.42,0,.73,.65)':ease,fill:'both'});
        passes.push([disc,anim]);anim.onfinish=()=>{disc.remove();passes=passes.filter(p=>p[0]!==disc)}
      }
      plate(oldCover,true);plate(newCover,false);
      if(passes.length)incoming=canvas.animate?.([{transform:'translateX('+dir*34+'%) scale(.78)',opacity:0},{transform:'translateX(0) scale(1)',opacity:1}],{duration:560,delay:115,fill:'backwards',easing:ease})
    }
    function close(){
      if(!active)return;
      stage.setAttribute('aria-hidden','true');rack.inert=false;
      q('.fx-up span').textContent='歌单';q('.fx-up').setAttribute('aria-label','返回全部歌单');
      clearPass();releaseLight();clearTail();ambient.hidden=true;ambient.style.backgroundImage='';ambient._flowSet=false;ambient._flowTile=null;
      halt();scrub=null;strip.hidden=true;audioOptions.hidden=true;backdrop.style.scale='';handwriting.stop();lyrics.close();
      active=false;revealDock();generation++;src=null;current=null;
      cancelAnimationFrame(request);request=0;
      root.classList.remove('in-impact');displayTrackNumber(index());control.setAttribute('aria-pressed','false');
      control.setAttribute('aria-label','打开 DJ 视图');control.title='打开 DJ 视图'
    }
    function show(t){
      if(!t||fan())return;
      if(active&&current?.id===t.id){lyrics.follow();return}
      if(!active&&queueOpen())showSongs(false);
      refreshParticles();stage.setAttribute('aria-hidden','false');rack.inert=true;
      q('.fx-up span').textContent='选歌';q('.fx-up').setAttribute('aria-label','返回选歌');
      if(!engine){
        if(!reduce&&typeof Image!=='undefined')try{engine=create()}catch{}
        stage.classList.toggle('still-art',!engine);
        if(!engine){dust.disabled=true;particles=false;refreshParticles();engine={load(){},draw(){}}}
        engine.load(null)
      }
      const changed=active&&current?.id!==t.id;
      const priorArt=changed?src:null;
      const dir=changed&&cdDirection?.id===current.id&&Date.now()-cdDirection.time<3200?cdDirection.sign:1;
      cdDirection=null;
      if(!active)revealDock();
      active=true;scrub=null;current=t;manual=0;taps=[];seekTarget=null;lastText='';clock(true);label();
      strip.hidden=reduce;lyrics.start(t);displayProgress(now.elapsed);
      lastBeat=-Infinity;strength=0;
      root.classList.add('in-impact');displayTrackNumber(index());control.setAttribute('aria-pressed','true');
      control.setAttribute('aria-label','返回歌曲封面');control.title='返回歌曲封面';
      title.textContent=t.name;
      credit.textContent=t.artist||'';q('.ink-credit').textContent=credit.textContent;
      if(!stage.classList.contains("has-lyrics"))handwriting.show(t.name,t.ink);
      else handwriting.stop();
      title.title=t.name;
      picture(t.cover||section?.songs?.find(item=>item.id===t.id)?.cover||'');
      birth=prior=0;
      if(reduce)return;
      const ease='cubic-bezier(.16,.8,.24,1)';
      if(!mm&&vinyl)changeDisc(priorArt,src,dir);
      else if(changed)canvas.animate?.([{transform:mm?'translateY(20%)':'translateX(20%)',opacity:.15},{transform:'translateX(0)',opacity:1}],{duration:430,easing:ease});
      if(!stage.classList.contains('has-lyrics'))q('.fx-original').animate?.(
        [{opacity:.2,transform:'translateY(6px)'},{opacity:1,transform:'none'}],{duration:300,easing:ease});
      if(amount)backdrop.animate?.([{transform:'scale(1)'},{transform:'scale('+(1+.29*amount)+')',offset:.24},{transform:'scale(1)'}],{duration:820,easing:'ease-out'});
      scheduleImpact()
    }
    function sync(){
      control.disabled=false;
      if(!active)return;
      if(!now.song){close();return}
      if(!now.playing){halt();clock(true)}
      if(current.id!==now.song.id)show(now.song);
      else if(now.song.cover)picture(now.song.cover);
      strip.hidden=reduce;label();scheduleImpact()
    }
    control.hidden=false;
    control.onclick=()=>active?close():now.song?show(now.song):notice('请先选择歌曲');
    canvas.addEventListener('webglcontextlost',e=>{
      e.preventDefault();engine={load(){},draw(){}};
      stage.classList.add('still-art');refreshParticles();photo(canvas,src)
    });
    canvas.addEventListener('webglcontextrestored',()=>{
      let fresh;try{fresh=create()}catch{}
      if(!fresh)return;
      engine=fresh;engine.load(null);stage.classList.remove('still-art');
      canvas.style.backgroundImage='';canvas._flowSet=false;
      if(active){const url=src;src=null;picture(url);scheduleImpact()}
    });
    document.addEventListener('visibilitychange',()=>{prior=0;if(document.hidden){halt();label();cancelAnimationFrame(request);request=0}else scheduleImpact()});
    window.addEventListener('resize',scheduleImpact);
    return {show,close,sync,receive,clock,seek,setStrength,redraw:scheduleImpact,visible:()=>active,loaded:t=>{if(active&&t.id===current.id&&t.cover)picture(t.cover)}}
  })();
