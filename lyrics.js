// Only timed text. All lookups use a native, track-scoped request.
  const lyrics=(()=>{
    const host=q('.fx-impact'),viewport=q('.fx-lines'),lane=q('.fx-lines div'),file=q('.fx-lyric-file');
    const importButton=q('.fx-import'),caption=q('.fx-lyric-note');
    const pick=q('.fx-pick-lyrics');pick.onclick=()=>{if(port)send('chooseFolder')};
    const imported=new Map(),switcher=q('.fx-lyric-toggle'),tools=q('.fx-lyrics-tools');
    const layout=q('.fx-layout');
    let enabled=true,cinema=true,panel=false;
    function cancelOnline(){
      if(port&&q('.fx-online').getAttribute('aria-checked')==='true')send('cancelLyrics')
    }
    function setSplit(split){
      cinema=!split;
      root.classList.toggle('is-cinema',cinema);
      layout.textContent=cinema?'分栏歌词':'沉浸单句';
      layout.title=cinema?'歌词放在封面右侧':'居中显示当前一句';
      if(song){
        clearTransition();handwriting.stop();follow();
        if(!reduce)viewport.animate?.([{opacity:.18},{opacity:1}],{duration:320});
        impact.redraw()
      }
    }
    layout.onclick=()=>{
      if(!lines.length)return;
      setSplit(cinema);
      if(port)send('lyricLayout',{split:!cinema});
      else try{localStorage.setItem('flow.split',cinema?'0':'1')}catch{}
      revealDock()
    };
    function reflect(){
      const showing=!!song&&enabled;
      const visible=showing&&!!lines.length;
      switcher.setAttribute('aria-pressed',String(visible));
      switcher.setAttribute('aria-label',switcher.title=visible?'隐藏歌词':panel?'收起歌词选项':'显示歌词');
      tools.hidden=!showing||(!lines.length&&!panel);
      switcher.setAttribute('aria-expanded',String(!tools.hidden));
      host.classList.toggle('options-open',panel&&!lines.length);
      q('.fx-original').hidden=visible;
      layout.hidden=!showing||!lines.length;
      viewport.hidden=!showing||!lines.length;
      host.classList.toggle('has-lyrics',!viewport.hidden)
    }
    function dismiss(){
      if(!panel)return false;
      panel=false;reflect();return true
    }
    root.addEventListener('pointerdown',e=>{
      if(panel&&!tools.contains(e.target)&&!switcher.contains(e.target))dismiss()
    });
    switcher.onclick=()=>{
      revealDock();
      if(!song){
        if(!now.song){notice('请先选择歌曲');return}
        enabled=true;impact.show(now.song);handwriting.stop();panel=!lines.length;reflect();return
      }
      if(!lines.length){
        const wasOff=!enabled;enabled=true;panel=!panel;
        if(wasOff)reload();
        reflect();return
      }
      panel=false;enabled=!enabled;
      if(!enabled){
        cancelOnline();
        request++;follow();drag=null;clearTransition();reflect();handwriting.show(song.name,song.ink);
      }else{
        handwriting.stop();
        if(!lines.length)reload();
        else{update(now.elapsed);follow()}
        reflect()
      }
    };
    let song=null,lines=[],cursor=-2,request=0,center=-1,manual=null,latest=0,stamp=0;
    function parse(text,length){
      const result=[];
      const delta=Number(text.match(/\[offset:([+-]?\d+)\]/i)?.[1]||0)/1000;
      for(const raw of text.replace(/^\uFEFF/,'').split(/\r?\n|\r/).slice(0,5000)){
        const tags=[...raw.matchAll(/\[(\d{1,3}):([0-5]\d)(?:[.:](\d{1,3}))?\]/g)];
        const line=raw.replace(/^(\s*\[[^\]]*\])+\s*/,'').trim().slice(0,400);
        if(!line)continue;
        if(!tags.length)continue;
        for(const [,m,s,f] of tags.slice(0,16)){
          const at=Math.max(0,Number(m)*60+Number(s)+Number('0.'+(f||0))-delta);
          if(!length||at<length)result.push({at,line})
        }
      }
      if(result.length){
        const merged=[];
        for(const t of result.sort((a,b)=>a.at-b.at).slice(0,3000)){
          const last=merged.at(-1);
          if(last&&last.at===t.at){if(last.line!==t.line)last.line=(last.line+' / '+t.line).slice(0,400)}
          else merged.push(t)
        }
        if(merged.length>1)return {rows:merged,timed:true}
      }
      return {rows:[],timed:false}
    }
    const followKey=q('.fx-follow'),apple=q('.fx-apple-lyrics');
    const rows=Array.from({length:7},()=>{
      const b=document.createElement('button');
      b.type='button';b.append(document.createElement('span'));
      b.onclick=e=>{
        if(!song||song.id!==now.song?.id||b.disabled||!b.dataset.at||drag?.moved||(e.detail&&e.timeStamp<stamp))return;
        const t=Number(b.dataset.at);
        impact.seek(t,song.id);revealDock()
      };
      lane.append(b);return b
    });
    let rolling=null,drag=null,delay=0,remainder=0,previousWheel=-Infinity;
    // Keep exactly one outgoing line, even during fast trackpad bursts.
    let outgoing=null;
    function clearTransition(){
      rolling?.cancel();rolling=null;
      outgoing?.remove();outgoing=null
    }
    function dissolve(delta){
      const span=rows[3].firstChild;
      if(!span.textContent||!span.animate)return;
      const old=span.cloneNode(true);
      outgoing=old;old.className='fx-departing';old.setAttribute('aria-hidden','true');
      rows[3].append(old);
      old.style.fontSize=rows[3].style.getPropertyValue('--line-size');
      const distance=manual===null?10:8,axis=manual===null?'Y':'X';
      const shift=sign=>'translate'+axis+'('+(Math.sign(delta)*distance*sign)+'px)';
      const duration=manual===null?320:195;
      const fade=old.animate([{opacity:.92},{opacity:0,transform:shift(-1)+' scale(.978)'}],
        {duration:duration*.36,easing:'ease-in',fill:'forwards'});
      fade.onfinish=()=>{old.remove();if(old===outgoing)outgoing=null};
      rolling=span.animate([{opacity:0,transform:shift(1)+' scale(.976)'},{opacity:1,transform:'none'}],
        {duration:duration*.73,delay:duration*.27,fill:'backwards',easing:'cubic-bezier(.24,.72,.23,1)'})
    }
    function paintLines(at){
      at=clamp(at,0,lines.length-1);
      if(center===at)return;
      const delta=center<0?0:at-center;
      clearTransition();
      if(delta&&!reduce&&cinema&&!mm)dissolve(delta);
      center=at;
      rows.forEach((button,k)=>{
        const idx=at+k-3,item=lines[idx];
        button.firstChild.textContent=item?.line||'';
        button.style.removeProperty('--sung');
        button.disabled=!item||!song?.seconds||item.at>song.seconds;
        button.dataset.at=item?String(item.at):'';
        const chars=Array.from(item?.line||'').reduce((n,c)=>n+(c.charCodeAt(0)<128?.54:1),0);
        if(k===3)button.style.setProperty('--line-size',Math.max(1.55,Math.min(5.05,82/Math.max(1,chars>20?chars/2:chars))).toFixed(2)+'cqw');
        button.dataset.size=chars>30?'small':chars>17?'medium':'normal';
        button.dataset.line=String(idx);button.dataset.distance=String(k-3);
        button.title=item?time(item.at):'';
        button.setAttribute('aria-hidden',String(!item));
        if(item)button.setAttribute('aria-label',time(item.at)+' '+item.line);
        else button.removeAttribute('aria-label')
      });
      if(delta&&!reduce&&(!cinema||mm))rolling=lane.animate?.(
        [{transform:'translate3d(0,'+clamp(delta,-2,2)*100/7+'%,0)'},{transform:'translate3d(0,0,0)'}],
        {duration:manual===null?500:215,easing:'cubic-bezier(.18,.72,.24,1)'})
    }
    function highlight(){
      for(const button of rows){
        const current=cursor>=0&&+button.dataset.line===cursor;
        if(current)button.setAttribute('aria-current','true');
        else button.removeAttribute('aria-current');
        button.tabIndex=+button.dataset.line===center?0:-1;
        button.classList.toggle('peek',manual!==null&&+button.dataset.line===center)
      }
    }
    function update(sec){
      latest=sec;
      if(!enabled||!lines.length)return;
      let left=0,right=lines.length;
      while(left<right){
        const mid=(left+right)>>1;
        if(lines[mid].at<=sec)left=mid+1;else right=mid
      }
      const idx=left-1;
      if(idx!==cursor||center<0){
        cursor=idx;
        if(manual===null)paintLines(Math.max(0,idx));
        highlight()
      }
      const current=rows[idx-center+3];
      if(idx>=0&&current&&!reduce){
        const span=(lines[idx+1]?.at||song.seconds||sec+1)-lines[idx].at;
        const pct=clamp((sec-lines[idx].at)/Math.max(.25,span),0,1)*100;
        current.style.setProperty('--sung',pct.toFixed(1)+'%')
      }
    }
    function follow(){
      clearTimeout(delay);manual=null;followKey.hidden=true;host.classList.remove('reading');
      remainder=0;
      if(lines.length){paintLines(Math.max(0,cursor));highlight();update(latest)}
    }
    function browse(n){
      if(!enabled||!lines.length)return;
      if(host.classList.contains('writing'))handwriting.stop();
      clearTimeout(delay);
      manual=clamp((manual??Math.max(0,cursor))+n,0,lines.length-1);
      host.classList.add('reading');followKey.hidden=false;
      paintLines(manual);highlight();delay=setTimeout(follow,4600)
    }
    function flip(n){
      if(!song)return;
      // Deliberately never issue a transport command without a lyric tap.
      if(!enabled){enabled=true;reflect();if(!lines.length)reload()}
      if(!lines.length){revealDock();return}
      browse(n)
    }
    function wheel(e){
      if(!enabled||!lines.length||e.ctrlKey||e.metaKey)return;
      e.preventDefault();
      if(e.timeStamp-previousWheel>180||remainder*e.deltaY<0)remainder=0;
      previousWheel=e.timeStamp;
      remainder+=e.deltaY*(e.deltaMode?21:1);
      const step=clamp(Math.trunc(remainder/42),-3,3);
      if(step){remainder%=42;browse(step)}
    }
    viewport.onpointerdown=e=>{
      if(e.button!==0||!lines.length)return;
      drag={id:e.pointerId,x:e.clientX,y:e.clientY,step:0,moved:false};
      clearTimeout(delay)
    };
    viewport.onpointermove=e=>{
      if(!drag||drag.id!==e.pointerId)return;
      const dy=drag.y-e.clientY;
      if(!drag.moved&&Math.abs(drag.x-e.clientX)>Math.max(8,Math.abs(dy)*1.25)){
        drag=null;if(manual!==null)delay=setTimeout(follow,4600);return
      }
      if(!drag.moved&&Math.abs(dy)>6){drag.moved=true;viewport.setPointerCapture?.(e.pointerId)}
      if(!drag.moved)return;
      const step=Math.round(dy/Math.max(24,(viewport.clientHeight||350)/7));
      if(step!==drag.step){browse(step-drag.step);drag.step=step;clearTimeout(delay)}
    };
    function release(e){
      if(drag?.id!==e.pointerId)return;
      if(drag.moved||e.type==='pointercancel')stamp=e.timeStamp+320;
      drag=null;if(manual!==null)delay=setTimeout(follow,4600)
    }
    viewport.onpointerup=viewport.onpointercancel=release;
    viewport.onkeydown=e=>{
      if(e.key!=='ArrowUp'&&e.key!=='ArrowDown')return;
      e.stopPropagation();e.preventDefault();browse(e.key==='ArrowUp'?-1:1);rows[3].focus({preventScroll:true})
    };
    followKey.onclick=follow;
    apple.onclick=()=>{if(port)send('openMusic')};
    function install(text){
      if(!song)return;
      const result=parse(text,song.seconds);
      lines=result.rows;cursor=-2;center=-1;manual=null;
      const ready=lines.length>0;
      if(ready)panel=false;
      reflect();if(ready)handwriting.stop();impact.redraw();
      const demo=!!song.demoText&&!imported.has(song.id);
      caption.textContent=ready?(demo?'演示文字 · 非原曲歌词':''):text.trim()?'缺少有效的逐句时间轴':port?'未匹配到同步歌词':'可导入带时间轴的 LRC';
      pick.hidden=ready||!port;
      host.classList.toggle('sample-lyrics',demo);
      apple.hidden=ready||!port;
      importButton.textContent=ready?'换歌词':'导入歌词';
      update(song.id===now.song?.id?now.elapsed:0);follow()
    }
    function receive(ev){
      if(!enabled||!song||ev.tid!==song.id||ev.serial!==request)return;
      if(ev.error){caption.textContent='请选择 UTF-8 的 LRC 文件';return}
      if(ev.local&&(!ev.text||!parse(ev.text,song.seconds).timed)){
        caption.textContent='缺少有效的逐句时间轴';return
      }
      if(ev.local&&ev.text){
        if(imported.size>=4)imported.delete(imported.keys().next().value);
        imported.set(ev.tid,ev.text)
      }
      if(ev.local){handwriting.stop();cancelOnline()}
      if(!imported.has(ev.tid)||ev.local){
        install(ev.text||'');
        if(ev.online==='match'&&lines.length)caption.textContent='LRCLIB';
        if(!lines.length&&ev.online){
          caption.textContent=({offline:'歌词服务暂时无法连接',limited:'歌词服务繁忙，稍后再试',ambiguous:'有多个版本，未自动选择',missing:'未找到匹配的同步歌词'})[ev.online]||'未匹配到同步歌词';
        }
        if(ev.ambiguous&&!lines.length)caption.textContent='多个版本，请选择';
        if(ev.unavailable&&!lines.length)caption.textContent='请重选歌词文件夹'
      }
    }
    function close(){
      if(song)cancelOnline();
      request++;song=null;panel=false;lines=[];cursor=-2;center=-1;latest=0;
      clearTimeout(delay);drag=null;stamp=0;manual=null;remainder=0;previousWheel=-Infinity;clearTransition();
      host.classList.remove('reading','sample-lyrics');pick.hidden=apple.hidden=followKey.hidden=true;
      for(const b of rows){b.firstChild.textContent='';b.removeAttribute('aria-label');b.removeAttribute('aria-current')}
      viewport.hidden=true;caption.textContent='';
      reflect()
    }
    function start(t){
      close();song=t;reflect();
      if(enabled)reload()
    }
    function networkChanged(){
      if(!song)return;
      if(!enabled){lines=[];center=-1;cursor=-2;return}
      const t=song;
      close();song=t;reflect();reload()
    }
    function reload(){
      if(!song)return;
      if(!enabled){lines=[];center=-1;cursor=-2;return}
      const t=song;
      request++;
      const saved=imported.get(t.id);
      if(saved||!port)install(saved||t.lyrics||'');
      else{caption.textContent='正在匹配歌词…';apple.hidden=false;importButton.textContent='导入歌词';send('lyrics',{tid:t.id,serial:request})}
    }
    importButton.onclick=()=>{
      if(!song)return;
      if(port)send('lyricFile',{tid:song.id,serial:request});
      else{file.value='';file._selection={tid:song.id,serial:request};file.click()}
    };
    file.onchange=async()=>{
      const item=file.files?.[0],ref=file._selection;if(!item||!ref)return;
      try{
        if(item.size>512*1024)throw Error();
        const text=await item.text();
        receive({...ref,local:true,text,error:!text.trim()})
      }catch{receive({...ref,error:true})}
    };
    setSplit(false);
    if(!port)try{setSplit(localStorage.getItem('flow.split')==='1')}catch{}
    reflect();
    return {start,receive,reload,networkChanged,reflect,setSplit,flip,dismiss,ignoreTap:ts=>{stamp=ts+400;drag=null},clock:update,close,follow,wheel,browse,seek(sec){
      if(lines.length)handwriting.stop();
      update(sec);if(manual!==null)follow()
    }}
  })();
