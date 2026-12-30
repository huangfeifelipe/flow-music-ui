function initMusic(){
    const msg=q('.fx-alert'),button=msg.querySelector('button');
    let ready=false,pending=false,gapUntil=0;
    const auto=q('.fx-auto'),folder=q('.fx-folder'),forget=q('.fx-forget-folder');
    auto.hidden=folder.hidden=false;
    const online=q('.fx-online');
    online.hidden=false;
    online.onclick=()=>send('onlineLyrics',{enabled:online.getAttribute('aria-checked')!=='true'});
    auto.onclick=()=>{
      const enabled=auto.getAttribute('aria-checked')!=='true';
      auto.setAttribute('aria-checked',String(enabled));send('continuation',{enabled})
    };
    folder.onclick=()=>{showMenu(false);send('chooseFolder')};
    forget.onclick=()=>{showMenu(false);send('forgetFolder')};
    function folderState(enabled){
      folder.textContent=enabled?'更换歌词文件夹…':'选择歌词文件夹…';
      forget.hidden=!enabled
    }
    function warn(text,retry){
      msg.hidden=false;msg.querySelector('span').textContent=text;button.hidden=false;button.textContent=retry?'重新连接':'返回';
      button.onclick=()=>{msg.hidden=true;if(retry)connect()}
    }
    function connect(){
      ready=false;pending=false;opening=null;pendingControl=null;
      msg.hidden=false;msg.querySelector('span').textContent='正在连接「音乐」…';button.hidden=true;
      send('connect')
    }
    window.flowRefresh=()=>{if(ready)connect()};
    window.flowReceive=ev=>{
      if(ev.type==='onlineLyrics'){
        online.setAttribute('aria-checked',String(!!ev.enabled));
        lyrics.networkChanged();
        notice(ev.enabled?'已开启 · 缺歌词时向 LRCLIB 查询歌名和歌手':'联网匹配已关闭');
        return
      }
      if(ev.type==='blocked'){notice(ev.message);return}
      if(ev.type==='folder'){
        folderState(ev.enabled);lyrics.reload();
        notice(ev.error?'无法读取，请重新选择歌词文件夹':ev.enabled?'已开启 LRC 自动匹配':'已断开歌词文件夹');return
      }
      if(ev.type==='lyrics'){lyrics.receive(ev);return}
      if(ev.type==='kick'||ev.type==='meter'){impact.receive(ev);return}
      if(ev.type==='detent'){
        if(pendingSound&&pendingSound===ev.stamp&&performance.now()-ev.stamp<90){pendingSound=0;playClick()}
        return
      }
      if(['now','error','library'].includes(ev.type)){
        if(ev.type!=='now'){orderRequest=null;gapUntil=0}
        transportBusy=false;
        if(ev.now?.playing||ev.type!=='now')pendingSound=0
      }
      if(ev.type==='error'){
        impact.close();cancelEntry();pending=false;imageInFlight='';wantedArt=null;opening=null;pendingControl=null;if(ev.retry)ready=false;
        warn(ev.message,ev.retry);return
      }
      if(ev.type==='library'){
        online.setAttribute('aria-checked',String(!!ev.onlineLyrics));
        msg.hidden=true;ready=true;pending=false;now=ev.now;folderState(ev.folder);impact.setStrength(ev.level);lyrics.setSplit(!!ev.split);
        showSongs(false);showGrid(false);showMenu(false);syncTransport(ev.now.modes);
        const rows=ev.rows.map((r,i)=>({...r,tone:['#1f657a','#76486b','#7b402f','#4b6397','#387a63'][i%5]}));
        load(rows,now.pid);return
      }
      if(ev.type==='cover'||ev.type==='songs'||ev.type==='art'){
        const image=ev.type!=='songs';
        if(image&&imageInFlight===ev.pid+'/'+(ev.tid||''))imageInFlight='';
        const row=listed(ev.pid);if(!row){warmCovers();return}
        if(ev.type==='cover'){
          row.cover=ev.cover;row.count=ev.count;
          if(row.songs?.length&&!row.songs[0].cover)row.songs[0].cover=row.cover||undefined;
          if(fan()){
            const i=library.indexOf(row);updateImage(i);
            if(focus===i)tint(i);
            if(!grid.hidden){const image=grid.children[i].querySelector('i');photo(image,row.cover,row.tone);fitArtwork(row,image)}
          }else if(row===section&&row.songs?.length)updateImage(0)
        }else if(ev.type==='songs'){
          row.songs=ev.songs.map(song=>cachedTrack(row.id,song));row.count=row.songs.length;
          if(row.songs.length&&row.cover)row.songs[0].cover=row.cover;
          if(section===row)showTracks(row);

        }else{
          const t=row.songs?.find(x=>x.id===ev.tid);
          if(t)saveArt(row,t,ev.cover);
        }
        warmCovers();
        return
      }
      if(ev.type==='now'){
        pending=false;
        let next=ev.now;
        // Music can briefly report no track, 0:00 and default playback modes.
        // Hold the last rendered frame until Music or the native guard takes
        // over. There is no transport command in this presentation rule.
        if(next.boundary&&!next.song&&now.playing&&now.song?.seconds>0&&
           now.song.seconds-now.elapsed<3&&!pendingControl&&!opening){
          if(!gapUntil)gapUntil=Date.now()+1800;
          if(Date.now()<gapUntil)return
        }
        gapUntil=0;syncTransport(next.modes);acknowledgeOrder(ev.orderTicket);
        if(!next.song&&now.song&&(impact.visible()||section?.id===now.pid)){
          // A gap between tracks and the end of the queue both clear Music's
          // current item. Keep the last display, but never issue a second Next.
          next={...next,pid:now.pid,song:now.song,ended:true,playing:false,elapsed:now.elapsed};
          pendingControl=null
        }else if(!next.song)pendingControl=null
        if(now.song&&next.song&&now.song.id===next.song.id&&!next.song.cover)next.song.cover=now.song.cover;
        if(now.song&&next.song&&now.song.id===next.song.id){next.song.bpm??=now.song.bpm;next.song.ink??=now.song.ink}
        confirmControl(next);
        const justStarted=opening&&next.playing&&opening.id===next.song?.id&&opening.pid===section?.id;
        if(justStarted)opening=null;
        const repaint=justStarted||!!now.ended!==!!next.ended||now.song?.id!==next.song?.id||now.playing!==next.playing||now.pid!==next.pid||now.song?.name!==next.song?.name;
        if(repaint)blendTrack(now,next);
        now=next;impact.clock();
        if(repaint)mini();
        if(justStarted&&!impact.visible())impact.show(now.song)
      }
    };
    // Shorten the polling interval only near a track boundary. Never guess the next track.
    function poll(){
      if(ready&&!pending&&!document.hidden){pending=true;send('poll')}
    }
    function watch(){
      poll();
      const remaining=now.song?.seconds-now.elapsed;
      const closing=now.playing&&now.song?.seconds>0&&remaining<3.5&&remaining>=-1;
      setTimeout(watch,closing?210:950)
    }
    document.addEventListener('visibilitychange',poll);
    watch();
    msg.hidden=false;msg.querySelector('span').textContent='用「音乐」App 播放，左右滑动只浏览歌单。';
    button.textContent='连接 Apple Music';button.onclick=connect;
  }
