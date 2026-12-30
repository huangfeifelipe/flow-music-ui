(()=>{
  'use strict';
  const root=document.getElementById('xflight');
  if(!root)return;
  const q=s=>root.querySelector(s), all=s=>Array.from(root.querySelectorAll(s));
  const sample=/*SAMPLE*/[];

  const rack=q('.fx-rack'),browse=q('.fx-browse'),screen=q('.fx-screen'),queue=q('.fx-songs');
  const reduce=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const port=window.webkit?.messageHandlers?.flow;
  const send=(action,params={})=>port?.postMessage({action,...params});
  const grid=q('.fx-grid'),drawer=q('.fx-modes'),pill=q('.fx-toggle');
  const silver=q('.fx-silver');
  const visual={size:31,angle:54,mirror:24,drag:52,glass:76};
  let mm=0,position=0,target=0,stamp=0,speed=0,frame=0,scale=0,width=0,step=1,focus=-1,gesture=null,changeTimer=0,slots=[],data=[];
  const mod=n=>((n%data.length)+data.length)%data.length,index=()=>mod(Math.round(position)),fixed=n=>String(n).padStart(2,'0');
  const time=s=>Math.floor(s/60)+':'+fixed(Math.floor(s%60));
  const queueOpen=()=>!queue.hidden;

  const icon=(el,on)=>{el.querySelector('path').setAttribute('d',on?'M6 4h7v24H6zM19 4h7v24h-7z':'M7 4L27 16 7 28Z');el.setAttribute('aria-label',on?'暂停':'播放')};

  /*NATIVE*/
  let now={pid:'',song:null,playing:false,elapsed:0},opening=null;
  // Keep the collection, the open playlist, and Music's current song independent.
  let library=[],section=null,homeIndex=0,fanRadius=0,pivot=0,spacing=0,returnTrack=null;
  const dial=q('.fx-dial'),grooves=q('.fx-notches'),empty=q('.fx-empty'),heading=q('.fx-listname');
  const shapeOptions=all('[data-shape-option]');
  shapeOptions.forEach(b=>b.onclick=()=>{
    root.dataset.shape=b.dataset.shapeOption;
    shapeOptions.forEach(item=>item.setAttribute('aria-pressed',String(item===b)));
  });
  const markers=Array.from({length:9},()=>grooves.appendChild(document.createElement('i')));
  let dialSize=0;
  function showPages(){
    const offset=position-Math.round(position),limit=Math.min(data.length/2,mm?2.8:3.85);
    for(let j=0;j<markers.length;j++){
      const s=markers[j].style,d=j-4-offset,a=Math.abs(d);
      if(a>=limit){s.opacity='0';continue}
      const k=Math.max(0,1-a),arc=d*(mm?.192:.135),r=dialSize*.434;
      const y=-r*Math.cos(arc),x=r*Math.sin(arc);
      s.transform='translate3d('+x.toFixed(2)+'px,'+y.toFixed(2)+'px,0) translate(-50%,-50%) scale('+(1-.136*a+.12*k).toFixed(3)+')';
      s.opacity=(Math.min(1,(limit-a)*1.75)*(.59-.103*a+.41*k)).toFixed(3)
    }
  }
  function markSound(i){
    if(fan()||!slots[i])return;
    const t=data[i],el=slots[i].el;
    const current=section.id===now.pid&&t.id===now.song?.id;
    if(current)el.dataset.audio=now.playing?'playing':'paused';else el.removeAttribute('data-audio');
    const label=(current&&now.playing?'查看歌词':current?'继续播放':'播放')+' · '+t.name;
    el.setAttribute('aria-label',label);
    if(i===focus)q('.fx-caption').setAttribute('aria-label',label);
  }
  /*FRAME*/
  /*DRIFT*/
  /*DETENT*/
  /*LYRICS*/
  let cdDirection=null;
  let vinyl=true,lit=!reduce;
  root.classList.add('vinyl');
  q('.fx-vinyl').onclick=e=>{vinyl=!vinyl;root.classList.toggle('vinyl',vinyl);q('.fx-vinyl').setAttribute('aria-checked',String(vinyl));if(data.length)paint()};
  /*IMPACT*/
  /*SHELFBAR*/
  const rememberedTracks=new Map();
  const listed=id=>library.find(x=>x.id===id);
  const fan=()=>!section;
  const onScreen=new Set(),recentArt=new Map();
  let imageInFlight='',wantedArt=null;
  // Reuse detached sleeves across turns of the wheel, including their decoded art.
  const spareSleeves=new Map();
  function cachedTrack(pid,t){
    const key=pid+'/'+t.id;
    if(recentArt.has(key))t.cover=recentArt.get(key).cover;
    if(now.pid===pid&&now.song?.id===t.id&&now.song.cover)t.cover=now.song.cover;
    return t
  }
  function updateImage(i){
    const slot=slots[i],row=data[i];if(!slot||!row)return;
    slot.el.classList.toggle('no-art',!row.cover);
    fitArtwork(row,slot.el);
    if(!fan()&&!now.song&&i===index())idleTrack(row);
    for(const el of [slot.face,slot.mirror])photo(el,row.cover,row.tone||section?.tone);
    if(Math.abs(wrap(i-position,data.length))<=2)prime(row);
    if(Math.abs(wrap(i-position,data.length))<=1)drawField()
  }
  function saveArt(row,t,cover){
    const key=row.id+'/'+t.id;
    t.cover=cover;impact.loaded(t);recentArt.delete(key);recentArt.set(key,t);
    if(recentArt.size>72){
      const k=recentArt.keys().next().value,old=recentArt.get(k);recentArt.delete(k);
      if(old!==now.song&&!onScreen.has(data.indexOf(old)))delete old.cover
    }
    if(section===row){const i=data.indexOf(t);updateImage(i)}
    if(queueOpen()&&section===row){const image=queue.children[data.indexOf(t)]?.querySelector('i');if(image)photo(image,t.cover,row.tone)}
  }
  function requestCover(row,song){
    if(!port||!row||!song||song.cover!==undefined)return;
    wantedArt={row,song};warmCovers()
  }
  // Recompute from the current position after each reply. Even a very fast fling
  // can leave at most one offscreen request in front of the selected album.
  function warmCovers(){
    if(!port||imageInFlight||document.hidden)return;
    const ask=(row,song)=>{
      if(!row||song?.cover!==undefined||(!song&&row.cover!==undefined))return false;
      imageInFlight=row.id+'/'+(song?.id||'');
      if(song)send('art',{pid:row.id,tid:song.id});
      else send('cover',{pid:row.id});
      return true
    };
    if(wantedArt){
      const {row,song}=wantedArt;wantedArt=null;
      if(section===row&&ask(row,song))return
    }
    if(!library.length)return;
    const direction=speed<0?-1:1;
    if(!queueOpen()&&section&&data.length){
      const count=Math.min(data.length,frame||gesture?7:17);
      for(let j=0;j<count;j++){
        const offset=Math.ceil(j/2)*(j%2?direction:-direction);
        if(ask(section,data[mod(index()+offset)]))return
      }
    }
    const middle=fan()?index():homeIndex;
    for(let j=0;j<library.length;j++){
      const offset=Math.ceil(j/2)*(j%2?direction:-direction);
      if(ask(library[(middle+offset+library.length)%library.length]))return
    }
  }
  document.addEventListener('visibilitychange',warmCovers);
  function load(rows,first){
    library=rows;rememberedTracks.clear();imageInFlight='';wantedArt=null;recentArt.clear();
    let selected=rows.findIndex(r=>r.id===first);
    if(selected<0||['音乐','音乐视频','喜爱歌曲','Music','Music Videos','Favorite Songs'].includes(rows[selected]?.name))selected=0;
    homeIndex=selected;displayShelf(null,homeIndex);mini()
  }
  function displayShelf(row,start=0){
    clearTail();
    opening=null;showSongs(false);impact.close();cancelEntry();cancelMotion();gesture=null;showGrid(false);showMenu(false);
    if(!fan()&&data.length)rememberedTracks.set(section.id,data[index()].id);
    section=row;data=section?section.songs||[]:library;
    focus=-1;onScreen.clear();spareSleeves.clear();slots=new Array(data.length);rack.replaceChildren();
    position=target=follow=clamp(start,0,Math.max(0,data.length-1));
    root.classList.toggle('is-library',fan());
    q('.fx-picker').hidden=!fan();q('.fx-up').hidden=fan();
    q('.fx-queue').disabled=!data.length;
    pill.disabled=q('.fx-skip').disabled=q('.fx-dj-prev').disabled=!now.song&&!data.length;
    q('.fx-bar').hidden=fan();revealDock();dial.hidden=!fan();heading.hidden=fan();
    q('.fx-caption').hidden=!data.length;
    describeShelf();
    heading.querySelector('strong').textContent=section?.name||'';
    heading.querySelector('span').textContent='';
    empty.hidden=!!data.length;
    if(!empty.hidden)empty.textContent=section&&!section.songs?'正在读取曲目…':section?'这个歌单还没有歌曲':'暂无歌单';
    if(!data.length&&(field.hidden||!section||row.songs)){field.hidden=true;showWall(browse,section?.cover,section?.tone)}
    measure();warmCovers();
    if(!reduce&&rack.animate&&data.length)rack.animate(
      [{opacity:.1,transform:fan()?'translateY(18px) scale(.96)':'scale(.92)'},
       {opacity:1,transform:'translateY(0) scale(1)'}],{duration:345,easing:'cubic-bezier(.18,.78,.24,1)'})
  }
  function showTracks(row){
    const tracks=row.songs||[],stored=rememberedTracks.get(row.id);
    const active=(now.pid===row.id||!listed(now.pid))&&now.song?.id;
    const start=tracks.findIndex(t=>t.id===(active||stored));
    displayShelf(row,Math.max(0,start))
  }
  let entering=null,depthEffects=[];
  function clearDepth(){
    depthEffects.forEach(animation=>animation.cancel());depthEffects=[]
  }
  function immerse(face){
    clearDepth();
    const bounds=face.getBoundingClientRect(),screenBox=browse.getBoundingClientRect();
    const x=(bounds.left+bounds.width/2-screenBox.left)/Math.max(1,screenBox.width);
    const y=(bounds.top+bounds.height/2-screenBox.top)/Math.max(1,screenBox.height);
    const origin=(100*clamp(x,.12,.88)).toFixed(1)+'% '+(100*clamp(y,.12,.88)).toFixed(1)+'%';
    const shade=q('.fx-depth');
    shade.style.setProperty('--point',origin);
    const zoom=(el,scale)=>{
      el.style.transformOrigin=origin;
      depthEffects.push(el.animate([
        {transform:'scale(1)',easing:'cubic-bezier(.22,.45,.28,1)'},
        {offset:.33,transform:'scale('+scale+')',easing:'cubic-bezier(.16,.74,.23,1)'},
        {transform:'scale(1)'}
      ],{duration:590}))
    };
    zoom(backdrop,1.21);
    depthEffects.push(shade.animate([{opacity:0},{offset:.28,opacity:1},{opacity:0}],{duration:535}));
    const outgoing=grid.hidden?rack:grid;
    depthEffects.push(outgoing.animate([
      {transform:'scale(1)',opacity:1},{offset:.54,transform:'scale(.97)',opacity:.94},
      {transform:'scale(.925)',opacity:.18}
    ],{duration:156,easing:'ease-in'}))
  }
  function cancelEntry(){
    if(!entering)return;
    const previous=entering;entering=null;
    previous.cancel();clearDepth();
    root.classList.remove('is-entering')
  }
  function openList(i,source=slots[i]?.el){
    const row=library[i];if(!row||entering||!fan()||queueOpen())return;
    cancelMotion();homeIndex=i;
    // Load while the cover sinks under the finger. No second tap is needed.
    if(port&&!row.songs)send('songs',{pid:row.id})
    const reveal=()=>{
      if(library[i]!==row||!fan()||queueOpen())return;
      if(row.songs)showTracks(row);else displayShelf(row)
    };
    const face=source?.querySelector('.fx-puck')||source?.querySelector('i');
    if(!face?.animate||reduce){reveal();return}
    root.classList.add('is-entering');
    immerse(face);
    const motion=face.animate([
      {offset:.48,transform:'translateY(3px) scale(.896)',easing:'cubic-bezier(.14,.6,.28,1)'},
      {offset:1,transform:'translateY(0) scale(.988)'}
    ],{duration:156,easing:'ease-in-out'});
    entering=motion;
    motion.onfinish=()=>{
      if(entering!==motion)return;
      entering=null;root.classList.remove('is-entering');reveal()
    }
  }
  function goUp(){
    if(entering){cancelEntry();settle(position,0);return}
    if(queueOpen()){showSongs(false);return}
    if(impact.visible()){impact.close();return}
    if(section){clearDepth();displayShelf(null,homeIndex);slots[homeIndex]?.el.focus({preventScroll:true})}
  }
  q('.fx-up').onclick=goUp;
  function tint(i){
    const row=data[i];if(!row)return;
    q('.fx-title').textContent=row.name;
    if(fan()){
      const count=row.count??row.songs?.length;
      q('.fx-subtitle').textContent=port?(count===undefined?'':count+' 首歌曲'):fixed(i+1)+'  /  '+fixed(data.length);
      q('.fx-select').setAttribute('aria-label','进入歌单 · '+row.name);
      q('.fx-caption').setAttribute('aria-label','打开歌单 · '+row.name);
    }else{
      q('.fx-subtitle').textContent=row.artist||'';
      displayTrackNumber(i);
      markSound(i);
      if(!now.song)idleTrack(row);
    }
  }
  function displayTrackNumber(i){
    if(fan())return;
    const active=impact.visible()?data.findIndex(t=>t.id===now.song?.id):i;
    heading.querySelector('span').textContent=active<0?'':fixed(active+1)+' / '+fixed(data.length)
  }
  function makeCard(row,i){
    const el=document.createElement('button'),face=document.createElement('span');
    el.className='fx-sleeve cursor-interaction';el.setAttribute('aria-label',row.name);el.dataset.id=row.id;
    el.classList.toggle('no-art',!row.cover);
    face.className='fx-cover';photo(face,row.cover,row.tone||section?.tone);
    const mirror=face.cloneNode();mirror.classList.add('fx-mirror');

    const puck=document.createElement('span');puck.className='fx-puck';
    puck.append(face,mirror);el.append(puck);rack.append(el);
    fitArtwork(row,el);
    if(!fan()){
      const beat=document.createElement('span');beat.className='fx-beat';beat.setAttribute('aria-hidden','true');
      for(let j=0;j<4;j++)beat.append(document.createElement('i'));
      puck.append(beat)
    }
    el.onclick=e=>{if(!e.detail)choose(i)};
    return {el,face,mirror};
  }
  let slabRatio=1;
  function measure(){
    if(!data.length||!rack.clientWidth)return;
    width=rack.clientWidth;
    const height=rack.clientHeight;
    slabRatio=mlibSlabMetrics({closest:()=>({clientHeight:height}),style:{setProperty(){}}}).spacing/96;
    sizeField(width,height);
    if(fan()){
      const narrow=mm||width<626;
      fanRadius=Math.min(height*(mm?.62:narrow?.51:.617),width*(mm?.75:narrow?.58:.47));
      pivot=height*(mm?.515:narrow?.537:.455)+fanRadius;
      spacing=(mm?39:narrow?36:34)*(visual.angle/54)**.38;
      scale=Math.min(fanRadius*.58,height*(mm?.363:narrow?.317:.358))*(visual.size/31);
      step=scale*(mm?.77:.79)*(visual.drag/52);
      browse.style.setProperty('--pivot',height*(narrow?1.04:1.07)+'px');
      dialSize=Math.min(width*.72,height*(narrow?.59:.704));
      browse.style.setProperty('--diameter',dialSize+'px');
      browse.style.setProperty('--anchor',height*(mm?.896:narrow?.9:.89)+'px');
    }else{
      const limit=mm?.546:width<626?.53:width<735?.397:.321;
      scale=Math.min(width*limit*(visual.size/31),height*((mm?.44:.49)+(visual.size-31)*.010));
      step=scale*(mm?.62:visual.drag/100)
    }
    rack.style.setProperty('--size',scale+'px');paint();warmCovers()
  }
  // The gesture owns the unwrapped position. Only the display callback moves the cards.
  let wheelActive=false,follow=0,lastWheel=0;
  let coasting=false,wheelTravel=0,brakeAt=-Infinity;
  const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
  const wrap=(n,size)=>n-Math.floor((n+size/2)/size)*size;
  function cancelMotion(){
    clearTimeout(changeTimer);cancelAnimationFrame(frame);
    stamp=frame=speed=0;wheelActive=false;target=follow=position;
    endSpin()
  }
  function endSpin(){
    if(!coasting)return;
    coasting=false;root.classList.remove('is-spinning');
    q('.fx-title').setAttribute('aria-live','polite')
  }
  function spin(v){
    if(!fan()||reduce||data.length<3||Math.abs(v)<4)return false;
    clearTimeout(changeTimer);wheelActive=false;
    if(!coasting){
      q('.fx-title').setAttribute('aria-live','off');
      root.classList.add('is-spinning');coasting=true;
    }
    if(!frame)stamp=0;
    speed=clamp(v,-36,36);schedule();return true
  }
  function grabWheel(e){
    clearTail();
    const stop=coasting;
    if(stop){brakeAt=e.timeStamp;wheelTravel=0}
    cancelMotion();return stop
  }
  // Crossfade over the old image rather than through an empty dark frame.
  function showWall(page,cover,tone){
    const holder=page.querySelector('.fx-frost'),prev=holder._visible;
    if(prev&&(prev._flowTile===cover&&(cover||prev._flowTone===tone)))return;
    if(holder._fade){holder._fade.cancel();holder._fade=null}
    const next=holder.children[prev===holder.children[0]?1:0];
    photo(next,cover,tone);
    next.hidden=false;next.style.zIndex='1';holder._visible=next;
    if(!prev)return;
    prev.style.zIndex='0';
    if(reduce||!next.animate){prev.hidden=true;return}
    const fade=next.animate([{opacity:0},{opacity:1}],{duration:425,easing:'cubic-bezier(.22,.68,.24,1)'});
    holder._fade=fade;
    fade.onfinish=()=>{
      if(holder._fade===fade){prev.hidden=true;holder._fade=null}
    }
  }
  function paint(){
    const idx=index(),n=data.length;if(!n||!scale)return;
    const gap=mm?.348:.284;
    const radius=fan()?3:Math.min(5,Math.ceil(Math.max(0,width/scale/2-.35)/gap)+1);
    // Long playlists have a bounded number of composited cards.
    const next=new Set();
    for(let j=-radius;j<=radius;j++)next.add(mod(idx+j));
    for(const i of onScreen)if(!next.has(i)){
      if(!mm||fan()){
        slots[i].el.setAttribute('aria-current','false');
        spareSleeves.set(i,slots[i]);
        if(spareSleeves.size>24)spareSleeves.delete(spareSleeves.keys().next().value)
      }
      slots[i].el.remove();slots[i]=undefined;onScreen.delete(i);
    }
    for(const i of next)if(!slots[i]){
      if(spareSleeves.has(i)){
        slots[i]=spareSleeves.get(i);spareSleeves.delete(i);rack.append(slots[i].el);
        if(slots[i].face._flowTile!==data[i].cover)updateImage(i)
      }else slots[i]=makeCard(data[i],i);
      onScreen.add(i);markSound(i)
    }
    if(idx!==focus){
      if(focus!==-1&&stamp)detent(stamp);
      slots[focus]?.el.setAttribute('aria-current','false');
      focus=idx;slots[idx].el.setAttribute('aria-current','true');tint(idx);
      prepareNearby()
    }
    drawField();
    if(fan()){
      showPages();
      // Slide a prepainted reflection. Never re-blur a full cover on a wheel frame.
      if(!reduce){
        const shift=Math.sin(position*2*Math.PI/n)*5;
        silver.style.transform='translate3d('+shift.toFixed(3)+'%,0,0)'
      }
    }
    const useVinyl=vinyl&&!fan()&&!mm;
    const spacingRatio=useVinyl?slabRatio:1;
    for(const i of next){
      const s=slots[i],d=wrap(i-position,n),a=Math.abs(d),style=s.el.style;
      const z=50-Math.floor(a+.5);
      if(s.depth!==z){style.zIndex=z;s.depth=z}
      const k=Math.min(a,1),ease=k*k*(3-2*k),sign=d<0?-1:1;
      let alpha=n<4?1:n>9?1:clamp((n/2-a)*3,0,1);
      if(mm){
        // Both watch shelves advance on the vertical axis. Keep their text upright.
        const turn=Math.min(1.5,a),theta=d*.91;
        const x=fan()?width*.47*(1-Math.cos(theta)):0;
        const y=fan()?pivot-fanRadius+width*.67*Math.sin(theta):scale*(.78*k+.26*Math.max(0,a-1))*sign;
        const zoom=1-(fan()?.27:.225)*ease-.08*Math.max(0,turn-1);
        alpha*=clamp((1.82-a)*2,0,1)*(1-.60*ease);
        const tilt=fan()?'rotate('+(-d*21).toFixed(2)+'deg)':'perspective('+(scale*2.8)+'px) rotateX('+(sign*ease*52).toFixed(2)+'deg)';
        style.transform='translate3d('+(x-scale*.5).toFixed(2)+'px,'+(y-scale*.5).toFixed(2)+'px,0) '+tilt+' scale('+zoom.toFixed(4)+')';
      }else if(fan()){
        // Map displacement to one continuous circle shared by all the sleeves.
        const angle=d*spacing,rad=angle*Math.PI/180;
        const x=fanRadius*Math.sin(rad),y=pivot-fanRadius*Math.cos(rad);
        const zoom=1-.185*ease-.072*Math.max(0,a-1);
        alpha*=clamp(((mm?1.8:2.85)-a)*1.85,0,1)*(1-.107*ease-.17*Math.max(0,a-1));
        style.transform='translate3d('+(x-scale*.5).toFixed(3)+'px,'+(y-scale*.5).toFixed(3)+'px,0) rotate('+(angle*.84).toFixed(3)+'deg) scale('+zoom.toFixed(5)+')';
      }else{
        const slide=useVinyl?((1-ease)*33).toFixed(2):'0';
        if(slide!==s.slide){style.setProperty('--slide',slide+'%');s.slide=slide}
        const offset=useVinyl?(.225*spacingRatio*a+(.73-.225*spacingRatio)*ease-.15*(1-ease)*sign):gap*a+(.81-gap)*k*(1+k-k*k);
        const turn=(useVinyl?63:visual.angle)*k*(1+k-k*k)-Math.max(0,a-1)*1.35;
        const zoom=1-.19*ease-.055*Math.max(0,a-1);
        const shade=(.2*ease+.115*Math.min(4,Math.max(0,a-1))).toFixed(2);
        if(shade!==s.shade){style.setProperty('--shade',shade);s.shade=shade}
        style.transform='translate3d('+((offset*sign-.5)*scale).toFixed(3)+'px,-50%,0) perspective('+(scale*2.68).toFixed(1)+'px) rotateY('+(-sign*turn).toFixed(3)+'deg) scale('+zoom.toFixed(5)+')';
      }
      if(s.alpha!==alpha){style.opacity=alpha.toFixed(3);style.pointerEvents=alpha<.1?'none':'';s.alpha=alpha}
    }
  }
  function schedule(){if(!frame)frame=requestAnimationFrame(tick)}
  function tick(ts){
    frame=0;
    if(!data.length)return;
    const dt=stamp?clamp((ts-stamp)*.001,.001,.05):1/60;stamp=ts;
    const prev=position;
    if(coasting){
      // Analytic friction, then hand off only the last fraction to the snap spring.
      const tau=.76,drop=Math.exp(-dt/tau);
      position+=speed*tau*(1-drop);speed*=drop;
      if(Math.abs(speed)<2.05)settle(position+.14*speed,speed);
      else schedule()
    }else if(gesture||wheelActive){
      const lag=.020;
      position+=(follow-position)*(gesture||reduce?1:1-Math.exp(-dt/lag));
      if(Math.abs(follow-position)<.0004)position=follow;
      speed=clamp((position-prev)/dt,-14,14);
      if(follow!==position)schedule();
    }else{
      // Closed-form critically damped spring. No bounce or frame-rate-dependent Euler steps.
      const omega=17.5,offset=position-target,c=speed+omega*offset,decay=Math.exp(-omega*dt);
      position=target+(offset+c*dt)*decay;
      speed=(speed-omega*c*dt)*decay;
      if(reduce||Math.abs(position-target)<.0006&&Math.abs(speed)<.018){
        position=target=follow=mod(target);speed=stamp=0;
        paint();warmCovers();return
      }
      schedule()
    }
    if(position!==prev)paint()
  }
  function settle(n,v=speed){
    endSpin();
    clearTimeout(changeTimer);wheelActive=false;
    target=Math.round(n);
    const delta=target-position;
    speed=Math.sign(delta)===Math.sign(v)?Math.sign(delta)*Math.min(16,Math.abs(v),Math.abs(delta)*17):0;
    if(!frame)stamp=0;
    schedule()
  }
  function moveBy(n){
    clearTail();
    if(!data.length||queueOpen()||!grid.hidden||gesture||entering||impact.visible())return;
    opening=null;impact.close();settle((frame&&!wheelActive&&!coasting?target:Math.round(position))+n)
  }
  function choose(i){
    if(gesture||!data.length)return;
    if(coasting){settle(position,0);return}
    if(fan()){openList(i);return}
    settle(position+wrap(i-position,data.length),0);
    playSelection(section,i);
  }
  function playSelection(row,i){
    const t=row?.songs?.[i];if(!t)return;
    if(!now.ended&&now.pid===row.id&&now.song?.id===t.id){
      if(!now.playing&&pendingControl?.action!=='toggle')toggle();
      impact.show(now.song);return
    }
    if(port){
      if(opening?.id===t.id&&opening.pid===row.id)return;
      const wait=opening={pid:row.id,id:t.id};
      silenceUntilSync();send('play',{pid:row.id,tid:t.id});
      setTimeout(()=>{if(opening===wait){opening=null;notice('未开始播放，请查看「音乐」是否提示多设备冲突')}},5200);
      return
    }
    played=[];bag=[];const updated={pid:row.id,song:t,playing:true,elapsed:0};
    blendTrack(now,updated);now=updated;mini();if(!impact.visible())impact.show(t)
  }
  function press(g,el){
    if(!el)return;
    g.pressed=el;g.pressAt=g.when;clearTimeout(el._release);
    el.classList.add('is-down')
  }
  function release(g,e){
    const el=g.pressed;if(!el)return;
    g.pressed=null;
    const delay=e.type==='pointerup'?Math.max(0,95-(e.timeStamp-g.pressAt)):0;
    if(delay)el._release=setTimeout(()=>el.classList.remove('is-down'),delay);
    else el.classList.remove('is-down');
  }
  rack.addEventListener('pointerdown',e=>{
    if(impact.visible()||entering||gesture||!data.length||e.button!==0)return;
    const stop=grabWheel(e);
    const i=impact.visible()?-1:([...onScreen].find(n=>slots[n]?.el.contains(e.target))??-1);
    gesture={pointer:e.pointerId,x:e.clientX,y:e.clientY,pos:position,prev:position,when:e.timeStamp,v:0,i,axis:'',drag:false,stop};
    press(gesture,slots[i]?.el);
    rack.setPointerCapture(e.pointerId)
  });
  rack.addEventListener('pointermove',e=>{
    if(!gesture||e.pointerId!==gesture.pointer)return;
    const g=gesture,dx=e.clientX-g.x,dy=e.clientY-g.y;
    if(!g.drag){
      if(Math.abs(mm?dy:dx)<4)return;
      g.axis=mm?'y':'x';g.drag=true
    }
    const p=g.pos-(g.axis==='y'?dy:dx)/step;trackFinger(g,e,p)
  });
  function trackFinger(g,e,p){
    opening=null;impact.close();release(g,e);
    const dt=clamp((e.timeStamp-g.when)/1000,.002,.12);
    const cap=fan()?32:18;
    g.v+=(clamp((p-g.prev)/dt,-cap,cap)-g.v)*(1-Math.exp(-dt/.046));
    g.when=e.timeStamp;g.prev=follow=p;schedule()
  }
  function lift(e){
    if(!gesture||e.pointerId!==gesture.pointer)return;
    const g=gesture;gesture=null;release(g,e);
    if(g.dial)dial.style.removeProperty('--thumb');
    if(Math.hypot(e.clientX-g.x,e.clientY-g.y)>6)g.drag=true;
    if(impact.visible()&&e.type==='pointerup'&&!g.drag){revealDock();return}
    if(g.stop&&!g.drag){settle(position,0);return}
    if(e.type==='pointerup'&&!g.drag&&g.i>=0){if(g.dial)dialTap(g.i);else choose(g.i);return}
    const v=e.type==='pointerup'?g.v*Math.exp(-Math.max(0,e.timeStamp-g.when-15)/44):0;
    const travel=follow-g.pos;
    if(fan()&&!reduce&&Math.abs(v)>4&&travel*v>0&&Math.abs(travel)>1.15){
      const strength=clamp((Math.abs(travel)-1.15)/1.85,0,1);
      if(spin(v*(.3+1.46*strength)))return
    }
    settle(follow+clamp(.115*v,-1.9,1.9),v)
  }
  for(const kind of ['pointerup','pointercancel','lostpointercapture'])rack.addEventListener(kind,lift);
  let lastLineWheel=-Infinity,lineDelta=0,lineSent=false;
  let lineDrag=null;
  browse.addEventListener('pointerdown',e=>{
    if(!impact.visible()||queueOpen()||!drawer.hidden||e.button!==0||e.isPrimary===false||
       e.target.closest?.('.fx-bar,.fx-nav,.fx-lyrics-tools,.fx-head,input,.fx-up,.fx-queue'))return;
    lineDrag={id:e.pointerId,x:e.clientX,y:e.clientY,song:now.song?.id}
  });
  browse.addEventListener('pointermove',e=>{
    if(!lineDrag||e.pointerId!==lineDrag.id)return;
    const x=e.clientX-lineDrag.x,y=e.clientY-lineDrag.y;
    if(Math.abs(y)>16&&Math.abs(y)>Math.abs(x))lineDrag=null;
    else if(Math.abs(x)>12&&!lineDrag.captured){
      browse.setPointerCapture?.(e.pointerId);lineDrag.captured=true
    }
  });
  browse.addEventListener('pointercancel',()=>{lineDrag=null});
  browse.addEventListener('pointerup',e=>{
    if(!lineDrag||e.pointerId!==lineDrag.id)return;
    const d=lineDrag;lineDrag=null;
    if(!impact.visible()||d.song!==now.song?.id)return;
    const x=e.clientX-d.x,y=e.clientY-d.y;
    if(Math.abs(x)>Math.max(mm?34:58,1.6*Math.abs(y))){
      e.preventDefault();lyrics.ignoreTap(e.timeStamp);lyrics.flip(x<0?1:-1);revealDock()
    }
  });
  screen.addEventListener('wheel',e=>{
    if(!data.length||queueOpen()||!grid.hidden||!drawer.hidden||gesture||entering||e.ctrlKey||e.metaKey)return;
    if(impact.visible()){
      if(Math.abs(e.deltaX)>Math.abs(e.deltaY)*1.45&&e.deltaX){
        if(e.target.closest?.('input,.fx-bar,.fx-lyrics-tools'))return;
        e.preventDefault();
        if(e.timeStamp-lastLineWheel>205){lineDelta=0;lineSent=false}
        lastLineWheel=e.timeStamp;
        if(lineSent)return;
        lineDelta+=e.deltaX*(e.deltaMode?20:1);
        if(Math.abs(lineDelta)>=74){lineSent=true;lyrics.flip(lineDelta>0?1:-1);revealDock()}
      }else if(e.deltaY&&Math.abs(e.deltaY)>=Math.abs(e.deltaX))lyrics.wheel(e);
      return
    }
    const dx=e.deltaX,dy=e.deltaY;
    if(mm&&!dy)return;
    if(!mm&&!fan()&&Math.abs(dy)>Math.abs(dx)&&!e.shiftKey)return;
    e.preventDefault();
    const delta=(mm?dy:Math.abs(dx)>Math.abs(dy)?dx:dy)*(e.deltaMode?23:1);
    if(!delta)return;
    opening=null;impact.close();
    clearTail();
    if(fan()&&!reduce){
      const gap=Math.max(0,e.timeStamp-lastWheel),turn=delta/Math.max(105,step);
      if(e.timeStamp-brakeAt<160&&Math.abs(delta)<40)return;
      if(gap>250||turn*wheelTravel<0)wheelTravel=0;
      wheelTravel=wheelTravel*Math.exp(-gap/135)+turn;
      if(coasting){
        lastWheel=e.timeStamp;
        if(turn*speed>0){
          // Ignore the OS momentum tail. A second real flick can add speed.
          if(Math.abs(turn)>.18)spin(speed+turn*4.4);
          return
        }
        if(Math.abs(delta)<3)return;
        cancelMotion()
      }
      if(Math.abs(wheelTravel)>1.85&&spin(wheelTravel*5.4)){
        lastWheel=e.timeStamp;return
      }
    }
    if(!wheelActive){
      // An already decelerating trackpad stream should not generate another fling.
      if(Math.abs(delta)<1.6&&e.timeStamp-lastWheel<240)return;
      cancelMotion();wheelActive=true
    }
    lastWheel=e.timeStamp;
    follow+=clamp(delta/Math.max(105,step),-.94,.94);
    schedule();clearTimeout(changeTimer);
    changeTimer=setTimeout(()=>{if(wheelActive&&!gesture&&!queueOpen())settle(follow)},72)
  },{passive:false});
  function photo(el,tile,tone){
    if(el._flowTile===tile&&el._flowTone===tone&&el._flowSet)return;el._flowSet=true;el._flowTile=tile;el._flowTone=tone;
    const ok=typeof tile==='string'&&tile.startsWith('data:image/');
    const fallback='radial-gradient(circle at 18% 8%,'+(tone||'#334350')+',#111620)';
    el.style.backgroundImage=ok?'url("'+tile+'"),'+fallback:fallback;
    el.style.backgroundSize='cover';el.style.backgroundPosition='center';
  }
  // The queue is owned by Music. Move only on a confirmed change, never on a predicted timer.
  let lastShown='';
  function followPlayingTrack(){
    const id=now.song?.id;
    if(!id)return;
    const key=now.pid+'/'+id;
    if(lastShown===key)return;
    lastShown=key;
    const tracks=listed(now.pid)?.songs;
    if(!tracks?.length)return;
    const i=tracks.findIndex(t=>t.id===id);
    if(i<0)return;
    if(queueOpen()&&section?.id===now.pid){
      queue.querySelector('[aria-current=true]')?.setAttribute('aria-current','false');
      const current=queue.children[i];
      current?.setAttribute('aria-current','true');
      current?.scrollIntoView?.({block:'nearest',behavior:reduce?'auto':'smooth'})
    }
    if(section?.id!==now.pid||data!==tracks||gesture||wheelActive||entering)return;
    if(now.song.cover&&!data[i].cover)saveArt(section,data[i],now.song.cover);
    const delta=wrap(i-position,data.length);
    if(Math.abs(delta)<.0001)return;
    const distance=data.length===2&&Math.abs(delta)===1?1:delta;
    if(Math.abs(distance)<=3){settle(position+distance,0);return}
    // A shuffled jump must not flash hundreds of intermediate covers.
    cancelMotion();position=target=follow=i;paint();warmCovers();
    if(!reduce)rack.animate?.([{transform:mm?'translateY(10%)':'translateX(10%)',opacity:.32},{transform:'translateX(0)',opacity:1}],{duration:340,easing:'ease-out'})
  }
  function idleTrack(t){
    if(!t||fan()||now.song)return;
    photo(q('.fx-open i'),t.cover,t.tone||section?.tone);
    q('.fx-txt strong').textContent=t.name;
    q('.fx-txt small').textContent='待播放';
    q('.fx-open').setAttribute('aria-label','播放所选歌曲 · '+t.name)
  }
  function mini(){
    followPlayingTrack();impact.sync();
    if(!fan())onScreen.forEach(markSound);
    const t=now.song;
    q('.fx-txt strong').textContent=t?.name||'尚未播放';
    q('.fx-txt small').textContent=t?.artist||'';
    photo(q('.fx-open i'),t?.cover);
    q('.fx-open').setAttribute('aria-label',t?(now.ended?'播放结束':now.playing?'正在播放':'已暂停')+' · '+t.name+' · '+t.artist:'打开当前歌单');
    q('.fx-dj-prev').disabled=q('.fx-skip').disabled=pill.disabled=!t&&!section?.songs?.length;
    icon(pill,now.playing);
    pill.title=now.playing?'暂停':'播放';
    const item=q('.fx-open');
    if(item.dataset.track&&item.dataset.track!==t?.id&&!reduce){
      item.animate?.([{opacity:.32,transform:'translateY(4px)'},{opacity:1,transform:'translateY(0)'}],{duration:380,easing:'cubic-bezier(.2,.7,.2,1)'})
    }
    item.dataset.track=t?.id||'';
    if(!t&&!fan())idleTrack(data[index()]);

  }
  function describeShelf(){
    rack.setAttribute('aria-label',(mm?'上下':'左右')+'滑动浏览'+(fan()?'歌单':section.name+'里的歌曲'))
  }
  function mode(m){
    clearTail();
    mm=m;revealDock();describeShelf();root.classList.toggle('is-watch',!!m);
    root.style.setProperty('--watch',m===41?'308px':'349px');root.style.setProperty('--ratio',m===41?'352 / 430':'396 / 484');
    all('[data-mm]').forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.mm)===m)));
    q('.fx-display span').textContent=(mm?'S7 · '+mm+' mm':port?'Apple Music':'界面预览');measure()
  }
  function showMenu(v){drawer.hidden=!v;q('.fx-display').setAttribute('aria-expanded',String(v))}
  q('.fx-display').onclick=()=>showMenu(drawer.hidden);
  root.addEventListener('pointerdown',e=>{if(!q('.fx-nav').contains(e.target))showMenu(false)});
  all('[data-mm]').forEach(b=>b.onclick=()=>{showMenu(false);mode(+b.dataset.mm);});

  function showGrid(on){
    grid.hidden=!on;q('.fx-picker').setAttribute('aria-expanded',String(on));
    if(!on||section)return;
    grid.replaceChildren();
    data.forEach((row,i)=>{
      const b=document.createElement('button'),s=document.createElement('span'),img=document.createElement('i');
      photo(img,row.cover,row.tone);fitArtwork(row,img);b.append(img);
      s.textContent=row.name;b.append(s);b.className='cursor-interaction';b.setAttribute('aria-label',row.name);
      b.onclick=()=>openList(i,b);grid.append(b)
    })
  }
  q('.fx-picker').onclick=()=>showGrid(grid.hidden);
  function showSongs(on){
    queue.hidden=!on;q('.fx-queue').setAttribute('aria-expanded',String(on));
    if(!on){queue.replaceChildren();return}
    showMenu(false);revealDock();
    queue.replaceChildren();const row=section;
    row?.songs?.forEach((t,i)=>{
      const b=document.createElement('button'),a=document.createElement('i'),s=document.createElement('span'),small=document.createElement('small');
      photo(a,t.cover||(i===0?row.cover:null),row.tone);s.textContent=t.name;small.textContent=t.artist;s.append(small);b.append(a,s);
      b.className='cursor-interaction';b.setAttribute('aria-current',String(row.id===now.pid&&t.id===now.song?.id));
      b.onclick=()=>{showSongs(false);choose(i)};
      queue.append(b)
    });
    queue.querySelector('[aria-current=true]')?.scrollIntoView?.({block:'nearest'})
  }
  function notice(text){
    const badge=q('.fx-action-note');
    clearTimeout(badge.timer);badge.textContent=text;badge.hidden=false;
    badge.timer=setTimeout(()=>{badge.hidden=true},1700)
  }
  let pendingControl=null;
  function transport(action){
    if(!now.song||now.ended){
      if(!section?.songs?.length||pendingControl)return;
      // An empty Music queue cannot handle Next or Previous. A deliberate
      // user action can restart it, using an actual item in the open list.
      const last=now.pid===section.id?data.findIndex(t=>t.id===now.song?.id):-1;
      const base=last>=0?last:index(),step=action==='next'?1:action==='previous'?-1:0;
      const target=step&&shuffle&&data.length>1?1+Math.floor(Math.random()*(data.length-1)):step;
      const n=mod(base+target);
      if(coasting||wheelActive)cancelMotion();
      settle(position+wrap(n-position,data.length),0);
      playSelection(section,n);return
    }
    if(action==='previous'||action==='next')cdDirection={id:now.song.id,sign:action==='previous'?-1:1,time:Date.now()};
    const el=q(action==='next'?'.fx-skip':action==='previous'?'.fx-dj-prev':'.fx-toggle');
    if(!reduce)el.querySelector('svg').animate?.([{scale:1},{scale:.76,offset:.28},{scale:1.07,offset:.69},{scale:1}],{duration:310,easing:'ease-out'});
    if(port){
      const request=pendingControl={action,id:now.song.id,playing:now.playing,at:now.elapsed};
      silenceUntilSync();
      if(action==='toggle')send(action);
      else send(action,{pid:now.pid,tid:now.song.id});
      setTimeout(()=>{
        if(pendingControl!==request)return;
        pendingControl=null;
        notice(action==='previous'?'「音乐」没有切到上一首':action==='next'?'「音乐」没有切到下一首':'「音乐」没有响应播放操作')
      },3200);
      return
    }
    if(action==='toggle'){if(!now.playing&&now.elapsed>=now.song.seconds)now.elapsed=0;now.playing=!now.playing;mini()}
    else stepDemo(action==='next'?1:-1)
  }
  function confirmControl(next){
    const req=pendingControl;if(!req||!next.song)return;
    if(next.playing!==req.playing||next.song?.id!==req.id||
      (req.action!=='toggle'&&next.elapsed<req.at-.3))pendingControl=null
  }
  function toggle(){transport('toggle')}
  q('.fx-open').onclick=()=>{
    if(!now.song){if(data.length)choose(index());return}
    if(impact.visible()){handwriting.stop();lyrics.follow()}
    else impact.show(now.song)
  };
  pill.onclick=toggle;
  q('.fx-skip').onclick=()=>transport('next');
  q('.fx-dj-prev').onclick=()=>transport('previous');
  q('.fx-queue').onclick=()=>showSongs(queue.hidden);
  root.addEventListener('pointerdown',e=>{
    if(queueOpen()&&!queue.contains(e.target)&&!q('.fx-queue').contains(e.target)&&!q('.fx-up').contains(e.target))showSongs(false)
  });
  root.addEventListener('keydown',e=>{
    if(e.altKey||e.ctrlKey||e.metaKey||e.defaultPrevented)return;
    if(impact.visible()&&drawer.hidden&&!queueOpen()&&!e.target.closest?.('input')&&!(e.key===' '&&e.target.closest?.('button'))){
      if(e.key===' '||e.key==='ArrowRight'||e.key==='ArrowLeft'){
        e.preventDefault();if(!e.repeat){if(e.key===' ')transport('toggle');else lyrics.flip(e.key==='ArrowRight'?1:-1)}return
      }
      if(['ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();lyrics.browse(e.key==='ArrowUp'?-1:1);return}
    }
    if(e.key==='Escape'){
      if(lyrics.dismiss())return;
      if(entering)goUp();else if(!tip.hidden){tip.hidden=true;nativeEntry.setAttribute('aria-expanded','false')}else if(!drawer.hidden)showMenu(false);else if(!grid.hidden)showGrid(false);else if(!queue.hidden)showSongs(false);else if(impact.visible())impact.close();else goUp()
    }
    if(impact.visible())return;
    if(!queueOpen()&&grid.hidden&&drawer.hidden&&e.key==='Enter'&&e.target===root&&data.length)choose(index());
    if(mm&&!queueOpen()&&grid.hidden&&drawer.hidden&&['ArrowUp','ArrowDown'].includes(e.key)){
      e.preventDefault();moveBy(e.key==='ArrowUp'?-1:1)
    }
    if(!mm&&!queueOpen()&&grid.hidden&&drawer.hidden&&(e.key==='ArrowLeft'||e.key==='ArrowRight')){
      e.preventDefault();moveBy(e.key==='ArrowLeft'?-1:1)
    }
  });
  const mix=q('.fx-mix'),order=q('.fx-order'),repeat=q('.fx-repeat'),sound=q('.fx-volume input'),speaker=q('.fx-mute');
  const nativeEntry=q('.fx-native'),tip=q('.fx-tip');
  let shuffle=false,loop='off',volume=65,muted=false,adjusting=false,played=[],bag=[];
  function syncTransport(state={}){
    if(typeof state.shuffle==='boolean'&&shuffle!==state.shuffle){shuffle=state.shuffle;played=[];bag=[]}
    if(['off','all','one'].includes(state.repeat))loop=state.repeat;
    if(Number.isFinite(state.volume)&&!adjusting)volume=state.volume;
    if(typeof state.mute==='boolean')muted=state.mute;
    mix.setAttribute('aria-pressed',String(shuffle));
    order.setAttribute('aria-pressed',String(shuffle));
    order.title=shuffle?'随机播放 · 切换为顺序':'顺序播放 · 切换为随机';
    order.setAttribute('aria-label',order.title);
    mix.title=shuffle?'关闭随机播放':'打开随机播放';
    mix.setAttribute('aria-label',mix.title);
    const desc={off:'循环已关 · 点按开启列表循环',all:'列表循环 · 点按切到单曲循环',one:'单曲循环 · 点按关闭循环'}[loop];
    repeat.setAttribute('aria-pressed',String(loop!=='off'));
    repeat.setAttribute('aria-label',desc);repeat.title=desc;
    repeat.dataset.repeat=loop;
    if(!adjusting){sound.value=volume;sound.style.setProperty('--level',volume+'%')}
    speaker.setAttribute('aria-label',muted?'取消静音':'静音');
    speaker.setAttribute('aria-pressed',String(muted));
    nativeEntry.hidden=!port;
  }
  let orderSerial=0,orderRequest=null;
  function acknowledgeOrder(ticket){
    if(!orderRequest||ticket!==orderRequest.ticket)return;
    const request=orderRequest;orderRequest=null;
    if(request.enabled!==shuffle)return;
    if(request.sound)radioFeedback(shuffle);
    if(!reduce)order.querySelector('svg').animate?.([{transform:'scale(.7)'},{transform:'scale(1.13)',offset:.5},{transform:'scale(1)'}],{duration:235,easing:'ease-out'})
  }
  mix.onclick=order.onclick=()=>{
    if(orderRequest)return;
    const sound=radioEnabled&&!muted&&volume>0;
    if(sound)armAudio(true);
    const ticket=++orderSerial,enabled=!shuffle;
    orderRequest={ticket,enabled,sound};
    if(port){
      send('shuffle',{enabled,ticket});
      setTimeout(()=>{if(orderRequest?.ticket===ticket)orderRequest=null},1800)
    }else{syncTransport({shuffle:enabled});acknowledgeOrder(ticket)}
  };
  repeat.onclick=()=>{
    const next=({off:'all',all:'one',one:'off'})[loop];
    if(port)send('repeat',{mode:next});else syncTransport({repeat:next})
  };
  speaker.onclick=()=>{if(port)send('mute',{enabled:!muted});else syncTransport({mute:!muted})};
  sound.oninput=()=>{adjusting=true;sound.style.setProperty('--level',sound.value+'%')};
  sound.onchange=()=>{adjusting=false;const n=Number(sound.value);if(port)send('volume',{value:n});else syncTransport({volume:n})};
  sound.onpointercancel=sound.onblur=()=>{adjusting=false;syncTransport()};
  nativeEntry.onclick=()=>{tip.hidden=!tip.hidden;nativeEntry.setAttribute('aria-expanded',String(!tip.hidden))};
  q('.fx-launch').onclick=()=>{tip.hidden=true;nativeEntry.setAttribute('aria-expanded','false');send('openMusic')};
  root.addEventListener('pointerdown',e=>{if(!nativeEntry.contains(e.target)&&!tip.contains(e.target)){tip.hidden=true;nativeEntry.setAttribute('aria-expanded','false')}});
  function stepDemo(delta,ended=false){
    const songs=listed(now.pid)?.songs;if(!songs?.length||!now.song)return;
    const i=songs.findIndex(s=>s.id===now.song.id),n=songs.length;
    let next=i+delta;
    if(ended&&loop==='one')next=i;
    else if(shuffle){
      if(delta<0&&played.length){bag.unshift(i);next=played.pop()}
      else{
        if(!bag.length){
          if(ended&&played.length>=n-1&&loop!=='all'){now.playing=false;mini();return}
          bag=songs.map((s,j)=>j).filter(j=>j!==i);
          for(let j=bag.length-1;j>0;j--){let k=Math.floor(Math.random()*(j+1));[bag[j],bag[k]]=[bag[k],bag[j]]}
          played=[]
        }
        next=bag.shift()??i;played.push(i)
      }
    }else if(ended&&next>=n&&loop==='off'){now.playing=false;mini();return}
    const updated={...now,song:songs[(next+n)%n],elapsed:0};
    blendTrack(now,updated);now=updated;mini()
  }
  syncTransport();

  /*WHEEL*/
  mode(0);
  if(!port){
    const rows=sample.map(r=>({...r,cover:r.songs[0].cover,songs:r.songs.map((song,i)=>({...song,id:r.id+i}))}));
    now={pid:'daily',song:rows[0].songs[0],playing:false,elapsed:37};load(rows,'daily');
    setInterval(()=>{if(now.playing&&now.song){now.elapsed=Math.min(now.song.seconds,now.elapsed+1);if(now.elapsed>=now.song.seconds)stepDemo(1,true);impact.clock()}},1000)
  }else initMusic();
  if(typeof ResizeObserver!=='undefined')new ResizeObserver(measure).observe(rack);
  window.addEventListener('resize',measure);
  all('button,input').forEach(b=>b.classList.add('cursor-interaction'));
  measure();
  function drawSettings(){
    root.style.setProperty('--clarity',visual.glass/100);
    root.style.setProperty('--reflection',visual.mirror/100);
    measure()
  }
  all('[data-tune]').forEach(input=>{
    input.oninput=()=>{const k=input.dataset.tune;visual[k]=+input.value;input.parentNode.querySelector('output').textContent=input.value+(k==='angle'?'°':'%');drawSettings()}
  });
})();
