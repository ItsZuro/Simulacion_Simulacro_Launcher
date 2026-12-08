const {test}=require('node:test')
const assert=require('node:assert/strict')
const {gameEnvironment}=require('../electron/game-session.cjs')
const account={participant_id:'1232cbc0-20d3-4437-b09b-6fcec40a3364',username:'administrador'}
const grant={...account,token_type:'bearer',access_token:'test.training.token',expires_in:900}
test('Unity receives scoped grant and no inherited operator secrets',()=>{
 const env=gameEnvironment({PATH:'C:\\Windows',TRAINING_API_KEY:'secret',OPENAI_API_KEY:'secret',AUTH_JWT_SECRET:'secret',DATABASE_URL:'secret',CEBE_GAME_TOKEN:'stale',ELECTRON_RUN_AS_NODE:'1'},grant,account)
 assert.equal(env.CEBE_GAME_TOKEN,grant.access_token)
 assert.equal(env.CEBE_PARTICIPANT_ID,account.participant_id)
 assert.equal(env.CEBE_USERNAME,account.username)
 assert.equal(env.PATH,'C:\\Windows')
 for(const key of ['TRAINING_API_KEY','OPENAI_API_KEY','AUTH_JWT_SECRET','DATABASE_URL','ELECTRON_RUN_AS_NODE'])assert.equal(env[key],undefined)
})
test('rejects wrong participant or expired grant',()=>{
 assert.throws(()=>gameEnvironment({}, {...grant,participant_id:'00000000-0000-0000-0000-000000000000'},account))
 assert.throws(()=>gameEnvironment({}, {...grant,expires_in:30},account))
 assert.throws(()=>gameEnvironment({}, {...grant,access_token:'invalid'},account))
})
