const fs=require('node:fs/promises')
const {createWriteStream}=require('node:fs')
const path=require('node:path')
const {createHash,randomUUID}=require('node:crypto')
const {Readable,Transform}=require('node:stream')
const {pipeline}=require('node:stream/promises')
const {spawn}=require('node:child_process')
const yauzl=require('yauzl')
const {validateManifest,safeEntry}=require('./manifest.cjs')

const CATALOG='https://raw.githubusercontent.com/ItsZuro/Simulacion_Simulacro_Launcher/main/release-manifest.json'
const MAX_EXPANDED=50*1024**3
const modes=['pc','vr']
const validMode=m=>{if(!modes.includes(m))throw new Error('Modalidad inválida');return m}
const versionCompare=(a,b)=>{const x=a.split('.').map(Number),y=b.split('.').map(Number);for(let i=0;i<3;i++)if(x[i]!==y[i])return x[i]-y[i];return 0}

async function readJson(file){return JSON.parse(await fs.readFile(file,'utf8'))}
async function exists(file){try{await fs.access(file);return true}catch{return false}}
async function checkUnity(dir,exe){
  if(typeof exe!=='string'||!/^[-a-zA-Z0-9 _.]+\.exe$/i.test(exe)||exe.includes('..'))throw new Error('Ejecutable inválido')
  const root=await fs.realpath(dir)
  for(const [name,kind] of [[exe,'file'],['UnityPlayer.dll','file'],[exe.slice(0,-4)+'_Data','dir']]){
    const file=path.join(root,name),info=await fs.lstat(file)
    if(info.isSymbolicLink()||(kind==='file'?!info.isFile():!info.isDirectory()))throw new Error('Compilación Unity incompleta')
  }
  return path.join(root,exe)
}
async function responseFor(url,signal){
  for(let n=0;n<6;n++){
    const parsed=new URL(url)
    if(parsed.protocol!=='https:'||parsed.port||parsed.username||parsed.password||!['github.com','release-assets.githubusercontent.com','objects.githubusercontent.com'].includes(parsed.hostname))throw new Error('Redirección de descarga no autorizada')
    const res=await fetch(parsed,{redirect:'manual',signal,headers:{'Accept-Encoding':'identity'}})
    if([301,302,303,307,308].includes(res.status)){const next=res.headers.get('location');await res.body?.cancel();if(!next)throw new Error('Redirección incompleta');url=new URL(next,parsed).href;continue}
    if(!res.ok||!res.body)throw new Error('Descarga no disponible (HTTP '+res.status+')')
    return res
  }
  throw new Error('Demasiadas redirecciones')
}
async function download(release,target,signal,report){
  const res=await responseFor(release.url,signal)
  const digest=createHash('sha256');let bytes=0,last=0
  const counter=new Transform({transform(chunk,_encoding,cb){
    bytes+=chunk.length
    if(bytes>release.bytes)return cb(new Error('Tamaño de descarga excedido'))
    digest.update(chunk)
    if(Date.now()-last>150){last=Date.now();report({phase:'download',done:bytes,total:release.bytes})}
    cb(null,chunk)
  }})
  await pipeline(Readable.fromWeb(res.body),counter,createWriteStream(target,{flags:'wx'}),{signal})
  if(bytes!==release.bytes||digest.digest('hex')!==release.sha256)throw new Error('El paquete no coincide con su SHA-256 o tamaño')
  report({phase:'download',done:bytes,total:release.bytes})
}
async function extract(zip,target,signal,report){
  const archive=await new Promise((resolve,reject)=>yauzl.open(zip,{lazyEntries:true,autoClose:false,decodeStrings:true,validateEntrySizes:true,strictFileNames:true},(err,z)=>err?reject(err):resolve(z)))
  let count=0,total=0
  const seen=new Set()
  try{
    await new Promise((resolve,reject)=>{
      // Let a running pipeline settle before deleting staging files.
      const fail=reject,end=()=>signal.aborted?reject(new Error('Instalación cancelada')):resolve()
      archive.on('error',fail);archive.on('end',end)
      archive.on('entry',entry=>{
        void (async()=>{
          signal.throwIfAborted()
          if(++count>100000)throw new Error('Demasiados archivos')
          const name=safeEntry(entry.fileName),key=name.toLowerCase()
          if(seen.has(key)||key==='cebe-install.json')throw new Error('Ruta duplicada o reservada')
          seen.add(key)
          const type=(entry.externalFileAttributes>>>16)&0o170000
          if(type&&type!==0o100000&&type!==0o040000)throw new Error('Enlace o archivo especial no permitido')
          total+=entry.uncompressedSize
          if(total>MAX_EXPANDED)throw new Error('Tamaño descomprimido excedido')
          const output=path.resolve(target,...name.split('/'))
          if(!output.startsWith(path.resolve(target)+path.sep))throw new Error('Ruta ZIP insegura')
          if(entry.fileName.endsWith('/'))await fs.mkdir(output,{recursive:true})
          else{
            await fs.mkdir(path.dirname(output),{recursive:true})
            const stream=await new Promise((res,rej)=>archive.openReadStream(entry,(err,s)=>err?rej(err):res(s)))
            await pipeline(stream,createWriteStream(output,{flags:'wx'}),{signal})
          }
          if(count%10===0)report({phase:'extract',done:count,total:archive.entryCount})
          archive.readEntry()
        })().catch(fail)
      })
      if(signal.aborted)reject(new Error('Instalación cancelada'));else archive.readEntry()
    })
  }finally{archive.close()}
}
function createLibrary(root,report,devMode=false){
  let catalog={pc:null,vr:null},active=null,child=null,local=null,launching=null
  async function installed(mode){
    const dir=path.join(root,validMode(mode))
    try{const data=await readJson(path.join(dir,'cebe-install.json'));if(data.authProtocol!==1||!/^\d{1,5}\.\d{1,5}\.\d{1,5}$/.test(data.version))return null;await checkUnity(dir,data.executable);return {version:data.version,executable:data.executable}}catch{return null}
  }
  async function state(){
    return {items:await Promise.all(modes.map(async mode=>{
      const current=await installed(mode),release=catalog[mode]
      return {mode,installed:current?.version??null,available:release?.version??null,bytes:release?.bytes??null,update:!!(current&&release&&versionCompare(release.version,current.version)>0)}
    })),busy:active?.mode??launching??null,running:child?.mode??null,devLocal:devMode?local?.exe??null:null,devMode}
  }
  async function refresh(){
    const response=await fetch(CATALOG,{redirect:'error',signal:AbortSignal.timeout(15000),cache:'no-store'})
    if(response.status===404){catalog={pc:null,vr:null};return state()}
    if(!response.ok)throw new Error('No se pudo consultar el catálogo (HTTP '+response.status+')')
    const reader=response.body.getReader();let length=0;const chunks=[]
    try{while(true){const {done,value}=await reader.read();if(done)break;length+=value.byteLength;if(length>65536)throw new Error('Catálogo demasiado grande');chunks.push(Buffer.from(value))}}finally{await reader.cancel().catch(()=>{})}
    catalog=validateManifest(JSON.parse(Buffer.concat(chunks).toString('utf8')))
    return state()
  }
  async function install(mode){
    validMode(mode);if(active||child||launching)throw new Error('Finaliza la operación actual')
    const release=catalog[mode];if(!release)throw new Error('Versión no publicada')
    const controller=new AbortController();active={mode,controller}
    const staging=path.join(root,'.stage-'+randomUUID()),target=path.join(root,mode),backup=path.join(root,'.backup-'+mode)
    const zip=path.join(staging,'package.zip'),unpacked=path.join(staging,'files')
    try{
      await fs.mkdir(root,{recursive:true});await fs.mkdir(staging);await fs.mkdir(unpacked)
      if(await exists(backup)){
        if(!await exists(target))await fs.rename(backup,target)
        else await fs.rm(backup,{recursive:true,force:true})
      }
      const current=await installed(mode)
      if(current&&versionCompare(release.version,current.version)<0)throw new Error('El catálogo contiene una versión anterior a la instalada')
      const progress=data=>report({mode,...data})
      await download(release,zip,controller.signal,progress)
      progress({phase:'extract',done:0,total:1})
      await extract(zip,unpacked,controller.signal,progress)
      await checkUnity(unpacked,release.executable)
      await fs.writeFile(path.join(unpacked,'cebe-install.json'),JSON.stringify({authProtocol:1,version:release.version,executable:release.executable}),{flag:'wx'})
      controller.signal.throwIfAborted()
      if(await exists(target))await fs.rename(target,backup)
      try{await fs.rename(unpacked,target)}catch(err){if(await exists(backup))await fs.rename(backup,target);throw err}
      await fs.rm(backup,{recursive:true,force:true}).catch(()=>{})
    }finally{
      await fs.rm(staging,{recursive:true,force:true}).catch(()=>{})
      active=null;report({mode,phase:'idle',done:0,total:0})
    }
    return state()
  }
  async function play(mode,getEnvironment){
    validMode(mode);if(active||child||launching)throw new Error('Ya hay una operación o juego en ejecución')
    launching=mode
    try{
    let executable
    if(devMode&&mode==='pc'&&local&&!await installed(mode))executable=await checkUnity(path.dirname(local.exe),path.basename(local.exe))
    else{const data=await installed(mode);if(!data)throw new Error('Instala primero el simulador');executable=await checkUnity(path.join(root,mode),data.executable)}
    const env=await getEnvironment()
    const proc=spawn(executable,[],{cwd:path.dirname(executable),env,shell:false,stdio:'ignore',windowsHide:false})
    child={mode,proc}
    proc.once('error',()=>{child=null;report({mode,phase:'idle',done:0,total:0})})
    proc.once('exit',()=>{child=null;report({mode,phase:'idle',done:0,total:0})})
    await new Promise((resolve,reject)=>{proc.once('spawn',resolve);proc.once('error',reject)})
    }finally{launching=null}
    return state()
  }
  async function remove(mode){
    validMode(mode);if(active||child||launching)throw new Error('Finaliza la operación actual')
    await fs.rm(path.join(root,mode),{recursive:true,force:true});await fs.rm(path.join(root,'.backup-'+mode),{recursive:true,force:true})
    return state()
  }
  return {state,refresh,install,play,remove,cancel(){active?.controller.abort()},async local(exe){if(!devMode)throw new Error('Solo para desarrollo');if(active||child||launching)throw new Error('Finaliza la operación actual');await checkUnity(path.dirname(exe),path.basename(exe));local={exe};return state()},get busy(){return !!active||!!child||!!launching}}
}
module.exports={createLibrary}
