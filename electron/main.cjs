const {app,BrowserWindow,ipcMain,dialog,shell,session}=require('electron')
const path=require('node:path')
const fs=require('node:fs/promises')
const {pathToFileURL}=require('node:url')
const {createLibrary}=require('./library.cjs')
const {gameEnvironment}=require('./game-session.cjs')

const API='https://cebe-simulador-backend.onrender.com/api/v1'
const PAGE=path.join(__dirname,'..','dist','index.html')
const PAGE_URL=pathToFileURL(PAGE).href
let win,library,auth=null,authEpoch=0,restoreAfterGame=false
const profile=()=>{if(!auth||Date.now()>=auth.expires){auth=null;throw new Error('Inicia sesión nuevamente')}return auth}
async function api(route,{method='GET',body,token}={}){
  let response
  try{response=await fetch(API+route,{method,headers:{...(token?{Authorization:'Bearer '+token}:{}),...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined,redirect:'error',signal:AbortSignal.timeout(90000),cache:'no-store'})}catch(err){if(err?.name==='TimeoutError'||err?.name==='AbortError')throw new Error('Render no respondió a tiempo. Si el servidor estaba inactivo, vuelve a intentar.');throw new Error('No se pudo conectar con Render. Comprueba la conexión a internet.')}
  if(!response.ok){
    const data=await response.json().catch(()=>({}))
    if(response.status===401&&token&&auth?.token===token)auth=null
    const error=new Error(typeof data.detail==='string'?data.detail:'Servicio no disponible (HTTP '+response.status+')');error.status=response.status;throw error
  }
  return response.status===204?null:response.json()
}
function credentials(username,password){
  if(typeof username!=='string'||typeof password!=='string'||username.length>40||password.length>128)throw new Error('Credenciales inválidas')
  return {username,password}
}
function handle(channel,fn){
  ipcMain.handle(channel,async(event,...args)=>{
    if(!win||event.sender!==win.webContents||event.senderFrame!==win.webContents.mainFrame||event.senderFrame.url!==PAGE_URL)return {ok:false,error:'Acceso no autorizado'}
    try{return {ok:true,data:await fn(...args)}}catch(err){return {ok:false,error:err instanceof Error?err.message:'Operación fallida'}}
  })
}
function report(data){if(win&&!win.isDestroyed()){win.webContents.send('library:progress',data);if(data.phase==='idle'&&restoreAfterGame){restoreAfterGame=false;if(win.isMinimized())win.restore()}}}
function createWindow(){
  win=new BrowserWindow({width:1260,height:820,minWidth:900,minHeight:620,frame:false,backgroundColor:'#0d151e',show:false,webPreferences:{preload:path.join(__dirname,'preload.cjs'),nodeIntegration:false,contextIsolation:true,sandbox:true,webSecurity:true,devTools:!app.isPackaged}})
  win.webContents.setWindowOpenHandler(()=>({action:'deny'}))
  win.webContents.on('will-navigate',(event,url)=>{if(url!==PAGE_URL)event.preventDefault()})
  win.webContents.on('will-attach-webview',e=>e.preventDefault())
  win.once('ready-to-show',()=>win.show())
  win.on('close',e=>{if(library?.busy){e.preventDefault();report({phase:'idle',mode:'pc',done:0,total:0})}})
  win.on('closed',()=>{win=null})
  void win.loadFile(PAGE)
}
if(!app.requestSingleInstanceLock())app.quit()
else{
 app.on('second-instance',()=>{if(win){if(win.isMinimized())win.restore();win.focus()}})
 app.whenReady().then(()=>{
  session.defaultSession.setPermissionRequestHandler((_wc,_permission,callback)=>callback(false))
  session.defaultSession.setPermissionCheckHandler(()=>false)
  const root=path.join(app.getPath('userData'),'games')
  library=createLibrary(root,report,!app.isPackaged)
  handle('auth:login',async(u,p)=>{
    const epoch=++authEpoch
    const data=await api('/auth/login',{method:'POST',body:credentials(u,p)})
    if(epoch!==authEpoch)throw new Error('Solicitud reemplazada')
    auth={token:data.access_token,account:data.account,expires:Date.now()+data.expires_in*1000}
    return {account:auth.account,expires:auth.expires}
  })
  handle('auth:register',(u,p)=>api('/auth/register',{method:'POST',body:credentials(u,p)}))
  handle('auth:me',async()=>{const current=profile();const account=await api('/auth/me',{token:current.token});return {account,expires:current.expires}})
  handle('auth:logout',async()=>{++authEpoch;const current=auth;auth=null;library.cancel();if(current)await api('/auth/logout',{method:'POST',token:current.token});return null})
  handle('history:list',page=>{if(!Number.isSafeInteger(page)||page<0||page>10000)throw new Error('Página inválida');return api('/me/sessions?limit=50&offset='+page*50,{token:profile().token})})
  handle('history:detail',async id=>{
    if(typeof id!=='string'||!/^[-a-f0-9]{36}$/i.test(id))throw new Error('Identificador inválido')
    const token=profile().token,route='/me/sessions/'+id
    const [training,evaluation]=await Promise.all([api(route,{token}),api(route+'/evaluation',{token}).catch(err=>{if(err.status===404)return null;throw err})])
    return {training,evaluation}
  })
  handle('library:get',()=>{profile();return library.state()})
  handle('library:refresh',()=>{profile();return library.refresh()})
  handle('library:install',async mode=>{profile();const confirm=await dialog.showMessageBox(win,{type:'question',buttons:['Cancelar','Instalar / actualizar'],defaultId:0,cancelId:0,message:'¿Descargar e instalar el paquete oficial de CEBE?',detail:'Se verificará el tamaño y SHA-256 antes de extraerlo.'});if(confirm.response!==1)return library.state();profile();return library.install(mode)})
  handle('library:cancel',()=>{library.cancel();return null})
  handle('library:play',async mode=>{
    const current=profile()
    const result=await library.play(mode,async()=>{
      const grant=await api('/auth/game-token',{method:'POST',token:current.token})
      if(profile()!==current)throw new Error('La cuenta cambió antes de iniciar el juego')
      return gameEnvironment(process.env,grant,current.account)
    })
    if(result.running===mode&&win&&!win.isDestroyed()){restoreAfterGame=true;win.minimize()}
    return result
  })
  handle('library:remove',async mode=>{profile();const answer=await dialog.showMessageBox(win,{type:'warning',buttons:['Cancelar','Desinstalar'],defaultId:0,cancelId:0,message:'¿Eliminar esta instalación administrada por el launcher?'});if(answer.response===1){profile();return library.remove(mode)}return library.state()})
  handle('library:folder',async()=>{profile();await fs.mkdir(root,{recursive:true});const result=await shell.openPath(root);if(result)throw new Error(result);return null})
  handle('library:local',async()=>{profile();if(app.isPackaged)throw new Error('Solo para desarrollo');const picked=await dialog.showOpenDialog(win,{title:'Selecciona un ejecutable Unity local de confianza',properties:['openFile'],filters:[{name:'Aplicación Windows',extensions:['exe']}]});if(!picked.canceled)return library.local(picked.filePaths[0]);return library.state()})
  handle('window:action',action=>{if(action==='minimize')win.minimize();else if(action==='maximize')win.isMaximized()?win.unmaximize():win.maximize();else if(action==='close'){if(library.busy)throw new Error('Finaliza el juego o cancela la descarga antes de cerrar');win.close()}else throw new Error('Acción inválida');return null})
  createWindow()
 })
 app.on('window-all-closed',()=>{library?.cancel();app.quit()})
}
