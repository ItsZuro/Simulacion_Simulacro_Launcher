const RELEASE_HOST = 'github.com'
const PATH_PREFIX = '/ItsZuro/Simulacion_Simulacro_Launcher/releases/download/'
function validateRelease(value) {
  if (value === null) return null
  if (!value || typeof value !== 'object' || value.authProtocol !== 1 || !/^\d{1,5}\.\d{1,5}\.\d{1,5}$/.test(value.version) || !/^[a-f0-9]{64}$/i.test(value.sha256) || !Number.isSafeInteger(value.bytes) || value.bytes < 1 || value.bytes > 20 * 1024 ** 3 || !/^[a-zA-Z0-9 _.-]+\.exe$/i.test(value.executable) || value.executable.includes('..')) throw new Error('Manifiesto de versión inválido')
  const url = new URL(value.url)
  if (url.protocol !== 'https:' || url.hostname !== RELEASE_HOST || url.port || url.username || url.password || url.search || url.hash || !url.pathname.startsWith(PATH_PREFIX) || !url.pathname.endsWith('.zip')) throw new Error('Origen de descarga no autorizado')
  return {authProtocol:1,version:value.version,sha256:value.sha256.toLowerCase(),bytes:value.bytes,executable:value.executable,url:url.href}
}
function validateManifest(value) {
  if (!value || value.schema !== 1) throw new Error('Formato de manifiesto no compatible')
  return {pc:validateRelease(value.pc),vr:validateRelease(value.vr)}
}
function safeEntry(name) {
  if(typeof name!=='string'||!name||name.includes('\\')||name.includes(':')||name.startsWith('/')||name.includes('\0')) throw new Error('Ruta ZIP insegura')
  const parts=name.replace(/\/$/,'').split('/')
  if(parts.some(p=>!p||p==='.'||p==='..'||/[<>:"|?*\x00-\x1f]/.test(p)||/[ .]$/.test(p)||/^(con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])(?:\.|$)/i.test(p)))throw new Error('Ruta ZIP insegura')
  return parts.join('/')
}
module.exports={validateManifest,safeEntry}
