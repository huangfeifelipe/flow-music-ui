const fs=require('node:fs'),get=file=>fs.readFileSync(file,'utf8')
const folder='build/'
fs.mkdirSync(folder,{recursive:true})
const markup=get('layout.html').replace('45 mm</button>','45 mm</button>'+get('settings.html'))
const css=get('style.css')+get('sleeve.css')+get('fan.css')+get('surface.css')+get('glass.css')+get('impact.css')+get('mine.css')
function bundle(native){
  const csp="default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'"
  const app=get('app.js').replace('/*SAMPLE*/[]',()=>native?'[]':JSON.stringify(require('./sample.cjs'))).replace('/*NATIVE*/',()=>native?get('music.js'):'').replace('/*FRAME*/',()=>get('frame.js')).replace('/*WHEEL*/',()=>get('wheel.js'))
  const mine=get('mine.js').replace('/*RENDERER*/',()=>get('renderer.js').replace("document.getElementById('canvas-container').appendChild(renderer.domElement);","host.append(renderer.domElement);renderer.domElement.tabIndex=-1;")).replace('/*SHADER*/',()=>get('shiny.js'))
  const script="if(typeof WebGL2RenderingContext!=='undefined'){"+get('node_modules/three/build/three.min.js')+"}\n;"+mine+"\n"+get('vinyl.js')+"\n"+app.replace('/*DRIFT*/',()=>get('drift.js')).replace('/*LYRICS*/',()=>get('handwriting.js')+'\n'+get('lyrics.js')).replace('/*SHELFBAR*/',()=>get('shelfbar.js')).replace('/*IMPACT*/',()=>get('impact.js')).replace('/*DETENT*/',()=>get('detent.js'))
  new Function(script)
  return ['<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="referrer" content="no-referrer">',
  '<meta http-equiv="Content-Security-Policy" content="'+csp+'">','<title>Flow · 唱片架</title><style>body{display:grid;justify-items:center;align-content:center;margin:0;min-height:100svh;background:#060708}#xflight.flow-shell{width:min(100%,170svh);border-radius:0}button{cursor:pointer}button:disabled{cursor:default}',css,'</style></head><body>',markup,'<script>',script,'</script></body></html>'].join('\n')
}
fs.writeFileSync(folder+'index.html',bundle(false))
fs.writeFileSync('native.html',bundle(true))
