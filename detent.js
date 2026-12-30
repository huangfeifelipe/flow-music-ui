// A short, dry mechanical click. The synth has no connection to Music's transport.
  const soundSwitch=q('.fx-sound');
  let effects=true,audioBus,clickBuffer,lastClick=-Infinity;
  function armAudio(force=false){
    if((!effects&&force!==true)||document.hidden)return;
    const Context=window.AudioContext||window.webkitAudioContext;
    if(!Context)return;
    try{
      if(!audioBus){
        audioBus=new Context({latencyHint:'interactive'});
        const rate=audioBus.sampleRate;
        clickBuffer=audioBus.createBuffer(1,Math.ceil(rate*.027),rate);
        const samples=clickBuffer.getChannelData(0);
        let seed=28116,soft=0,mid=0;
        for(let i=0;i<samples.length;i++){
          const t=i/rate;
          seed=(Math.imul(1664525,seed)+1_013_904_223)>>>0;
          const noise=seed/(2**31)-1;
          soft+=(noise-soft)*(1-Math.exp(-21000/rate));
          mid+=(soft-mid)*(1-Math.exp(-4500/rate));
          const impact=Math.exp(-t*430)+.26*Math.exp(-Math.abs(t-.0064)*950);
          samples[i]=(.54*(soft-mid)+.19*Math.sin(t*8200)*Math.exp(-t*225))*impact*(1-Math.exp(-t*11000))
        }
      }
      if(audioBus.state==='suspended'||audioBus.state==='interrupted')audioBus.resume().catch(()=>{})
    }catch{clickBuffer=null}
  }
  let pendingSound=0,transportBusy=false;
  function silenceUntilSync(){pendingSound=0;transportBusy=true}
  function canTick(){
    return effects&&!document.hidden&&grid.hidden&&drawer.hidden&&!queueOpen()&&!now.playing&&!transportBusy&&clickBuffer&&audioBus?.state==='running'
  }
  function detent(ts){
    if(!canTick()||ts-lastClick<65)return;
    lastClick=ts;
    if(port){pendingSound=ts;send('detent',{stamp:ts});return}
    playClick()
  }
  function playClick(){
    if(!canTick())return;
    const source=audioBus.createBufferSource(),gain=audioBus.createGain();
    source.buffer=clickBuffer;
    const rush=Math.min(1,Math.abs(speed)/22);
    source.playbackRate.value=1+.105*rush;
    gain.gain.value=.29-.11*rush;
    source.connect(gain);gain.connect(audioBus.destination);
    source.onended=()=>{source.disconnect();gain.disconnect()};
    source.start()
  }
  for(const event of ['pointerdown','keydown','click','wheel'])root.addEventListener(event,armAudio,{capture:true,passive:true});
  soundSwitch.onclick=()=>{
    effects=!effects;
    soundSwitch.setAttribute('aria-checked',String(effects));
    if(effects)armAudio()
  };
  // Local, non-musical feedback. Nothing here reads the Music audio stream.
  const radioSwitch=q('.fx-radio'),radioClips=[];
  let radioEnabled=true,radioVoice=null;
  radioSwitch.onclick=()=>{
    radioEnabled=!radioEnabled;
    radioSwitch.setAttribute('aria-checked',String(radioEnabled));
    if(!radioEnabled)radioVoice?.stop()
  };
  function radioClip(tune){
    const key=Number(tune);
    if(radioClips[key])return radioClips[key];
    const rate=audioBus.sampleRate,length=tune?.225:.090;
    const buffer=audioBus.createBuffer(1,Math.round(rate*length),rate),out=buffer.getChannelData(0);
    let seed=139,low=0,band=0,caseTone=0,phase=0;
    for(let i=0;i<out.length;i++){
      const t=i/rate,p=t/length;
      seed=(Math.imul(1664525,seed)+1_013_904_223)>>>0;
      const noise=seed/(2**31)-1;
      low+=(noise-low)*(1-Math.exp(-20200/rate));
      band+=(low-band)*(1-Math.exp(-5200/rate));
      caseTone+=(band-caseTone)*(1-Math.exp(-1800/rate));
      if(tune){
        const gate=.22+.78*Math.cos(8.2*p*p+.45)**2;
        phase+=2*Math.PI*(1980-1530*p+280*Math.sin(10*p))/rate;
        out[i]=(.78*(low-band)+.09*Math.sin(phase)+.24*band)*gate*Math.sin(Math.PI*p)**.65
      }else{
        const strike=t<.018?0:t-.018;
        const snap=.75*Math.exp(-225*t)+(t>=.018?Math.exp(-142*strike):0);
        const spring=.26*Math.sin(2150*strike)*Math.exp(-84*strike);
        out[i]=((.8*low+.6*(band-caseTone))*snap+spring)*Math.min(1,t*7500,(1-p)*10)
      }
    }
    return radioClips[key]=buffer
  }
  function radioFeedback(tune){
    if(!radioEnabled||muted||volume<=0||document.hidden||audioBus?.state!=='running')return;
    try{
      const voice=audioBus.createBufferSource(),level=audioBus.createGain();
      voice.buffer=radioClip(tune);
      level.gain.value=(tune?.20:.29)*Math.min(1,volume/65);
      voice.connect(level);level.connect(audioBus.destination);
      voice.onended=()=>{voice.disconnect();level.disconnect();if(radioVoice===voice)radioVoice=null};
      radioVoice?.stop();radioVoice=voice;voice.start()
    }catch{/* An unavailable sound device must not interrupt the transport. */}
  }
