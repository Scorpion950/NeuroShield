// Isolated HTTP regression tests. Uses an in-memory database adapter; no live database or real keys.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
process.env.ADMIN_USERNAME = 'yash';
process.env.JWT_SECRET = 'isolated-test-secret-not-for-production-12345';
process.env.GEMINI_API_KEY = '';
const dbPath = require.resolve('../src/config/database');
const owner = { id:'owner', username:'yash', password:bcrypt.hashSync('test-owner-password',4), email:null, role:'super_admin', is_active:1 };
const other = { id:'other', username:'former-admin', password:bcrypt.hashSync('test-other-password',4), role:'super_admin', is_active:1 };
const apps = new Map([['app-one',{id:'app-one',name:'Test application',status:'active'}]]);
const keys = new Map();
const logs = [];
const normalize = s=>s.replace(/\s+/g,' ').trim();
const adapter = {
 async queryOne(sql, args){sql=normalize(sql);if(sql.includes('FROM users WHERE username'))return [owner,other].find(u=>u.username===args[0]&&u.is_active);if(sql.includes('FROM users WHERE id'))return [owner,other].find(u=>u.id===args[0]);if(sql.includes('INNER JOIN applications')){const k=[...keys.values()].find(k=>k.key_value===args[0]&&k.is_active===1&&k.permissions==='ingest'&&(k.created_by===args[1]||k.created_by==='system'));const a=k&&apps.get(k.application_id);return a?{...k,app_id:a.id,app_name:a.name,app_status:a.status}:null;}if(sql.includes('FROM applications WHERE id')){const a=apps.get(args[0]);return a&&(!sql.includes("status = 'active'")||a.status==='active')?a:null;}if(sql.includes('FROM api_keys WHERE id'))return keys.get(args[0]);throw Error('Unexpected queryOne: '+sql);},
 async query(sql,args){sql=normalize(sql);if(sql.includes('FROM api_keys ak')){assert.equal(args.length,1);assert.ok(sql.includes('$1'));return [...keys.values()].map(k=>({...k,can_activate:k.created_by===args[0]}));}throw Error('Unexpected query: '+sql);},
 async execute(sql,args){sql=normalize(sql);if(sql.startsWith('INSERT INTO api_keys')){const [id,key_value,name,application_id,created_by,permissions]=args;keys.set(id,{id,key_value,name,application_id,created_by,permissions:permissions||'ingest',is_active:1});return {rowCount:1};}if(sql.includes('UPDATE api_keys SET last_used')){keys.get(args[0]).last_used=new Date().toISOString();return {rowCount:1};}if(sql.includes('UPDATE api_keys SET is_active')){const k=keys.get(args[0]);if(!k)return {rowCount:0};if(sql.includes('is_active = 1')){if(k.created_by!==args[1]||apps.get(k.application_id)?.status!=='active')return {rowCount:0};k.is_active=1;}else k.is_active=0;return {rowCount:1};}if(sql.startsWith('DELETE FROM api_keys')){return {rowCount:keys.delete(args[0])?1:0};}if(sql.startsWith('INSERT INTO logs')){logs.push(args);return {rowCount:1};}if(sql.startsWith('UPDATE applications SET last_seen')||sql.startsWith('UPDATE users SET last_login'))return {rowCount:1};throw Error('Unexpected execute: '+sql);},
};
require.cache[dbPath]={id:dbPath,filename:dbPath,loaded:true,exports:adapter};
const express=require('express');const app=express();app.use(express.json());app.use('/api/auth',require('../src/routes/auth'));app.use('/api/apikeys',require('../src/routes/apikeys'));app.use('/api/ingest',require('../src/routes/ingest'));
test('owner authentication and ingestion-key lifecycle',async()=>{const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));const base=`http://127.0.0.1:${server.address().port}/api`;let token;async function call(path,{method='GET',body,key,auth=true}={}){const headers={'Content-Type':'application/json'};if(auth&&token)headers.Authorization=`Bearer ${token}`;if(key)headers['X-API-Key']=key;const response=await fetch(base+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body)});return [response.status,await response.json()];}
try{
 assert.equal((await call('/apikeys'))[0],401);
 assert.equal((await call('/auth/login',{method:'POST',body:{username:'former-admin',password:'test-other-password'}}))[0],401);
 const login=await call('/auth/login',{method:'POST',body:{username:'yash',password:'test-owner-password'}});assert.equal(login[0],200);token=login[1].token;
 assert.equal((await call('/auth/me'))[1].user.username,'yash');assert.equal((await call('/auth/users',{method:'POST',body:{username:'another'}}))[0],403);
 const issued=await call('/apikeys',{method:'POST',body:{name:'Integration test',application_id:'app-one'}});assert.equal(issued[0],201);const k=issued[1].key;assert.match(k.key_value,/^ns-[A-Za-z0-9_-]{40}$/);
 const list=await call('/apikeys');assert.equal(list[0],200);assert.equal(list[1].apiKeys.length,1);
 assert.equal((await call('/ingest/verify',{auth:false}))[0],401);assert.equal((await call('/ingest/verify',{key:'wrong',auth:false}))[0],403);
 const verify=await call('/ingest/verify',{key:k.key_value,auth:false});assert.equal(verify[0],200);assert.equal(verify[1].application.id,'app-one');assert.ok(keys.get(k.id).last_used);
 assert.equal((await call('/ingest/log',{method:'POST',key:k.key_value,auth:false,body:{message:'Application health check'}}))[0],200);assert.equal(logs.length,1);
 assert.equal((await call(`/apikeys/${k.id}/revoke`,{method:'PATCH'}))[0],200);assert.equal((await call('/ingest/verify',{key:k.key_value,auth:false}))[0],403);
 assert.equal((await call(`/apikeys/${k.id}/activate`,{method:'PATCH'}))[0],200);assert.equal((await call('/ingest/verify',{key:k.key_value,auth:false}))[0],200);
 apps.get('app-one').status='inactive';assert.equal((await call('/ingest/verify',{key:k.key_value,auth:false}))[0],403);apps.delete('app-one');assert.equal((await call('/ingest/verify',{key:k.key_value,auth:false}))[0],403);
 const old=token;owner.password=bcrypt.hashSync('rotated-test-password',4);assert.equal((await call('/auth/me'))[0],401);assert.ok(old);
 console.log('Owner-only login, protected endpoints, key creation/list/verification, real ingestion handler, revocation/reactivation, inactive/orphan rejection and password-rotation invalidation passed.');
}finally{await new Promise(r=>server.close(r));}});
