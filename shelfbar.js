const dock=q('.fx-bar'),hoverMedia=window.matchMedia('(hover: hover) and (pointer: fine)');
  let dockTimer=0,holdingDock=false,nearDock=false;
  function setDock(visible){
    clearTimeout(dockTimer);dockTimer=0;
    root.classList.toggle('bar-away',!visible&&hoverMedia.matches&&!mm)
  }
  function closeDockAfter(ms){
    if(mm||!hoverMedia.matches||fan()||queueOpen()||nearDock||holdingDock||dockTimer)return;
    dockTimer=setTimeout(()=>{dockTimer=0;if(!nearDock&&!holdingDock)setDock(false)},ms)
  }
  function revealDock(){
    nearDock=false;holdingDock=false;setDock(true);closeDockAfter(1900)
  }
  browse.addEventListener('pointermove',e=>{
    if(mm||fan()||queueOpen()||gesture)return;
    if(e.pointerType==='touch'||!hoverMedia.matches){setDock(true);return}
    const box=browse.getBoundingClientRect();
    nearDock=e.clientY>=box.top+box.height*(impact.visible()?.735:.785);
    if(nearDock)setDock(true);
    else closeDockAfter(760)
  },{passive:true});
  browse.addEventListener('pointerleave',()=>{nearDock=false;closeDockAfter(640)});
  dock.addEventListener('pointerenter',()=>{nearDock=true;setDock(true)});
  dock.addEventListener('pointerdown',()=>{holdingDock=true;setDock(true)});
  dock.addEventListener('focusin',()=>setDock(true));
  dock.addEventListener('focusout',()=>closeDockAfter(760));
  for(const end of ['pointerup','pointercancel','blur'])window.addEventListener(end,()=>{
    if(!holdingDock)return;
    holdingDock=false;closeDockAfter(780)
  });
  hoverMedia.addEventListener?.('change',revealDock);
