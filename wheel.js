q('.fx-caption').onclick=()=>{if(data.length)choose(index())};
  // Dial and cover drags drive the same spring. A dial tap never controls audio.
  const dialButtons=['.fx-ccw','.fx-select','.fx-cw'].map(q);
  function dialTap(i){
    if(!fan()||!data.length||queueOpen()||!grid.hidden)return;
    if(coasting){settle(position,0);return}
    if(i===1)openList(index());else if(i===0||i===2)moveBy(i-1)
  }
  dialButtons.forEach((btn,i)=>btn.onclick=e=>{if(!e.detail)dialTap(i)});
  dial.addEventListener('pointerdown',e=>{
    if(entering||gesture||e.button!==0||!fan()||!data.length)return;
    const stop=grabWheel(e),rect=dial.getBoundingClientRect();
    const cx=rect.left+rect.width/2,cy=rect.top+rect.height/2;
    const angle=mm?Math.atan2(e.clientY-cy,Math.max(8,cx-e.clientX)):Math.atan2(e.clientX-cx,cy-e.clientY);
    gesture={dial:true,stop,pos:position,pointer:e.pointerId,x:e.clientX,y:e.clientY,cx,cy,angle,prev:position,when:e.timeStamp,v:0,
      drag:false,i:dialButtons.findIndex(b=>b.contains(e.target))};
    press(gesture,dialButtons[gesture.i]);
    dial.setPointerCapture(e.pointerId)
  });
  dial.addEventListener('pointermove',e=>{
    const g=gesture;if(!g?.dial||e.pointerId!==g.pointer)return;
    if(!g.drag&&Math.hypot(e.clientX-g.x,e.clientY-g.y)<4)return;
    g.drag=true;
    const angle=mm?Math.atan2(e.clientY-g.cy,Math.max(8,g.cx-e.clientX)):Math.atan2(e.clientX-g.cx,Math.max(8,g.cy-e.clientY));
    if(mm&&!reduce)dial.style.setProperty('--thumb',clamp((g.y-e.clientY)*.22,-8,8)+'px');
    const delta=clamp(angle-g.angle,-Math.PI,Math.PI);g.angle=angle;
    const p=g.prev-delta/(Math.PI/6);trackFinger(g,e,p)
  });
  for(const kind of ['pointerup','pointercancel','lostpointercapture'])dial.addEventListener(kind,lift);
  // A draggable mock crown for the two watch previews. Rotation scrolls, a tap selects.
  const crown=q('.fx-crown');
  let wheelStep=0,previousWheel=-Infinity;
  function rotateCrown(direction){
    if(!mm||queueOpen()||!grid.hidden||!drawer.hidden||gesture)return;
    if(impact.visible())lyrics.browse(direction);else moveBy(direction);
    crown.style.backgroundPositionY=(wheelStep+=direction*2)+'px'
  }
  crown.addEventListener('wheel',e=>{
    if(!mm||!e.deltaY||e.ctrlKey||e.metaKey)return;
    e.preventDefault();
    if(e.timeStamp-previousWheel>110||e.deltaMode)rotateCrown(Math.sign(e.deltaY));
    previousWheel=e.timeStamp
  },{passive:false});
  crown.addEventListener('pointerdown',e=>{
    if(!mm||gesture||e.button!==0||queueOpen()||!data.length||!grid.hidden||!drawer.hidden)return;
    if(impact.visible()){
      gesture={verse:true,pointer:e.pointerId,y:e.clientY,step:0};crown.setPointerCapture(e.pointerId);return
    }
    gesture={crown:true,stop:grabWheel(e),pointer:e.pointerId,x:e.clientX,y:e.clientY,pos:position,
      prev:position,v:0,when:e.timeStamp,drag:false,i:index()};
    crown.setPointerCapture(e.pointerId)
  });
  crown.addEventListener('pointermove',e=>{
    const g=gesture;
    if(g?.verse&&g.pointer===e.pointerId){
      const step=Math.round((e.clientY-g.y)/26);
      if(step!==g.step){lyrics.browse(step-g.step);g.step=step}
      return
    }
    if(!g?.crown||g.pointer!==e.pointerId)return;
    const travel=g.y-e.clientY;
    if(!g.drag&&Math.abs(travel)<4)return;
    g.drag=true;crown.style.backgroundPositionY=(-travel*.3)+'px';
    trackFinger(g,e,g.pos+travel/38)
  });
  for(const kind of ['pointerup','pointercancel','lostpointercapture'])crown.addEventListener(kind,e=>{
    if(!gesture?.verse){lift(e);return}
    if(gesture.pointer!==e.pointerId)return;
    if(!gesture.step&&kind==='pointerup')lyrics.follow();
    gesture=null
  });
