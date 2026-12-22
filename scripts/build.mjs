// The static site defers each module. The portable build carries identical
// compressed data in inert script elements that can be read without a server.
import {readFileSync,writeFileSync,mkdirSync,cpSync,rmSync,readdirSync} from 'node:fs'
import {resolve,dirname} from 'node:path'
import {fileURLToPath} from 'node:url'
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..')
const app=resolve(root,'app')
const read=name=>readFileSync(resolve(app,name),'utf8')
if(process.argv[2]==='--standalone'){
  const out=resolve(process.argv[3]||'release/Selah-KJV.html')
  const scripts=[]
  const font=readFileSync(resolve(app,'mono.woff')).toString('base64')
  const css=(read('terminal.css')+'\n'+read('breaks.css')).replace('mono.woff','data:font/woff;base64,'+font)
  let html=read('index.html').replace(/<script defer src="([^"]+)"><\/script>/g,(_,name)=>{scripts.push(name);return ''})
    .replace('<link rel="stylesheet" href="breaks.css">','')
    .replace('<link rel="stylesheet" href="terminal.css">',()=>'<style>'+css+'\n/* '+read('OFL.txt')+' */</style>')
  const legal=[read('bible-tui-LICENSE.txt'),read('voice-licenses.txt'),read('NOTICES.txt'),read('OFL.txt'),readFileSync(resolve(root,'SOURCES.txt'),'utf8')]
    .join('\n\n').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
  html=html.replace(/<pre id="legalText">[\s\S]*?<\/pre>/,()=>'<pre id="legalText">'+legal+'</pre>')
  const data=readdirSync(resolve(app,'data')).sort().map(f=>{
    const [,id,bytes]=read('data/'+f).match(/^globalThis\.SelahChunks\["([\w-]+)"\]="([A-Za-z0-9+/=]+)";\s*$/)
    return '<script type="application/octet-stream" id="data-'+id+'">'+bytes+'</script>'
  }).join('\n')
  const code=scripts.map(name=>'<script>\n'+read(name).replaceAll('</script','<\\/script')+'\n</script>').join('\n')
  html=html.replace('</body>',()=>data+'\n'+code+'\n</body>')
  mkdirSync(dirname(out),{recursive:true})
  writeFileSync(out,html)
  console.log(out)
}else{
  const out=resolve(root,'dist')
  rmSync(out,{recursive:true,force:true})
  cpSync(app,out,{recursive:true})
  console.log('Built static site in dist/')
}
