const {parseHTML}=require('linkedom'),fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict');
const make=(native=false,hz=60,reduce=false,media=false,mouse=false)=>{
 const html=fs.readFileSync(native?'native.html':'build/index.html','utf8');
 const {document,window}=parseHTML(html);const query=s=>document.querySelector(s);
 const rack=query('.fx-rack'), screen=query('.fx-screen');
 const calls=[],notes=[],clips=[],draws=[],intervals=[],polls=[];
 let rafs=[],timeouts=[],clock=0,counter=0;
 Object.defineProperties(rack,{clientWidth:{value:1000},clientHeight:{value:470}});
 rack.setPointerCapture=()=>{};
 window.matchMedia=rule=>({matches:rule.includes('hover')?mouse:reduce});
 window.webkit=native?{messageHandlers:{flow:{postMessage:x=>calls.push(x)}}}:undefined;
 const ctx={document,window,requestAnimationFrame:f=>{rafs.push(f);return rafs.length},cancelAnimationFrame:id=>{if(id)rafs[id-1]=null},setInterval:f=>intervals.push(f),setTimeout:(f,ms)=>f.name==='watch'?polls.push({f,ms}):timeouts.push(f),clearTimeout(i){if(i)timeouts[i-1]=null},console};
 if(media){
  ctx.performance={now:()=>clock};
  ctx.Image=class{
    width=400;height=400;
    set src(v){this.url=v;this.onload()}
  };
  const create=document.createElement.bind(document);
  document.createElement=(tag,...rest)=>{
   const el=create(tag,...rest);
   if(tag==='canvas')el.getContext=()=>({globalAlpha:1,drawImage(im,x,y){
     if(el.className==='fx-shift')draws.push([im.url,x,y,this.globalAlpha]);
     else el.url=im.url
   },getImageData:()=>({data:new Uint8Array(192*192*4)})});
   return el
  };
  window.AudioContext=class{
    state='running';sampleRate=48000;
    createBuffer(ch,n){const samples=new Float32Array(n);return {length:n,getChannelData:()=>samples}}
    createGain(){return {gain:{},connect(){},disconnect(){}}}
    createBufferSource(){return {playbackRate:{},connect(){},disconnect(){},start(){notes.push(clock);clips.push(this.buffer.getChannelData(0))},stop(){this.onended?.()}}}
  };
 }
 vm.runInNewContext(query('script').textContent,ctx);
 const fire=(el,type,args={})=>{const ev=new window.Event(type,{bubbles:true});Object.defineProperty(ev,'timeStamp',{value:clock});Object.assign(ev,{button:0,clientX:560,clientY:165,pointerId:1,deltaX:0,deltaY:0,...args});el.dispatchEvent(ev)};
 function tick(){
  clock+=1000/hz;
  let end=rafs.length;
  for(;counter<end;counter++)rafs[counter]?.(clock)
 }
 function settle(){
  timeouts.splice(0).forEach(f=>f?.());for(let i=0;counter<rafs.length&&i<700;i++)tick();
  assert.equal(counter,rafs.length,'motion did not finish')
 }
 function swipe(){
   const start=query('.fx-title').textContent;
   fire(rack,'pointerdown');fire(rack,'pointermove',{clientX:424});fire(rack,'pointerup',{clientX:424});settle();
   assert.notEqual(query('.fx-title').textContent,start)
 }
 const click=s=>fire(query(s),'click',{detail:0});
 return {intervals,polls,notes,clips,draws,tick,rack,query,click,calls,swipe,fire,screen,settle,window,document}
}
const home=s=>s.query('#xflight').classList.contains('is-library');
const center='.fx-sleeve[aria-current=true]';
const inDJ=q=>q('#xflight').classList.contains('in-impact');
{
 const s=make(),{query:q,click,rack,swipe,fire,settle,screen}=s;
 assert(home(s));assert(q('.fx-bar').hidden);assert(q('.fx-up').hidden);
 assert.equal(q('.fx-title').textContent,'Demo 1');
 assert(!q('.fx-subtitle').textContent.includes('Example 1-1'));assert.equal(rack.children.length,7);
 for(const style of ['disc','stack','soft']){
   click('[data-shape-option="'+style+'"]');
   assert.equal(q('#xflight').dataset.shape,style);assert.equal(q('.fx-styles [aria-pressed=true]').dataset.shapeOption,style);
   assert.equal(q('.fx-title').textContent,'Demo 1')
 }
 const dial=q('.fx-dial');dial.setPointerCapture=()=>{};dial.getBoundingClientRect=()=>({left:300,top:350,width:400,height:400});
 fire(dial,'pointerdown',{clientX:500,clientY:370});
 fire(dial,'pointermove',{clientX:410,clientY:394});
 fire(dial,'pointerup',{clientX:410,clientY:394});settle();
 assert.equal(q('.fx-title').textContent,'Demo 2');click('.fx-ccw');settle();assert.equal(q('.fx-title').textContent,'Demo 1');
 click('.fx-select');assert(!home(s));assert(q('.fx-dial').hidden);assert(!q('.fx-bar').hidden);assert(!q('.fx-player'));
 assert.equal(q('.fx-title').textContent,'Example 1-1');assert.equal(rack.children.length,2);
 swipe();assert.equal(q('.fx-title').textContent,'Example 1-2');assert.equal(q('.fx-txt strong').textContent,'Example 1-1');
 click(center);assert(!q('.fx-player'));assert.equal(q('.fx-txt strong').textContent,'Example 1-2');
 assert.equal(q(center).dataset.audio,'playing');assert(inDJ(q));click('.fx-toggle');assert.equal(q(center).dataset.audio,'paused');
 click('.fx-open');assert(inDJ(q));assert.equal(q('.fx-impact strong').textContent,'Example 1-2');
 click('.fx-toggle');assert.equal(q('.fx-txt strong').textContent,'Example 1-2');
 click('.fx-mix');assert.equal(q('.fx-mix').getAttribute('aria-pressed'),'true');
 for(const next of ['all','one','off']){click('.fx-repeat');assert.equal(q('.fx-repeat').dataset.repeat,next)}
 click('.fx-queue');assert.equal(q('.fx-songs').children.length,2);click('.fx-queue');
 click('.fx-up');assert(!home(s));click('.fx-up');assert(home(s));assert.equal(q('.fx-title').textContent,'Demo 1');
 click(center);assert.equal(q('.fx-title').textContent,'Example 1-2');click('.fx-up');click('.fx-picker');assert.equal(q('.fx-grid').children.length,12);click('.fx-grid button');assert(!home(s));
 fire(screen,'keydown',{key:'Escape'});assert(home(s));click('.fx-display');click('[data-mm="41"]');assert(q('#xflight').classList.contains('is-watch'));click(center);assert(!home(s));click('.fx-up');click('[data-mm="45"]');click('[data-mm="0"]');
 console.log('PASS • playlist dial/drag, songs, DJ, settings, grid, back stack, last track, 41/45 mm')
}
for(const rate of [30,60,90,120,144]){
 const {rack,screen,tick,query:q,fire,settle,click}=make(false,rate);
 const x=()=>parseFloat(q('[data-id=daily]').style.transform.split('translate3d(')[1]);
 const before=x();
 for(let i=0;i<50;i++)fire(screen,'wheel',{deltaX:2.5});
 assert.equal(x(),before,'must coalesce input before first frame');
 tick();assert(x()<before);settle();
 assert.equal(q('.fx-title').textContent,'Demo 2');
 fire(rack,'pointerdown');
 for(let i=0;i<12;i++){fire(rack,'pointermove',{clientX:560+i*11});tick()}
 for(let i=0;i<rate/4;i++)tick();
 fire(rack,'pointerup',{clientX:681});settle();assert.equal(q('.fx-title').textContent,'Demo 1');
 const path=[];
 click('.fx-cw');
 for(let n=0;n<rate;n++){tick();path.push(x())}
 assert(path.every((x,i)=>i===0||x<=path[i-1]+.005),'rebound');
 for(let i=0;i<26;i++){fire(screen,'wheel',{deltaX:-113});tick()}
 settle();assert.equal(q('.fx-txt strong').textContent,'Example 1-1');
 assert.equal(q('.fx-rack').querySelectorAll('[aria-current=true]').length,1);
 console.log(rate,'Hz simulation, monotone travel, wrap and settle passed')
}
{
 const s=make(true),{click,query:q,window,calls,swipe,settle,rack,fire,screen}=s;
 const receive=window.flowReceive;
 assert.deepEqual(calls,[]);click('.fx-alert button');
 const song={id:'a',name:'AAA',artist:'A',seconds:213};
 const lib={type:'library',rows:Array.from({length:15},(_,i)=>({id:String(i),name:'List'+i})),now:{song,pid:'0',playing:true,elapsed:1,modes:{shuffle:true,repeat:'one',volume:45,mute:false}}};
 receive(lib);calls.length=0;swipe();assert.deepEqual(calls,[]);assert.equal(q('.fx-txt strong').textContent,'AAA');
 click(center);const id=calls[0].pid;
 assert.equal(calls[0].action,'songs');assert.notEqual(id,'0');assert(!home(s));
 receive({type:'cover',pid:'0',cover:'data:image/jpeg;base64,AA',count:15});
 const songs=Array.from({length:650},(_,n)=>({id:'b'+n,name:'Track '+n,artist:'B',seconds:163}));
 receive({type:'songs',pid:id,songs});
 assert(rack.children.length<=11);assert.equal(q('.fx-title').textContent,'Track 0');
 swipe();assert.equal(q('.fx-title').textContent,'Track 1');assert.equal(q('.fx-txt strong').textContent,'AAA');
 receive({type:'art',pid:id,tid:'b1',cover:'data:image/jpeg;base64,BB'});
 assert(q(center+' .fx-cover').style.backgroundImage.includes('base64,BB'));
 const card=q(center);
 fire(card,'pointerdown');assert(card.classList.contains('is-down'));
 fire(card,'pointermove',{clientX:553});assert(!card.classList.contains('is-down'));
 fire(card,'pointercancel');settle();
 fire(card,'pointerdown');fire(card,'pointerup',{clientX:500});settle();
 assert(calls.every(c=>['art','songs','cover'].includes(c.action)));assert.equal(q('.fx-txt strong').textContent,'AAA');
 fire(card,'pointerdown');fire(card,'pointerup');fire(card,'click',{detail:1});
 assert(!q('.fx-player'));assert.equal(calls.at(-1).action,'play');assert.equal(calls.at(-1).tid,'b1');
 receive({type:'now',now:{song:songs[1],playing:true,pid:id,elapsed:0,modes:{shuffle:true,repeat:'one',volume:45,mute:false}}});
 settle();assert(!card.classList.contains('is-down'));
 assert.equal(q(center).dataset.audio,'playing');assert.equal(q('.fx-txt strong').textContent,'Track 1');
 assert(inDJ(q));click('.fx-toggle');assert.equal(calls.at(-1).action,'toggle');assert(!q('.fx-player'));
 click('.fx-open');assert(inDJ(q));assert.equal(q('.fx-impact strong').textContent,'Track 1');
 fire(screen,'wheel',{deltaX:170});settle();
 assert.equal(q('.fx-mix').getAttribute('aria-pressed'),'true');assert.equal(q('.fx-repeat').dataset.repeat,'one');
 click('.fx-mix');assert.equal(calls.at(-1).action,'shuffle');assert.equal(calls.at(-1).enabled,false);
 click('.fx-repeat');assert.equal(calls.at(-1).mode,'off');click('.fx-mute');assert.equal(calls.at(-1).action,'mute');
 const volume=q('.fx-volume input');volume.value='28';volume.oninput();volume.onchange();
 assert.equal(calls.at(-1).action,'volume');assert.equal(calls.at(-1).value,28);
 click('.fx-native');assert(!q('.fx-tip').hidden);click('.fx-launch');assert.equal(calls.at(-1).action,'openMusic');
 click('.fx-up');assert.equal(q('.fx-txt strong').textContent,'Track 1');assert.equal(calls.filter(c=>c.action==='play').length,1);
 click('.fx-toggle');assert.equal(calls.at(-1).action,'toggle');
 click('.fx-up');assert(home(s));click(center);click('.fx-up');receive({type:'songs',pid:id,songs:[]});assert(home(s));
 click(center);receive({type:'songs',pid:id,songs:[]});assert(!q('.fx-empty').hidden);click('.fx-up');assert(home(s));
 console.log('PASS • 650-track virtualized shelf, delayed covers, native controls, empty list, race, no transport on navigation')
}
module.exports=make
{
 const frame=vm.runInNewContext(fs.readFileSync('frame.js','utf8')+'\nframeInsets');
 function fit(test){
   const n=192,rgba=new Uint8Array(n*n*4);
   for(let y=0;y<n;y++)for(let x=0;x<n;x++){
     let p=4*(y*n+x);rgba.fill(test(x,y)?251:26,p,p+3);rgba[p+3]=255
   }
   return frame(rgba,n)
 }
 assert.equal(fit(()=>true),null);
 assert.equal(fit(()=>false),null);
 assert.equal(fit((x,y)=>y<40&&!(y>4&&y<9&&x>60&&x<79)),null);
 const even=fit((x,y)=>x<7||y<7||x>=185||y>=185);
 assert.equal(even.position,'50.00% 50.00%');
 assert(parseFloat(even.size)>107&&parseFloat(even.size)<110);
 assert.equal(fit(x=>x<5).position,'100.00% 50.00%');
 assert.equal(fit((x,y)=>y>=187).position,'50.00% 0.00%');
 console.log('PASS • viewport only – white edges, asymmetric edges, white field, lettering, dark art')
}
for(const rate of [30,60,90,120,144]){
 const s=make(false,rate),{tick,settle,fire,query:q,screen,rack}=s;
 const coast=()=>q('#xflight').classList.contains('is-spinning');
 const dial=q('.fx-dial');dial.setPointerCapture=()=>{};dial.getBoundingClientRect=()=>({left:300,top:350,width:400,height:400});
 const trace=a=>({clientX:500+160*Math.sin(a),clientY:550-160*Math.cos(a)});
 fire(dial,'pointerdown',trace(1.2));
 const frames=Math.round(.145*rate);
 for(let j=1;j<=frames;j++){tick();fire(dial,'pointermove',trace(1.2-2.4*j/frames))}
 fire(dial,'pointerup',trace(-1.2));assert(coast());
 let transitions=0,last=q(center).dataset.id;
 for(let j=0;j<4*rate;j++){
   tick();const id=q(center).dataset.id;
   if(last!==id)transitions++;last=id;
   assert.equal(rack.querySelectorAll('[aria-current=true]').length,1)
 }
 assert(transitions>=20&&transitions<=30);assert(!coast());settle();
 assert(home(s));assert.equal(q('.fx-txt strong').textContent,'Example 1-1');
 fire(screen,'wheel',{deltaY:810});tick();assert(coast());tick();
 const selected=q(center);fire(selected,'pointerdown');fire(selected,'pointerup');settle();
 assert(!coast()&&home(s));assert.equal(q(center),selected);
 console.log(rate,'Hz: large dial flick passed',transitions,'sleeves; wheel brake stayed on home')
}
{
 const s=make(false,60,true);
 s.fire(s.screen,'wheel',{deltaY:820});s.settle();
 assert(!s.query('#xflight').classList.contains('is-spinning'));
 console.log('PASS • reduced motion avoids coast')
}
{
 const s=make(),{query:q,click,fire,screen,settle,tick}=s;
 const wall=()=>q('.fx-browse .fx-frost')._visible;
 const match=()=>assert.equal(wall()._flowTile,q(center+' .fx-cover')._flowTile);
 match();
 const initial=wall();
 const glass=q('[data-tune=glass]');
 glass.value='90';glass.oninput();
 assert.equal(Number(q('#xflight').style.getPropertyValue('--clarity')),.9);
 assert.equal(q('[data-tune=glass]').parentNode.querySelector('output').textContent,'90%');
 fire(screen,'wheel',{deltaY:780});tick();tick();
 assert.notEqual(initial._flowTile,wall()._flowTile,'Background should already follow a fling');
 settle();match();
 click(center);match();s.swipe();match();
 click(center);click('.fx-open');
 assert(inDJ(q));assert.equal(q('.fx-open i')._flowTile,q(center+' .fx-cover')._flowTile);
 click('.fx-up');click('.fx-up');match();
 console.log('PASS • selected art on all three levels, follows spin, slider')
}
{
 const s=make(false,60,false,true),{draws,query:q,fire,rack,tick,notes,settle,click}=s;
 const step=470*.617*.58*.79;
 const drag=x=>{fire(rack,'pointermove',{clientX:560-x*step});tick()};
 const image=q(center+' .fx-cover')._flowTile;
 fire(rack,'pointerdown');drag(.25);
 assert.equal(draws.at(-2)[0],image);assert(Math.abs(draws.at(-1)[3]-.15625)<.001);
 const quarter=draws.at(-2)[1];
 drag(.5);assert(Math.abs(draws.at(-1)[3]-.5)<.001);assert(draws.at(-2)[1]<quarter);
 drag(.25);assert.equal(draws.at(-2)[1],quarter);
 drag(-.5);assert(Math.abs(draws.at(-1)[3]-.5)<.001);
 fire(rack,'pointercancel');settle();assert(home(s));
 assert(notes.length>0);assert(notes.every((t,i)=>!i||t-notes[i-1]>=65));
 click('.fx-sound');const before=notes.length;s.swipe();assert.equal(notes.length,before);
 console.log('PASS • live background at quarter and half turns, reversal and wrap; click limiter and switch')
}
{
 const s=make(true,60,false,true),{click,query:q,window,calls,swipe,notes,fire,rack,tick}=s;
 const receive=window.flowReceive;
 const song={id:'a',name:'A',artist:'B',seconds:174};
 const now={song,pid:'0',playing:true,elapsed:1};
 const count=()=>calls.filter(r=>r.action==='detent').length;
 receive({type:'library',rows:Array.from({length:6},(_,i)=>({id:String(i),name:'List'+i})),now});
 swipe();assert.equal(count(),0);assert.equal(notes.length,0);
 now.playing=false;receive({type:'now',now:{...now}});
 const cross=()=>{fire(rack,'pointerdown');fire(rack,'pointermove',{clientX:420});tick()};
 cross();assert.equal(count(),1);receive({type:'detent',stamp:calls.at(-1).stamp});assert.equal(notes.length,1);
 fire(rack,'pointerup',{clientX:420});s.settle();
 cross();const stamp=calls.at(-1).stamp;
 receive({type:'now',now:{...now,playing:true}});receive({type:'detent',stamp});assert.equal(notes.length,1);
 fire(rack,'pointercancel');s.settle();click('.fx-sound');receive({type:'now',now:{...now,playing:false}});
 const before=count();swipe();assert.equal(count(),before);
 console.log('PASS • no click while playing, paused confirmation, late reply dropped, off survives pause')
}
{
 const s=make(true),{click,query:q,window,calls,fire,screen}=s;
 const receive=window.flowReceive;
 receive({type:'library',rows:[{id:'0',name:'List'}],now:{song:null,pid:'0',playing:false}});
 const animations=[];
 for(const el of [q(center+' .fx-puck'),q('.fx-browse'),q('.fx-browse .fx-frost'),q('.fx-depth'),q('.fx-rack')]){
   el.animate=(keyframes,opts)=>{const a={el,keyframes,opts,cancel(){this.canceled=true}};animations.push(a);return a};
   el.getBoundingClientRect=()=>({width:300,height:200,left:0,top:0})
 }
 click(center);click(center);assert.equal(calls.filter(c=>c.action==='songs').length,1);assert(home(s));assert.equal(animations.length,4);
 assert(animations[0].keyframes[1].transform.includes('1.21'));
 fire(screen,'keydown',{key:'Escape'});assert(animations.every(a=>a.canceled));
 animations.at(-1).onfinish();assert(home(s));
 click(center);receive({type:'songs',pid:'0',songs:[{id:'t',name:'Item'}]});
 assert(home(s));animations.at(-1).onfinish();assert(!home(s));assert.equal(q('.fx-title').textContent,'Item');
 assert(!calls.some(c=>c.action==='play'));
 console.log('PASS • immersive press, repeated tap suppressed, cancel, prefetch during press, no playback')
}
{
 const s=make(true,60,false,true),{window,click,query:q,calls,settle,fire,rack,tick,notes,polls}=s;
 const receive=window.flowReceive;
 const songs=Array.from({length:32},(_,i)=>({id:'s'+i,name:'Track '+i,artist:'Artist',seconds:180}));
 const state=(i,t=0,pid='p')=>({song:songs[i],playing:true,pid,elapsed:t});
 const advance=(i,t,pid)=>receive({type:'now',now:state(i,t,pid)});
 const current=()=>q(center).dataset.id;
 receive({type:'library',rows:[{id:'p',name:'List'},{id:'q',name:'Other'}],now:state(1,179)});
 click(center);receive({type:'songs',pid:'p',songs});assert.equal(current(),'s1');
 polls.shift().f();assert.equal(polls[0].ms,210);assert.equal(calls.at(-1).action,'poll');
 advance(1,179.5);settle();assert.equal(current(),'s1');
 advance(2);tick();assert.equal(current(),'s1');settle();assert.equal(current(),'s2');
 advance(2,0);settle();assert.equal(current(),'s2');
 advance(19);settle();assert.equal(current(),'s19');
 click('.fx-open');click('.fx-queue');advance(20);assert.equal(q('.fx-songs [aria-current=true] span').firstChild.textContent,'Track 20');
 click('.fx-queue');advance(21);assert.equal(q('.fx-impact strong').textContent,'Track 21');
 click('.fx-up');settle();assert.equal(current(),'s21');
 fire(rack,'pointerdown');advance(22);tick();assert.equal(current(),'s21');
 fire(rack,'pointercancel');settle();assert.equal(current(),'s21');
 advance(31);settle();advance(0);settle();assert.equal(current(),'s0');
 advance(3,0,'q');settle();assert.equal(current(),'s0');
 click('.fx-up');advance(4);settle();assert(home(s));
 assert.equal(notes.length,0);assert(calls.every(c=>['songs','art','cover','poll','lyrics'].includes(c.action)));
 console.log('PASS • Apple Music end polling, spring follow, shuffle, queue, DJ, wrap, gestures and other lists, no duplicate next')
}
{
 const s=make(),{click,query:q,intervals,settle}=s;
 click(center);click(center);
 const finish=()=>{click('.fx-open');const bar=q('.fx-dj-track input');bar.value='1000';bar.onchange();click('.fx-up');intervals[0]();settle()};
 const initial=q(center).dataset.id;
 finish();assert.notEqual(q(center).dataset.id,initial);assert.equal(q(center).dataset.audio,'playing');
 finish();assert.equal(q(center).dataset.audio,'paused');
 click(center);click('.fx-repeat');finish();assert.equal(q(center).dataset.id,initial);
 click('.fx-repeat');finish();assert.equal(q(center).dataset.id,initial);assert.equal(q(center).dataset.audio,'playing');
 console.log('PASS • timed preview advances and slides, end stop, playlist repeat and single-track repeat')
}
{
 const s=make(true),{window,click,query:q,swipe,calls,settle,screen,fire}=s;
 const receive=window.flowReceive;
 const rows=Array.from({length:12},(_,i)=>({id:String(i),name:'Demo '+i}));
 const songs=Array.from({length:100},(_,i)=>({id:'a'+i,name:'Item '+i}));
 const requests=()=>calls.filter(c=>c.action==='art'||c.action==='cover');
 receive({type:'library',rows,now:{song:null,pid:'3',playing:false}});
 assert.equal(requests()[0].pid,'3');
 swipe();swipe();swipe();assert.equal(requests().length,1);
 const pid=q(center).dataset.id;
 receive({type:'cover',pid:'3',cover:'',count:10});
 assert.equal(requests()[1].pid,pid);
 click(center);receive({type:'songs',pid,songs});
 receive({type:'cover',pid,cover:'data:image/jpeg;base64,AA',count:100});
 assert.equal(requests().at(-1).tid,'a1');
 for(let i=0;i<9;i++)swipe();
 assert.equal(requests().length,3);
 receive({type:'art',pid,tid:'a1',cover:''});
 assert.equal(requests().at(-1).tid,q(center).dataset.id);
 const selected=q(center).dataset.id;
 receive({type:'art',pid,tid:selected,cover:'data:image/jpeg;base64,BB'});
 assert(q(center+' .fx-cover').style.backgroundImage.includes('base64,BB'));
 click('.fx-up');click(center);settle();
 assert.equal(calls.filter(c=>c.action==='songs').length,1);
 assert.equal(q(center).dataset.id,selected);
 assert(q(center+' .fx-cover').style.backgroundImage.includes('base64,BB'));
 console.log('PASS • latest visible cover wins after rapid browsing, single in-flight read, cached list reopens immediately')
}
for(const m of [41,45]){
 const s=make(),{click,query:q,screen,fire,settle}=s;
 click('[data-mm="'+m+'"]');
 const dial=q('.fx-dial');
 dial.setPointerCapture=()=>{};dial.getBoundingClientRect=()=>({left:216,top:70,width:216,height:216});
 const original=q(center).dataset.id;
 const key=x=>{fire(screen,'keydown',{key:x});settle()};
 key('ArrowDown');const second=q(center).dataset.id;assert.notEqual(second,original);
 key('ArrowUp');assert.equal(q(center).dataset.id,original);
 fire(q('.fx-select'),'pointerdown',{clientX:266,clientY:178});
 fire(dial,'pointermove',{clientX:266,clientY:144});assert.equal(dial.style.getPropertyValue('--thumb'),'7.48px');
 fire(dial,'pointerup',{clientX:266,clientY:144});settle();
 assert.equal(q(center).dataset.id,second);assert(home(s));click('.fx-select');assert(!home(s));
 console.log('PASS • watch',m,'mm, right dial drag and direct open')
}
for(const m of [41,45]){
 const s=make(),{click,query:q,screen,fire,settle,rack}=s;
 click('[data-mm="'+m+'"]');
 for(const level of ['lists','songs']){
   const id=()=>q(center).dataset.id;
   const first=id();
   const swipe=(x,y)=>{
     fire(rack,'pointerdown');fire(rack,'pointermove',{clientX:560+x,clientY:165+y});
     fire(rack,'pointerup',{clientX:560+x,clientY:165+y});settle()
   };
   assert.match(rack.getAttribute('aria-label'),/^上下/);
   swipe(-125,0);assert.equal(id(),first);
   swipe(0,-125);assert.notEqual(id(),first);
   fire(screen,'keydown',{key:'ArrowUp'});settle();assert.equal(id(),first);
   if(level==='lists')click(center)
 }
 console.log('PASS • vertical-only watch decks',m,'mm, both shelves and keyboard')
}
{
 const s=make(),{click,query:q,fire,settle}=s;
 click('[data-mm="45"]');const crown=q('.fx-crown');
 crown.setPointerCapture=()=>{};
 const id=()=>q(center).dataset.id;
 const start=id();
 fire(crown,'pointerdown');fire(crown,'pointermove',{clientY:127});fire(crown,'pointerup',{clientY:127});settle();
 assert.notEqual(id(),start);assert(home(s));
 fire(crown,'wheel',{deltaY:-60});settle();assert.equal(id(),start);
 fire(crown,'pointerdown');fire(crown,'pointerup');settle();assert(!home(s));
 assert.equal(q(center).dataset.audio,'paused');
 console.log('PASS • simulated crown drag, scroll, tap and no incidental playback')
}
{
 const s=make(true,60,false,true),{click,fire,query:q,window,tick,calls,screen}=s;
 const receive=window.flowReceive,track={id:'t',name:'Item',cover:'data:image/png;base64,AA',seconds:183,bpm:120};
 const state={pid:'p',song:track,playing:false,elapsed:0};
 receive({type:'library',rows:[{id:'p',name:'List'}],now:state});
 click(center);receive({type:'songs',pid:'p',songs:[track]});
 const canvas=q('.fx-impact canvas'),kicks=[];
 Object.defineProperties(canvas,{clientWidth:{value:900},clientHeight:{value:550}});
 const gl={
  createShader(){return {}},createProgram(){return {}},getShaderParameter:()=>true,getProgramParameter:()=>true,
  getUniformLocation:(program,n)=>n,uniform1f:(name,value)=>{if(name==='kick')kicks.push(value)}
 };
 canvas.getContext=()=>new Proxy(gl,{get:(obj,k)=>obj[k]||(()=>{})});
 const press=()=>{fire(q(center),'pointerdown');fire(q(center),'pointerup')};
 const dj=()=>q('#xflight').classList.contains('in-impact');
 const frames=n=>{for(let i=0;i<n;i++)tick()};
 press();assert.equal(calls.filter(c=>c.action==='toggle').length,1);assert(dj());
 receive({type:'now',now:{...state,playing:true}});frames(8);assert(dj());
 assert.equal(calls.filter(c=>c.action==='toggle').length,1);
 assert(!calls.some(c=>c.action==='pulse'));
 assert(q('.fx-impact').classList.contains('image-dj'));
 assert(kicks.length>0);assert(!q('.fx-impact').classList.contains('has-lyrics'));
 click('.fx-particles');assert(!q('.fx-impact').classList.contains('image-dj'));
 click('.fx-particles');assert(q('.fx-impact').classList.contains('image-dj'));
 console.log('PASS • image particles draw before any lyrics, static fallback and re-enable');
 const scrub=q('.fx-dj-track input');
 scrub.value='500';scrub.oninput();scrub.onchange();assert.equal(calls.at(-1).action,'seek');
 assert.equal(calls.at(-1).seconds,91.5);assert(q('.fx-bar .fx-tempo'));
 const firstRequest=calls.findLast(c=>c.action==='lyrics');
 assert(!q('.fx-original').hidden);assert(q('.fx-lyrics-tools').hidden);
 receive({...firstRequest,type:'lyrics',text:'[00:01]First\n[00:04]Second'});
 assert(q('.fx-original').hidden);
 frames(70);assert(kicks.some(v=>v>.6));assert(kicks.every(v=>v>=0&&v<=1));
 click('.fx-meter');assert(!calls.some(c=>c.action==='pulse'));
 q('.fx-meter').onclick({isTrusted:true});assert.equal(calls.at(-1).enabled,true);
 receive({type:'meter',enabled:true});
 fire(screen,'keydown',{key:'Escape'});assert(!dj());assert.equal(calls.at(-1).enabled,false);
 press();frames(7);assert(dj());
 const req=calls.filter(c=>c.action==='lyrics').at(-1);
 assert(req);
 receive({type:'lyrics',serial:req.serial,tid:'other',text:'different'});
 assert(q('.fx-lines').hidden);
 receive({type:'lyrics',serial:req.serial,tid:'t',text:'[00:00.00]One\n[00:01.00]Two\n[00:02.00]Three'});
 assert.equal(q('.fx-lines [aria-current=true]').textContent,'One');
 receive({type:'now',now:{...state,playing:true,elapsed:1.4}});
 assert.equal(q('.fx-lines [aria-current=true]').textContent,'Two');
 scrub.value='15';scrub.oninput();assert.equal(q('.fx-lines [aria-current=true]').textContent,'Three');
 scrub.onpointercancel();assert.equal(q('.fx-lines [aria-current=true]').textContent,'Two');
 const count=calls.length;
 for(const mode of [1,2,3,0]){click('.fx-beat-style');assert.equal(q('.fx-impact').dataset.effect,String(mode))}
 assert.equal(calls.length,count);
 console.log('PASS • timed lyric selection, seek, stale results, four independent visual presets');
 const adjust=q('.fx-impact-gain input'),settings=q('.fx-tuning .fx-gain-input');
 adjust.value='0';adjust.oninput();frames(25);assert(kicks.slice(-8).every(k=>k===0));assert.equal(settings.value,'0');
 adjust.onchange();assert.equal(calls.at(-1).action,'strength');assert.equal(calls.at(-1).level,0);
 settings.value='100';settings.oninput();frames(12);assert.equal(adjust.value,'100');assert(kicks.slice(-12).some(k=>k>.6));
 settings.value='43';settings.oninput();frames(9);assert(kicks.slice(-8).every(k=>k<=.43));
 assert(!calls.some(x=>['volume','mute'].includes(x.action)));
 console.log('PASS • particle motion slider zero, full and intermediate values; volume untouched');
 receive({type:'now',now:state});assert(dj());s.settle();assert.equal(calls.filter(c=>c.action==='toggle').length,1);
 console.log('PASS • direct DJ entry and re-entry without replay, bounded tempo animation, optional meter, cleanup and pause')
}
{
 const s=make(false,60,false,false,true),{query:q,click,fire,settle,window}=s;
 const browse=q('.fx-browse'),dock=q('.fx-bar'),away=()=>q('#xflight').classList.contains('bar-away');
 browse.getBoundingClientRect=()=>({top:0,height:600});
 click(center);assert(!away());settle();assert(away());
 fire(browse,'pointermove',{clientY:552,pointerType:'mouse'});assert(!away());
 fire(dock,'pointerdown');fire(browse,'pointerleave');settle();assert(!away());
 fire(window,'pointerup');settle();assert(away());
 fire(dock,'focusin');assert(!away());
 click('[data-mm="45"]');fire(browse,'pointerleave');settle();assert(!away());
 console.log('PASS • desktop dock fades, returns near bottom or on focus, remains during drag and on watch')
}
{
 const {window,query:q,calls,click,clips,settle}=make(true,60,false,true);
 const song={id:'a',name:'Track',seconds:175};
 const now={song,pid:'p',elapsed:10,playing:true};
 const receive=window.flowReceive;
 const reply=(shuffle,orderTicket,values={})=>receive({type:'now',now:{...now,modes:{shuffle,...values}},orderTicket});
 receive({type:'library',rows:[{id:'p',name:'List'}],now});
 click(center);receive({type:'songs',pid:'p',songs:[song]});
 const pick=(target='.fx-order')=>{click(target);assert.equal(calls.at(-1).action,'shuffle');return calls.at(-1).ticket};
 click('.fx-sound');
 const first=pick();assert.equal(calls.at(-1).enabled,true);assert.equal(clips.length,0);
 click('.fx-order');assert.equal(calls.filter(x=>x.action==='shuffle').length,1);
 reply(false);reply(true,first+1);assert.equal(clips.length,0);
 reply(true,first);reply(true,first);assert.equal(clips.length,1);
 assert.equal(q('.fx-order').getAttribute('aria-pressed'),'true');
 assert.equal(q('.fx-mix').getAttribute('aria-pressed'),'true');
 reply(false,pick('.fx-mix'));assert.equal(clips.length,2);
 assert.deepEqual(clips.map(clip=>clip.length),[10800,4320]);
 for(const data of clips){
   const peak=Math.max(...data.map(Math.abs));
   assert(peak>.05&&peak<1);assert(Math.abs(data.at(-1))<.01)
 }
 reply(true);reply(false);reply(false,pick());assert.equal(clips.length,2);
 click('.fx-radio');reply(true,pick());click('.fx-radio');
 reply(false,pick(),{mute:true});reply(true,pick(),{mute:false});
 reply(false,pick(),{volume:0});reply(true,pick(),{volume:70});
 const timeout=pick();settle();reply(false,timeout);assert.equal(clips.length,2);
 assert(!calls.some(c=>['toggle','next','play','volume'].includes(c.action)));
 console.log('PASS • shuffle and sequential feedback, distinct clips, matching ack only, manual mute, timeout, no transport jumps')
}
{
 const {click,clips,query:q}=make(false,60,false,true);
 click(center);click('.fx-order');click('.fx-order');assert.equal(clips.length,2);
 assert.equal(q('.fx-order').getAttribute('aria-pressed'),'false');
 console.log('PASS • standalone preview plays both button sounds without native state')
}
for(const reduced of [false,true]){
 const {window,document,query:q,click,settle,fire,rack}=make(true,60,reduced,true);
 const durations=[],create=document.createElement.bind(document);
 document.createElement=(t,...rest)=>{
   const el=create(t,...rest);
   if(t==='div')el.animate=(_,options)=>{
     if(el.classList.contains('fx-afterglow'))durations.push(options.duration);
     return {cancel(){}}
   };
   return el
 };
 const songs=['a','b','c'].map(id=>({id,name:id,seconds:200,cover:'data:image/png;base64,'+id}));
 const state=(i,t=0)=>({song:songs[i],pid:'p',playing:true,elapsed:t});
 const receive=window.flowReceive,advance=(i,t)=>receive({type:'now',now:state(i,t)});
 receive({type:'library',rows:[{id:'p',name:'List'}],now:state(0,199)});
 click(center);receive({type:'songs',pid:'p',songs});settle();
 advance(1);settle();advance(1,1);
 assert.deepEqual(durations,reduced?[]:[6000]);
 advance(2);settle();assert.deepEqual(durations,reduced?[]:[6000,520]);
 assert.equal(document.querySelectorAll('.fx-afterglow').length,reduced?0:1);
 fire(rack,'pointerdown');assert(!q('.fx-afterglow'));fire(rack,'pointercancel');settle();
 click('.fx-open');advance(2,195);advance(0,.2);
 assert.equal(document.querySelectorAll('.cd-pass').length,reduced?0:2);
 if(!reduced)assert.equal(durations.at(-1),5800);
 click('.fx-up');assert(!q('.fx-afterglow'));assert(!q('.cd-pass'));
 console.log('PASS • confirmed song blend on natural end, short skip, clean interruption and DJ view, reduced motion '+reduced)
}
{
 const {window,click,calls,query:q,fire,screen,tick,settle}=make(true,60,false,true);
 const receive=window.flowReceive,songs=['a','b','c'].map(id=>({id,name:id,seconds:150}));
 const state=(i,elapsed,playing=true)=>({pid:'p',song:songs[i],playing,elapsed});
 const now=(...args)=>receive({type:'now',now:state(...args)});
 receive({type:'library',rows:[{id:'p',name:'List'}],now:state(0,0)});
 click(center);receive({type:'songs',pid:'p',songs});
 click(center);assert(inDJ(q));assert(!q('.fx-player'));
 assert(!calls.some(c=>['toggle','play'].includes(c.action)));
 const link=calls.findLast(c=>c.action==='lyrics');
 const lyrics=Array.from({length:30},(_,i)=>'[00:'+String(i*2).padStart(2,'0')+'.00]Cue '+i).join('\n');
 receive({...link,type:'lyrics',text:lyrics});
 const row=n=>'.fx-lines button[data-line="'+n+'"]';
 const line=()=>q('.fx-lines [aria-current=true]')?.textContent;
 assert.equal(line(),'Cue 0');
 const seek=q('.fx-dj-track input');
 for(let i=0;i<20;i++)tick();
 assert(Number(seek.value)>0,'playhead should advance between polls');
 fire(screen,'wheel',{deltaY:130});assert(!q('.fx-follow').hidden);
 assert.equal(q('.fx-lines button.peek').textContent,'Cue 3');
 assert(!calls.some(v=>v.action==='seek'));
 click(row(4));assert.equal(calls.at(-1).action,'seek');assert.equal(calls.at(-1).tid,'a');assert.equal(calls.at(-1).seconds,8);
 assert.equal(line(),'Cue 4');assert(q('.fx-follow').hidden);
 now(0,1);assert.equal(line(),'Cue 4','ignore a stale poll immediately after seeking');
 now(0,8.1);
 click('.fx-toggle');assert.equal(calls.at(-1).action,'toggle');now(0,8.25,false);
 assert(inDJ(q));assert.equal(line(),'Cue 4');assert.equal(q('.fx-toggle').getAttribute('aria-label'),'播放');
 const paused=seek.value;
 for(let i=0;i<40;i++)tick();
 assert.equal(seek.value,paused);
 fire(screen,'wheel',{deltaY:120});click('.fx-follow');assert.equal(line(),'Cue 4');
 click('.fx-toggle');now(0,8.3,true);assert.equal(q('.fx-toggle').getAttribute('aria-label'),'暂停');
 click('.fx-skip');assert.equal(calls.at(-1).action,'next');now(1,0);
 assert.equal(q('.fx-impact strong').textContent,'b');assert(q('.fx-lines').hidden);
 receive({...link,type:'lyrics',text:lyrics});assert(q('.fx-lines').hidden);
 click('.fx-apple-lyrics');assert.equal(calls.at(-1).action,'openMusic');
 click('.fx-dj-prev');assert.equal(calls.at(-1).action,'previous');now(0,0);
 assert(inDJ(q));assert.equal(q('.fx-impact strong').textContent,'a');
 click('.fx-up');settle();assert(!inDJ(q));assert(!home({query:q}));
 assert(q('.fx-action-note').hidden);
 assert.deepEqual(calls.map(c=>c.action).filter(a=>['toggle','next','previous','play'].includes(a)),['toggle','toggle','next','previous']);
 console.log('PASS • DJ pause and resume, exact transport sequence, continuous playhead, click-to-seek, scroll, stale polls and native lyrics fallback')
}
{
 const {click,window,query:q,fire,screen,settle,calls}=make(true,60,true);
 const receive=window.flowReceive,song={id:'r',name:'Track',seconds:60};
 receive({type:'library',rows:[{id:'p',name:'List'}],now:{song,pid:'p',elapsed:1,playing:true}});
 click('[data-mm="41"]');click(center);receive({type:'songs',pid:'p',songs:[song]});click(center);
 const req=calls.findLast(c=>c.action==='lyrics');
 receive({...req,type:'lyrics',text:'[00:00]First\n[00:10]Second\n[00:20]Third'});
 assert(inDJ(q));assert(!q('.fx-lines').hidden);
 fire(q('.fx-crown'),'wheel',{deltaY:60});
 assert.equal(q('.fx-lines .peek').textContent,'Second');
 assert(!calls.some(c=>c.action==='seek'));
 settle();assert(q('.fx-follow').hidden);
 click('.fx-lines [data-line="1"]');assert.equal(calls.at(-1).seconds,10);
 fire(screen,'keydown',{key:'Escape'});assert(!inDJ(q));assert(!q('.fx-player'));
 console.log('PASS • reduced motion still provides interactive lyrics and watch crown reading without skipping tracks')
}
{
 const {window,click,query:q,calls}=make(true);
 const receive=window.flowReceive;
 const songs=['a','b','c'].map(id=>({id,name:id,artist:'Demo',seconds:60}));
 const state=i=>({song:songs[i],pid:'p',elapsed:59,playing:true});
 const empty=()=>receive({type:'now',now:{song:null,playing:false,elapsed:0,pid:''}});
 receive({type:'library',rows:[{id:'p',name:'List'}],now:state(1)});
 click(center);receive({type:'songs',pid:'p',songs});click(center);
 const start=calls.length;
 empty();empty();assert(inDJ(q));assert.equal(calls.length,start);
 assert.equal(q('.fx-impact strong').textContent,'b');assert(q('.fx-dj-track input').disabled);
 receive({type:'now',now:state(2)});assert.equal(q('.fx-impact strong').textContent,'c');
 assert(!q('.fx-dj-track input').disabled);
 for(const [selector,idx] of [['.fx-toggle',2],['.fx-skip',0],['.fx-dj-prev',2]]){
   empty();click(selector);
   assert.equal(calls.at(-1).action,'play');assert.equal(calls.at(-1).tid,songs[idx].id);
   receive({type:'now',now:state(idx)});assert(inDJ(q))
 }
 console.log('PASS • empty Music queue preserves lyrics during track gaps and only restarts on explicit transport input')
}
{
 const {window,query:q,calls,click}=make(true,60,true);
 const receive=window.flowReceive;
 const songs=['a','b','c'].map(id=>({id,name:id,artist:'Demo',seconds:100}));
 const now=i=>({song:songs[i],pid:'p',elapsed:34,playing:true});
 receive({type:'library',rows:[{id:'p',name:'List'}],now:now(0)});
 click(center);receive({type:'songs',pid:'p',songs});
 const toggle='.fx-lyric-toggle',label=()=>q(toggle).getAttribute('aria-label');
 assert.equal(label(),'显示歌词');click(toggle);assert(inDJ(q));assert.equal(label(),'收起歌词选项');
 const req=calls.findLast(c=>c.action==='lyrics');
 receive({...req,type:'lyrics',text:'[00:00]First\n[00:20]Second\n[00:40]Third'});
 assert.equal(q('.fx-lines [aria-current=true]').textContent,'Second');assert.equal(label(),'隐藏歌词');
 const count=calls.length;
 click(toggle);assert.equal(label(),'显示歌词');assert(q('.fx-lines').hidden);assert(q('.fx-lyrics-tools').hidden);
 receive({...req,type:'lyrics',text:'[00:00]Wrong'});assert(q('.fx-lines').hidden);
 click(toggle);assert.equal(q('.fx-lines [aria-current=true]').textContent,'Second');assert.equal(calls.length,count);
 click(toggle);receive({type:'now',now:now(1)});assert(inDJ(q));assert(q('.fx-lines').hidden);
 assert(!calls.some(c=>c.action==='lyrics'&&c.tid==='b'));
 click(toggle);assert.equal(calls.at(-1).action,'lyrics');assert.equal(calls.at(-1).tid,'b');
 assert(!calls.some(c=>['toggle','play','pause','seek'].includes(c.action)));
 console.log('PASS • lyric bubble, no transport side effects, persistent choice through next track, ignore stale text');
 click('.fx-auto');assert.equal(calls.at(-1).action,'continuation');assert.equal(calls.at(-1).enabled,false);
 click('.fx-auto');assert.equal(calls.at(-1).enabled,true);
 click('.fx-folder');assert.equal(calls.at(-1).action,'chooseFolder');
 receive({type:'folder',enabled:true});assert(!q('.fx-forget-folder').hidden);
 assert.equal(calls.at(-1).action,'lyrics');
 click('.fx-forget-folder');assert.equal(calls.at(-1).action,'forgetFolder');
 receive({type:'folder',enabled:false});assert(q('.fx-forget-folder').hidden);
 console.log('PASS • playlist fallback switch and one-time local folder controls');
}
{
 const code=fs.readFileSync('handwriting.js','utf8').split('const handwriting=')[0];
 const {titleParts,traceInk}=new Function(code+';return {titleParts,traceInk}')();
 assert.deepEqual(titleParts('Example (Sample Edit)'),['Example','(Sample Edit)']);
 assert.deepEqual(titleParts('Left'),['Left']);
 const data=new Uint8Array(12*12*4);
 for(let x=2;x<10;x++)for(let y=4;y<7;y++)data[(x+12*y)*4+3]=255;
 const {field,total}=traceInk({data,width:12,height:12},true);
 assert(total>1&&field[5*12+2]<field[5*12+9]);
 console.log('PASS • handwritten title grouping and pen progression without a network or font download');
}
{
 const {window,query:q,click,calls}=make(true,60,true);
 const receive=window.flowReceive;
 const songs=Array.from({length:20},(_,i)=>({id:'s'+i,name:'Example '+i,artist:'Demo',seconds:100}));
 const state=i=>({song:songs[i],pid:'generic',playing:true,elapsed:50});
 receive({type:'library',rows:[{id:'p',name:'List'}],now:state(5)});
 click(center);receive({type:'songs',pid:'p',songs});
 click('.fx-visual');
 assert.equal(q('.fx-listname span').textContent,'06 / 20');
 receive({type:'now',now:{...state(15),pid:'p'}});
 assert.equal(q('.fx-listname span').textContent,'16 / 20');
 assert(!calls.some(c=>['toggle','play','pause','seek'].includes(c.action)));
 console.log('PASS • rejoin by known song ID, correct DJ counter and follow a shuffled skip without touching Music');
}
{
 const {window,query:q,click,calls}=make(true,60,true);
 const receive=window.flowReceive,songs=['a','b'].map(id=>({id,name:id,artist:'Demo',seconds:60}));
 const now={song:songs[0],playing:true,pid:'p',elapsed:59.8,modes:{shuffle:true}};
 receive({type:'library',rows:[{id:'p',name:'List'}],now});click(center);
 receive({type:'songs',pid:'p',songs});click('.fx-visual');
 const count=calls.length;
 for(let n=0;n<3;n++)receive({type:'now',now:{song:null,pid:'',playing:false,elapsed:0,boundary:true,modes:{shuffle:false}}});
 assert.equal(calls.length,count);assert.equal(q('.fx-toggle').getAttribute('aria-label'),'暂停');
 assert.equal(q('.fx-order').getAttribute('aria-pressed'),'true');
 assert.equal(q('.fx-impact strong').textContent,'a');
 assert.match(q('.fx-dj-track input').getAttribute('aria-valuetext'),/0:59/);
 receive({type:'now',now:{...now,elapsed:0,song:songs[1]}});
 assert.equal(q('.fx-impact strong').textContent,'b');
 assert.equal(q('.fx-listname span').textContent,'02 / 02');
 console.log('PASS • zeroed native boundary frames keep current song, time and shuffle until confirmed successor');
}
{
 const {window,query:q,click,calls,screen,fire}=make(true,60,true);
 const receive=window.flowReceive,songs=['a','b'].map(id=>({id,name:id,artist:'Demo',seconds:60}));
 const state=i=>({song:songs[i],playing:true,pid:'p',elapsed:6});
 receive({type:'library',rows:[{id:'p',name:'List'}],now:state(0)});click(center);
 receive({type:'songs',pid:'p',songs});click('.fx-visual');
 const req=calls.findLast(c=>c.action==='lyrics');
 assert(q('.fx-layout').hidden);
 fire(q('.fx-browse'),'pointerdown');fire(q('.fx-browse'),'pointerup',{clientX:120});
 assert(!calls.some(c=>c.action==='next'));
 receive({...req,type:'lyrics',text:'[00:00]First\n[00:05]Second\n[00:10]Third\n[00:15]Fourth'});
 assert(!q('.fx-layout').hidden);assert(q('#xflight').classList.contains('is-cinema'));
 fire(screen,'wheel',{deltaX:120});for(let i=0;i<8;i++)fire(screen,'wheel',{deltaX:110});
 const peek=()=>q('.fx-lines .peek')?.textContent;
 assert.equal(peek(),'Third');assert.equal(q('.fx-lines [aria-current=true]').textContent,'Second');
 const area=q('.fx-browse');fire(area,'pointerdown');fire(area,'pointerup',{clientX:655});
 assert.equal(peek(),'Second');
 fire(q('.fx-dj-track input'),'pointerdown');fire(area,'pointerup',{clientX:110});
 assert.equal(peek(),'Second');
 fire(screen,'keydown',{key:'ArrowRight'});assert.equal(peek(),'Third');
 assert(!calls.some(c=>['play','seek','previous','next'].includes(c.action)));
 click('.fx-layout');assert(!q('#xflight').classList.contains('is-cinema'));assert.equal(calls.at(-1).split,true);
 assert(q('.fx-follow').hidden);click('.fx-layout');assert.equal(calls.at(-1).split,false);
 assert(q('#xflight').classList.contains('is-cinema'));
 receive({type:'now',now:state(1)});assert(q('.fx-layout').hidden);assert(!peek());
 receive({...req,type:'lyrics',text:'[00:00]Stale\n[00:05]Ignored'});assert(q('.fx-lines').hidden);
 console.log('PASS • one lyric per horizontal gesture, keyboard, slider isolation, layout switch and stale response guard');
}
{
 const {window,query:q,click,calls,settle}=make(true,60,true);
 const receive=window.flowReceive,songs=['a','b','c'].map(id=>({id,name:id,artist:'Demo',seconds:80}));
 const empty={song:null,pid:'',elapsed:0,playing:false};
 receive({type:'library',rows:[{id:'p',name:'List'}],now:empty});
 click(center);receive({type:'songs',pid:'p',songs});settle();
 click('.fx-skip');assert.equal(calls.at(-1).action,'play');assert.equal(calls.at(-1).tid,'b');
 receive({type:'now',now:{song:songs[1],playing:true,pid:'p',elapsed:12}});click('.fx-up');
 receive({type:'now',now:empty});assert.equal(q('.fx-txt strong').textContent,'b');
 click('.fx-skip');assert.equal(calls.at(-1).tid,'c');
 console.log('PASS • empty native queue skips from selection and keeps last ID after losing Music on the shelf');
}
{
 const {window,query:q,click,calls}=make(true,60,true);
 const receive=window.flowReceive;
 const song={id:'r',name:'Track',seconds:65};
 receive({type:'library',rows:[{id:'p',name:'List'}],level:0,now:{song,pid:'p',elapsed:4,playing:true}});
 assert.equal(q('.fx-impact-gain output').textContent,'0%');
 click(center);receive({type:'songs',pid:'p',songs:[song]});click('.fx-lyric-toggle');
 const request=calls.findLast(e=>e.action==='lyrics');
 for(const text of ['Plain text\nNo timing','[00:00]Only one','[00:01]One\n[00:01]Duplicate','[05:00]A\n[07:00]B']){
   receive({...request,type:'lyrics',text});
   assert(q('.fx-lines').hidden);assert(!q('.fx-apple-lyrics').hidden);assert(!q('.fx-pick-lyrics').hidden)
 }
 receive({...request,type:'lyrics',text:'[00:00]One\n[00:07]Two'});
 assert(!q('.fx-lines').hidden);assert.equal(q('.fx-lines [aria-current=true]').textContent,'One');
 receive({...request,type:'lyrics',local:true,text:'Still no time'});
 assert.equal(q('.fx-lines [aria-current=true]').textContent,'One');
 console.log('PASS • keep actual timecodes only, reject incomplete and out-of-range imports, restore saved zero intensity');
}
{
 const {window,query:q,click,calls,fire,screen}=make(true,60,true);
 const receive=window.flowReceive;
 const songs=['x','y'].map(id=>({id,name:id,artist:'Credit '+id,seconds:60,cover:'data:image/jpeg;base64,'+id}));
 const now=i=>({song:songs[i],pid:'demo',elapsed:6,playing:true});
 receive({type:'library',rows:[{id:'demo',name:'Demo'}],now:now(0)});
 click(center);receive({type:'songs',pid:'demo',songs});click('.fx-visual');
 const empty=()=>receive({...calls.findLast(c=>c.action==='lyrics'),type:'lyrics',text:''});
 const tools=q('.fx-lyrics-tools'),cover=q('.fx-original'),art=q('.fx-original-art');
 empty();assert(tools.hidden&&!cover.hidden);assert.equal(art._flowTile,songs[0].cover);
 assert(q('.fx-ink').hidden);assert.equal(q('.fx-original small').textContent,songs[0].artist);
 fire(screen,'wheel',{deltaX:210});assert(tools.hidden);
 click('.fx-lyric-toggle');assert(!tools.hidden&&!q('.fx-apple-lyrics').hidden);
 fire(screen,'keydown',{key:'Escape'});assert(tools.hidden&&inDJ(q));
 receive({type:'now',now:now(1)});empty();
 assert(tools.hidden&&!cover.hidden);assert.equal(art._flowTile,songs[1].cover);
 assert.equal(q('.fx-original small').textContent,songs[1].artist);
 receive({...calls.findLast(c=>c.action==='lyrics'),type:'lyrics',text:'[00:00]One\n[00:10]Two'});
 assert(cover.hidden);click('.fx-lyric-toggle');assert(!cover.hidden&&tools.hidden);
 assert(!calls.some(c=>['seek','play','toggle','previous','next'].includes(c.action)));
 console.log('PASS • intact per-track art, no duplicate handwriting, quiet unavailable state, explicit lyric popover and Escape');
}
{
 const {window,query:q,click,calls}=make(true,60,true);
 const receive=window.flowReceive,songs=['alpha','beta'].map(id=>({id,name:id,artist:'Demo',seconds:75}));
 const now=i=>({song:songs[i],pid:'p',elapsed:15,playing:true});
 receive({type:'library',rows:[{id:'p',name:'List'}],now:now(0)});
 assert.equal(q('.fx-online').getAttribute('aria-checked'),'false');
 click('.fx-online');assert.equal(calls.at(-1).action,'onlineLyrics');
 receive({type:'onlineLyrics',enabled:true});
 assert.equal(q('.fx-online').getAttribute('aria-checked'),'true');
 assert(!calls.some(c=>c.action==='lyrics'));
 click(center);receive({type:'songs',pid:'p',songs});click('.fx-visual');
 const first=calls.findLast(c=>c.action==='lyrics');
 receive({type:'now',now:now(1)});
 const second=calls.findLast(c=>c.action==='lyrics');
 assert(first&&second&&first.tid!==second.tid&&calls.some(c=>c.action==='cancelLyrics'));
 const text='[00:01]Cue A\n[00:14]Cue B\n[00:30]Cue C';
 receive({...first,type:'lyrics',online:'match',text});
 assert(q('.fx-lines').hidden);
 receive({...second,type:'lyrics',online:'match',text});
 assert.equal(q('.fx-lines [aria-current=true]').textContent,'Cue B');
 assert.equal(q('.fx-lyric-note').textContent,'LRCLIB');
 receive({type:'onlineLyrics',enabled:false});
 receive({...second,type:'lyrics',online:'match',text});
 assert(q('.fx-lines').hidden);
 assert(!calls.some(c=>['play','toggle','seek'].includes(c.action)));
 console.log('PASS • opt-in only, DJ-only lookup, stale online replies, disable and playhead alignment');
}
{
 const {window,click,calls}=make(true,60,true);
 const receive=window.flowReceive;
 receive({type:'library',rows:[{id:'p',name:'Demo'}],now:{song:null,pid:'',elapsed:0,playing:false}});
 click(center);receive({type:'songs',pid:'p',songs:[{id:'a',name:'A',artist:'Demo',seconds:80}]});
 click('.fx-visual');
 assert(!calls.some(c=>['play','toggle','seek','lyrics'].includes(c.action)));
 console.log('PASS • DJ button with an empty queue starts neither playback nor lyrics requests');
}
{
 const s=make(),{query:q,click}=s;
 click(center);s.settle();
 assert(q('#xflight').classList.contains('vinyl'));
 const original=q(center).style.transform;
 click('.fx-vinyl');
 assert.notEqual(q(center).style.transform,original);
 click('.fx-vinyl');assert.equal(q(center).style.transform,original);
 assert(q('.fx-mine').disabled);
 assert.equal(s.calls.length,0);
 console.log('PASS • reversible vinyl wall, WebGL fallback, no audio commands')
}
