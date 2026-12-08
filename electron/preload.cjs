const { contextBridge, ipcRenderer } = require('electron')
const invoke=(channel,...args)=>ipcRenderer.invoke(channel,...args)
contextBridge.exposeInMainWorld('cebe',{
 login:(username,password)=>invoke('auth:login',username,password),register:(username,password)=>invoke('auth:register',username,password),
 me:()=>invoke('auth:me'),logout:()=>invoke('auth:logout'),history:(page)=>invoke('history:list',page),detail:(id)=>invoke('history:detail',id),
 library:()=>invoke('library:get'),refresh:()=>invoke('library:refresh'),install:(mode)=>invoke('library:install',mode),cancel:()=>invoke('library:cancel'),
 play:(mode)=>invoke('library:play',mode),remove:(mode)=>invoke('library:remove',mode),folder:()=>invoke('library:folder'),local:()=>invoke('library:local'),
 window:(action)=>invoke('window:action',action),
 onProgress:(callback)=>{const listener=(_e,data)=>callback(data);ipcRenderer.on('library:progress',listener);return()=>ipcRenderer.removeListener('library:progress',listener)}
})
