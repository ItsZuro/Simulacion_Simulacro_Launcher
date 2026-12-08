const {test}=require('node:test');const assert=require('node:assert/strict');const {validateManifest,safeEntry}=require('../electron/manifest.cjs');
const item={authProtocol:1,version:'1.0.0',sha256:'a'.repeat(64),bytes:123,executable:'CEBE.exe',url:'https://github.com/ItsZuro/Simulacion_Simulacro_Launcher/releases/download/pc-v1.0.0/CEBE.zip'};
test('empty catalog disables installs',()=>assert.deepEqual(validateManifest({schema:1,pc:null,vr:null}),{pc:null,vr:null}));
test('trusted release only',()=>{assert.equal(validateManifest({schema:1,pc:item,vr:null}).pc.version,'1.0.0');for(const url of ['http://github.com/a.zip','https://evil.com/a.zip','https://github.com/evil/repo/releases/download/a/b.zip'])assert.throws(()=>validateManifest({schema:1,pc:{...item,url},vr:null}))});
test('rejects path traversal and Windows aliases',()=>{for(const p of ['../x','/x','C:/x','a\\b','a/../b','aux.txt','a/COM1','a/NUL.txt','a/dir.','a/dir '])assert.throws(()=>safeEntry(p));assert.equal(safeEntry('CEBE_Data/a.bin'),'CEBE_Data/a.bin')});

test('rejects old builds without the account protocol',()=>assert.throws(()=>validateManifest({schema:1,pc:{...item,authProtocol:0},vr:null})))
