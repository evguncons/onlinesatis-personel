const fs=require('node:fs'),vm=require('node:vm'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const source=require('./test-support/backend-source.cjs')();
const ctx=vm.createContext({Utilities:{DigestAlgorithm:{SHA_256:'sha256'},
 computeDigest:(_,raw)=>[...crypto.createHash('sha256').update(raw).digest()],
 base64EncodeWebSafe:bytes=>Buffer.from(bytes).toString('base64url')},
 ContentService:{MimeType:{JSON:'json'},createTextOutput(text){return {getContent:()=>text,setMimeType(){return this;}};}}});
vm.runInContext(source,ctx);const run=code=>vm.runInContext(code,ctx);
const branches=run('SHEET_CONFIGS.map(config=>config.displayName)');
const passwords=run('({...BRANCH_PASSWORDS})');
assert.equal(Object.keys(passwords).length,branches.length);
assert.equal(new Set(Object.values(passwords)).size,branches.length);
const tokens=new Map();
for(const branch of branches) {
 const password=passwords[branch];
 assert.match(password,/^[\p{L}]+\.[1-9]\d{5}\*$/u);
 assert.ok(password.startsWith(branch.split(' ')[0].toLocaleLowerCase('tr-TR')+'.'));
 ctx.payload={action:'login',data:{branch,password,includeRecords:false}};
 const result=run('panelRequest(payload)');assert.equal(result.status,'success');tokens.set(branch,result.token);
 for(const copied of ['  '+password+'\n','\u200E'+password+'\u200B',password.normalize('NFD')]) {
  ctx.payload.data.password=copied;
  assert.equal(run('panelRequest(payload).status'),'success','Copy/paste padding and Unicode composition must not reject the correct password');
 }
 ctx.payload.data.password=password.slice(0,2)+' '+password.slice(2);
 assert.equal(run('panelRequest(payload).status'),'error','Unexpected characters inside the password are not ignored');
 ctx.branch=branch;ctx.token=result.token;assert.equal(run('verifyToken_(token,branch)'),true);
 ctx.payload.data.password='incorrect-password';assert.equal(run('panelRequest(payload).status'),'error');
}
assert.equal(new Set(tokens.values()).size,branches.length);
ctx.branch=branches[0];ctx.token=tokens.get(branches[1]);
assert.equal(run('verifyToken_(token,branch)'),false,'A token cannot authenticate another branch');
ctx.token=tokens.get(branches[0]);run("BRANCH_PASSWORDS[branch]+='changed';secretsCache_=null");
assert.equal(run('verifyToken_(token,branch)'),false,'Changing a password invalidates its existing sessions');
ctx.branch=branches[1];ctx.token=tokens.get(branches[1]);
assert.equal(run('verifyToken_(token,branch)'),true,'Other branch sessions are unaffected by a single password change');
console.log('PASS: unique branch-name passwords with six random digits, dot and star; all logins; wrong credentials rejected; branch isolation; password rotation invalidates old sessions.');
