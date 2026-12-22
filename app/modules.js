// Classic scripts also load on file://, so a project folder can be opened
// directly. A single-file copy supplies these same bytes in inert elements.
;(()=>{
  const pending=new Map()
  globalThis.SelahChunks=Object.create(null)
  async function unpack(id){
    if(!globalThis.DecompressionStream)throw Error('Use a current browser with gzip support.')
    if(![...VERSIONS,...AUTHORS].some(m=>m.id===id))throw Error('Unknown module.')
    let encoded=document.getElementById('data-'+id)?.textContent
    if(!encoded){
      await new Promise((resolve,reject)=>{
        const tag=document.createElement('script')
        tag.src='data/'+id+'.js'
        tag.onload=()=>{tag.remove();resolve()}
        tag.onerror=()=>{tag.remove();reject(Error('Could not open '+id+'. Check your connection or project files.'))}
        document.head.append(tag)
      })
      encoded=SelahChunks[id]
      delete SelahChunks[id]
    }
    const bytes=atob(encoded), binary=new Uint8Array(bytes.length)
    for(let i=0;i<binary.length;i++)binary[i]=bytes.charCodeAt(i)
    const decoded=new Blob([binary]).stream().pipeThrough(new DecompressionStream('gzip'))
    return new Response(decoded).json()
  }
  // Keep at most three recently used decoded modules in addition to the
  // references held by the current reading panes.
  const recent=new Map()
  Selah.module=id=>{
    if(recent.has(id)){
      const value=recent.get(id)
      recent.delete(id);recent.set(id,value)
      return Promise.resolve(value)
    }
    if(!pending.has(id)){
      pending.set(id,unpack(id).then(value=>{
        recent.set(id,value)
        if(recent.size>3)recent.delete(recent.keys().next().value)
        return value
      }).finally(()=>pending.delete(id)))
    }
    return pending.get(id)
  }
})()
