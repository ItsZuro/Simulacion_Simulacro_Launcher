// The renderer never receives either token. The game receives only a training grant.
function gameEnvironment(base, grant, account) {
  if (!grant || typeof grant.access_token !== 'string' || grant.access_token.length > 4096 ||
      !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(grant.access_token) ||
      grant.token_type !== 'bearer' || !Number.isFinite(grant.expires_in) || grant.expires_in < 60 ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(grant.participant_id) ||
      typeof grant.username !== 'string' || !/^[a-z0-9_][a-z0-9_.-]{2,39}$/.test(grant.username) ||
      grant.participant_id !== account.participant_id || grant.username !== account.username) {
    throw new Error('La sesión de entrenamiento no coincide con tu cuenta. Vuelve a iniciar sesión.')
  }
  const env={}
  for(const [key,value] of Object.entries(base)){
    // Do not pass inherited backend credentials or a stale launch grant.
    if(/^CEBE_/i.test(key)||/TOKEN|SECRET|PASSWORD|API.?KEY|DATABASE_URL|AUTHORIZATION|CREDENTIAL/i.test(key)||/^ELECTRON_/i.test(key))continue
    if(typeof value==='string')env[key]=value
  }
  return {...env,CEBE_GAME_TOKEN:grant.access_token,CEBE_PARTICIPANT_ID:grant.participant_id,CEBE_USERNAME:grant.username}
}
module.exports={gameEnvironment}
