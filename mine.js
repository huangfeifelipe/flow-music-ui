// Flow × MineRadio. Adapt the GPL renderer to an isolated, transparent WKWebView layer.
function mineLayer(host){
 const THREE=globalThis.THREE,fx={performanceQuality:'balanced'};
 const normalizePerformanceQuality=x=>x,isDeepBackgroundMode=()=>false;
 const uniforms={uTime:{value:0}};
 /*RENDERER*/
 /*SHADER*/
 const el=renderer.domElement;
 el.setAttribute('aria-hidden','true');
 el.addEventListener('webglcontextlost',()=>host.hidden=true);
 el.addEventListener('webglcontextrestored',()=>host.hidden=false);
 camera.position.z=4;
 const geometry=new THREE.BufferGeometry(),count=12500,positions=new Float32Array(3*count);
 for(let i=0;i<count;i++){
   positions[3*i]=Math.random()*2-1;
   positions[3*i+1]=(Math.random()+Math.random()+Math.random()-1.5);
   positions[3*i+2]=Math.random();
 }
 geometry.setAttribute('position',new THREE.BufferAttribute(positions,3));
 const ink=new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
 uniforms:{t:uniforms.uTime,b:{value:0},aspect:{value:1},mode:{value:0},tint:{value:new THREE.Color('#79e3ff')}},
 vertexShader:`uniform float t,b,aspect,mode;
 varying float light;
 void main(){
 float x=position.x,z=position.z, s=position.y;
 float u=x*4.+t*.49+z*.95;
 float y=.32*sin(u)+.17*sin(x*(7.+mode)+z*2.-t*.71)+s*(.18+.12*cos(u)+b*.29);
 y+=.09*sin(11.*x-t+z)*mode*.32;
 vec3 p=vec3(x*aspect*1.96,y*(1.+b*.53)-.12,z*.5);
 gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
 gl_PointSize=1.05+z*z*1.7+b*1.25;
 light=(.16+.60*z)*(1.-smoothstep(.35,1.42,abs(s)));
 }`,fragmentShader:`uniform vec3 tint;varying float light;
 void main(){float a=1.-smoothstep(.1,.5,length(gl_PointCoord-.5));gl_FragColor=vec4(mix(tint,vec3(1.),light*.52),a*light*.8);}`});
 const points=new THREE.Points(geometry,ink);points.frustumCulled=false;scene.add(points);
 const mask=document.createElement('canvas');mask.width=1024;mask.height=256;
 const ctx=mask.getContext('2d');ctx.strokeStyle='white';
 for(let j=0;j<14;j++){
  ctx.beginPath(); for(let x=0;x<=1024;x+=2)ctx.lineTo(x,124+Math.sin(x*.006+j*.06)*58+Math.sin(x*.012-j*.04)*20+j*2);
  ctx.stroke()
 }
 const map=new THREE.CanvasTexture(mask),color=s=>new THREE.Color(s);
 const mat=makeLyricShaderMaterial({texture:map,textMin:0,textMax:1},{},{sweep:.72,shimmer:.28},{feather:.1,baseColor:color('#72859d'),hiColor:color('#ddfaff'),glowColor:color('#8deaff'),solarColor:color('#fff4d2')});
 mat.uniforms.uOpacity.value=.28;
 const veil=new THREE.Mesh(new THREE.PlaneGeometry(1,1),mat);scene.add(veil);
 let w=0,h=0,stamp=-Infinity,tone='',target=color('#79e3ff');
 return {draw(ts,time,pulse,mode,shade){
  if(ts-stamp<1000/50)return;stamp=ts;
  if(w!==host.clientWidth||h!==host.clientHeight){
   w=host.clientWidth;h=host.clientHeight;if(!w||!h)return;
   renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();
   ink.uniforms.aspect.value=w/h;veil.scale.set(3.5*w/h,1.36,1)
  }
  if(shade!==tone){tone=shade;target.set(/^#[0-9a-f]{6}$/i.test(tone)?tone:'#79e3ff').lerp(color('#b9eaff'),.32)}
  ink.uniforms.tint.value.lerp(target,.06);ink.uniforms.mode.value=mode;
  uniforms.uTime.value=time;ink.uniforms.b.value=pulse;
  mat.uniforms.uProgress.value=.5+.5*Math.sin(time*.65);mat.uniforms.uSolar.value=pulse;
  veil.rotation.z=.08*Math.sin(time*.36);veil.position.y=.14*Math.cos(time*.57);
  renderer.render(scene,camera)
 },dispose(){geometry.dispose();ink.dispose();veil.geometry.dispose();mat.dispose();map.dispose();renderer.dispose();renderer.forceContextLoss();el.remove()}}
}
