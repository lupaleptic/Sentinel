import { futuresBody, futureContract } from './futures-fixtures.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {registerHooks} from 'node:module';
import {existsSync,readFileSync,readdirSync} from 'node:fs';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {DEFAULT_PARAMETERS,DEFAULT_STRATEGY,validateParameters} from '../lib/strategy-config.ts';
import {resolveAccess,requireMutationOrigin,SITE_ORIGIN} from '../lib/access-policy.ts';
import {verifyStripeSignature} from '../lib/billing-signature.ts';
const sqlite=new DatabaseSync(':memory:');
for(const file of readdirSync(new URL('../drizzle',import.meta.url)).filter(f=>f.endsWith('.sql')).sort())sqlite.exec(readFileSync(new URL('../drizzle/'+file,import.meta.url),'utf8'));
let beforeBatch=null;
const d1={prepare(sql){return {sql,args:[],bind(...args){this.args=args;return this;},async run(){const result=sqlite.prepare(sql).run(...this.args);return {meta:{changes:Number(result.changes)}};},async first(){return sqlite.prepare(sql).get(...this.args)??null;},async all(){return {results:sqlite.prepare(sql).all(...this.args)};}};},async batch(statements){if(beforeBatch){const fn=beforeBatch;beforeBatch=null;fn();}sqlite.exec('BEGIN');try{const result=statements.map(s=>({meta:{changes:Number(sqlite.prepare(s.sql).run(...s.args).changes)}}));sqlite.exec('COMMIT');return result;}catch(e){sqlite.exec('ROLLBACK');throw e;}}};
globalThis.__adminDb=d1;globalThis.__identity=null;
const root=new URL('../',import.meta.url).href;
registerHooks({resolve(specifier,context,next){if(specifier==='./binding')return {url:'data:text/javascript,export async function getRawDb(){return globalThis.__adminDb}',shortCircuit:true};if(specifier.endsWith('/identity'))return {url:'data:text/javascript,export async function getUser(){return globalThis.__identity}',shortCircuit:true};if(specifier.startsWith('.')&&context.parentURL?.startsWith(root)){const url=new URL(specifier,context.parentURL);if(existsSync(fileURLToPath(url)+'.ts'))return next(pathToFileURL(fileURLToPath(url)+'.ts').href,context);}return next(specifier,context);}});
const {adminDb,listPlans,publishedStrategy}=await import('../db/admin-store.ts');
const {currentAccount,requireAdmin,requireMarketAccess,runtimeCatalog}=await import('../db/accounts.ts');
const {adminAction,adminSnapshot}=await import('../db/admin-actions.ts');
const {loadTrend}=await import('../db/trends.ts');
const identity=(email,id=email)=>({id,email,fullName:email,displayName:email});
const owner=()=>{globalThis.__identity=identity('owner@example.invalid','owner-subject');};
const row=(table,id,key='id')=>sqlite.prepare(`SELECT * FROM ${table} WHERE ${key}=?`).get(id);
const marketBody=m=>({action:'market.save',symbol:m.symbol,name:m.name,category:m.category,status:m.status,sortOrder:m.sort_order,timeframes:JSON.parse(m.timeframes),revision:m.revision});
const userBody=u=>({action:'user.save',id:u.id,email:u.email,name:u.name,role:u.role,status:u.status,revision:u.revision,grantPlan:u.grant_plan,grantUntil:u.grant_until,grantReason:u.grant_reason});
function provider(input){
 const url=new URL(input);assert.equal(url.origin,'https://api.mexc.com');
 if(url.pathname.endsWith('/detail/country'))return Response.json({success:true,code:0,data:futureContract(url.searchParams.get('symbol'))});
 const duration={Min5:300000,Min60:3600000}[url.searchParams.get('interval')];assert.ok(duration,'Perpetual futures interval expected');
 const rows=[];for(let time=Number(url.searchParams.get('start'))*1000;time<=Number(url.searchParams.get('end'))*1000&&rows.length<2000;time+=duration){const price=200+20*Math.sin(time/duration/12);rows.push([time,String(price),String(price+1),String(price-1),String(price),'1',time+duration]);}
 return Response.json(futuresBody(rows));
}

test('migrations and seed preserve existing history; anonymous access is limited on the server',async()=>{
 sqlite.prepare('INSERT INTO trend_events (id,symbol,interval,version,confirmed_at,payload) VALUES (?,?,?,?,?,?)').run('historic','BTCUSDT','1h','old',1,'{}');
 await adminDb();assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM sentinel_markets').get().n,28);assert.equal(row('sentinel_markets','THEUSDT','symbol').status,'active');assert.ok(row('trend_events','historic'));assert.deepEqual((await publishedStrategy()).parameters,DEFAULT_PARAMETERS);
 await requireMarketAccess('BTCUSDT','1h');await assert.rejects(requireMarketAccess('ETHUSDT','1h'),e=>e.status===401);await assert.rejects(requireAdmin(),e=>e.status===401);
});
test('owner bootstrap uses the verified identity, is audited once, and cannot be reassigned',async()=>{
 globalThis.__identity=identity('visitor@example.com');assert.equal((await currentAccount()).role,'user');owner();const u=await currentAccount();assert.equal(u.role,'owner');assert.equal(u.revision,2);await currentAccount();assert.equal(sqlite.prepare("SELECT COUNT(*) n FROM sentinel_audit WHERE action='owner.initialized'").get().n,1);
 await assert.rejects(adminAction({...userBody(u),role:'user'}),/owner account/);await assert.rejects(adminAction({...userBody(u),status:'suspended'}),/owner account/);
 globalThis.__identity=identity('owner@example.invalid','another-subject');await assert.rejects(currentAccount(),/already linked/);owner();
});
test('account grants, expiration and subscription access are separate; grants temporarily override paid access',async()=>{
 const plans=await listPlans();const now=Date.now();const u={id:'x',name:'x',role:'user',status:'active',billing_plan:'Starter',billing_status:'active',period_end:now+200000,grant_plan:'Pro',grant_until:now+100000};
 assert.equal(resolveAccess(u,plans,now).plan,'Pro');assert.equal(resolveAccess(u,plans,now+100001).plan,'Starter');assert.equal(resolveAccess(u,plans,now+200001).marketLimit,0);assert.equal(resolveAccess({...u,status:'suspended'},plans,now).marketLimit,0);
 await adminAction({action:'user.save',email:'granted@example.com',name:'Granted',role:'user',status:'active',grantPlan:'Plus',grantUntil:now+86400000,grantReason:'Early subscriber'});
 globalThis.__identity=identity('granted@example.com');const account=await currentAccount();assert.equal(account.role,'user');assert.equal((await runtimeCatalog()).access.plan,'Plus');await requireMarketAccess('SUIUSDT','5m');await assert.rejects(requireMarketAccess('DOGSUSDT','5m'),e=>e.status===403);await assert.rejects(requireAdmin(),e=>e.status===403);owner();
});
test('staff authorization is checked again in each mutation transaction',async()=>{
 await adminAction({action:'user.save',email:'admin@example.com',name:'Admin',role:'admin',status:'active'});globalThis.__identity=identity('admin@example.com');const staff=await currentAccount();
 await assert.rejects(adminAction({action:'plan.save',id:'Starter'}),/Only the owner/);
 const old=row('sentinel_markets','BTCUSDT','symbol');beforeBatch=()=>sqlite.prepare("UPDATE sentinel_users SET status='suspended',revision=revision+1 WHERE id=?").run(staff.id);
 await assert.rejects(adminAction({...marketBody(old),name:'Unauthorized edit'}),e=>[403,409].includes(e.status));assert.equal(row('sentinel_markets','BTCUSDT','symbol').name,old.name);owner();
 await adminAction({action:'user.save',email:'support@example.com',name:'Support',role:'support',status:'active'});globalThis.__identity=identity('support@example.com');await currentAccount();await assert.rejects(adminAction({...marketBody(old),name:'No'}),/read only/);const view=await adminSnapshot(new URLSearchParams());assert.equal(view.audits.length,0);assert.equal(view.strategies.length,0);assert.equal(view.users[0].customer_id,undefined);owner();
});
test('project changes are persistent, revision checked, and archival retains old records',async t=>{
 t.mock.method(globalThis,'fetch',async input=>provider(input));const m=row('sentinel_markets','BTCUSDT','symbol');await adminAction({...marketBody(m),status:'paused'});await assert.rejects(requireMarketAccess('BTCUSDT','1h'),e=>e.status===404);await assert.rejects(adminAction({...marketBody(m),status:'active'}),e=>e.status===409);
 const paused=row('sentinel_markets','BTCUSDT','symbol');await adminAction({...marketBody(paused),status:'active'});
 await adminAction({action:'market.save',symbol:'TESTUSDT',name:'Test project',category:'Test',status:'active',sortOrder:26,timeframes:['1h']});await requireMarketAccess('TESTUSDT','1h');const added=row('sentinel_markets','TESTUSDT','symbol');await adminAction({...marketBody(added),status:'archived'});await assert.rejects(requireMarketAccess('TESTUSDT','1h'),e=>e.status===404);assert.ok(row('trend_events','historic'));
});
test('market validation resolves TON to GRAM while retaining the existing project identity',async t=>{
 owner();const current=row('sentinel_markets','TONUSDT','symbol');await adminAction({...marketBody(current),status:'paused'});
 const requests=[];t.mock.method(globalThis,'fetch',async input=>{const url=new URL(input);requests.push(url);return Response.json({success:true,code:0,data:futureContract('GRAM_USDT')});});
 await adminAction({...marketBody(row('sentinel_markets','TONUSDT','symbol')),status:'active'});
 assert.equal(requests.length,1);assert.equal(requests[0].origin,'https://api.mexc.com');assert.equal(requests[0].pathname,'/api/v1/contract/detail/country');assert.equal(requests[0].searchParams.get('symbol'),'GRAM_USDT');
 assert.equal(row('sentinel_markets','TONUSDT','symbol').status,'active');assert.equal(row('sentinel_markets','GRAMUSDT','symbol'),undefined);await requireMarketAccess('TONUSDT','1h');
 assert.equal((await runtimeCatalog()).markets.find(m=>m.symbol==='TONUSDT').name,'Gram (formerly TON)');
});
test('market validation rejects absent, inactive, mismatched and non-USDT provider markets',async t=>{
 owner();let reply=[];t.mock.method(globalThis,'fetch',async()=>Response.json({success:true,code:0,data:reply}));
 for(const [symbol,symbols] of [
  ['ABSENTUSDT',[]],
  ['DELIVERYUSDT',[{...futureContract('DELIVERY_USDT'),futureType:2}]],
  ['INVERSEUSDT',[{...futureContract('INVERSE_USDT'),settleCoin:'BTC'}]],
  ['PAUSEDUSDT',[{...futureContract('PAUSED_USDT'),state:1}]],
  ['OFFLINEUSDT',[{...futureContract('OFFLINE_USDT'),state:2}]],
  ['MISMATCHUSDT',[futureContract('SOMETHINGELSE_USDT')]],
  ['WRONGQUOTEUSDT',[{...futureContract('WRONGQUOTE_USDT'),quoteCoin:'USDC'}]],
 ]){reply=symbols;await assert.rejects(adminAction({action:'market.save',symbol,name:'Unavailable project',category:'Test',status:'active',sortOrder:26,timeframes:['1h']}),e=>e.status===400&&/USDT perpetual futures feed/.test(e.message));assert.equal(row('sentinel_markets',symbol,'symbol'),undefined);}
});
test('draft preview is isolated; publication and rollback create immutable distinct versions',async t=>{
 t.mock.method(globalThis,'fetch',async input=>provider(input));const live=await publishedStrategy();const saved=await adminAction({action:'strategy.save',name:'Slower momentum',note:'Compare a slower fast period',parameters:{...DEFAULT_PARAMETERS,macdFast:10}});let draft=row('sentinel_strategies',saved.id);const state=row('sentinel_state','global');
 await assert.rejects(adminAction({action:'strategy.publish',id:draft.id,revision:draft.revision,liveRevision:state.revision}),/Preview/);
 const before=sqlite.prepare('SELECT COUNT(*) n FROM trend_events').get().n;
 const result=await adminAction({action:'strategy.preview',id:draft.id,revision:draft.revision,symbol:'BTCUSDT',interval:'5m'});assert.equal(result.preview.candles,1000);assert.equal((await publishedStrategy()).version,live.version);assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM trend_events').get().n,before);
 draft=row('sentinel_strategies',draft.id);await adminAction({action:'strategy.publish',id:draft.id,revision:draft.revision,liveRevision:state.revision});const published=await publishedStrategy();assert.notEqual(published.version,live.version);assert.equal(published.parameters.macdFast,10);
 await assert.rejects(adminAction({action:'strategy.save',id:published.version,revision:1,name:'No',note:'No',parameters:DEFAULT_PARAMETERS}),/immutable/);
 const fresh=await loadTrend('BTCUSDT','5m',published);assert.ok(fresh.events.every(e=>e.version===published.version&&e.confirmedAt>=published.publishedAt));assert.ok(fresh.coverageFrom>=published.publishedAt);
 const current=row('sentinel_state','global'),original=row('sentinel_strategies',DEFAULT_STRATEGY.version);await adminAction({action:'strategy.publish',id:original.id,revision:original.revision,liveRevision:current.revision});assert.deepEqual((await publishedStrategy()).parameters,DEFAULT_PARAMETERS);assert.notEqual((await publishedStrategy()).version,live.version);assert.ok(row('sentinel_strategies',published.version));assert.ok(row('trend_events','historic'));
});
test('invalid parameters and cross-origin mutations are rejected',()=>{
 assert.throws(()=>validateParameters({...DEFAULT_PARAMETERS,macdFast:30}),/MACD fast length/);assert.throws(()=>validateParameters({...DEFAULT_PARAMETERS,bbLength:NaN}),/whole number/);assert.throws(()=>validateParameters({...DEFAULT_PARAMETERS,useMacd:false}),/incomplete/);
 const headers={'Origin':SITE_ORIGIN,'Content-Type':'application/json','X-Sentinel-Request':'admin'};requireMutationOrigin(new Request(SITE_ORIGIN+'/api/admin',{method:'POST',headers}));assert.throws(()=>requireMutationOrigin(new Request(SITE_ORIGIN+'/api/admin',{method:'POST',headers:{...headers,Origin:'https://evil.example'}})));assert.throws(()=>requireMutationOrigin(new Request(SITE_ORIGIN+'/api/admin',{method:'POST',headers:{Origin:SITE_ORIGIN,'Content-Type':'application/json'}})));
});
test('billing signatures reject changed payloads, expired timestamps and unknown signatures',async()=>{
 const body='{"id":"evt_test"}',secret='test-secret',now=Date.now(),timestamp=Math.floor(now/1000);const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);const sig=Array.from(new Uint8Array(await crypto.subtle.sign('HMAC',key,new TextEncoder().encode(`${timestamp}.${body}`))),x=>x.toString(16).padStart(2,'0')).join('');const header=`t=${timestamp},v1=${sig}`;
 assert.equal(await verifyStripeSignature(body,header,secret,now),true);assert.equal(await verifyStripeSignature(body+' ',header,secret,now),false);assert.equal(await verifyStripeSignature(body,header,secret,now+301000),false);assert.equal(await verifyStripeSignature(body,null,secret,now),false);
});

test('verified billing is idempotent, rejects account mismatches and ignores older access events',async t=>{
 const {applyBillingEvent,billingAction}=await import('../db/billing.ts');process.env.STRIPE_SECRET_KEY='sk_test_mock';process.env.STRIPE_WEBHOOK_SECRET='whsec_mock';t.after(()=>{delete process.env.STRIPE_SECRET_KEY;delete process.env.STRIPE_WEBHOOK_SECRET;});
 const u=sqlite.prepare("SELECT * FROM sentinel_users WHERE email='granted@example.com'").get();sqlite.prepare("UPDATE sentinel_users SET customer_id='cus_test' WHERE id=?").run(u.id);sqlite.prepare("UPDATE sentinel_plans SET stripe_price_id='price_test' WHERE id='Plus'").run();
 let subscription={id:'sub_test',customer:'cus_test',metadata:{sentinel_user_id:u.id},status:'active',current_period_end:Math.floor(Date.now()/1000)+86400,items:{data:[{price:{id:'price_test'}}]}};
 t.mock.method(globalThis,'fetch',async input=>{assert.match(String(input),/^https:\/\/api.stripe.com\/v1\/subscriptions\/sub_test$/);return Response.json(subscription);});
 const event={id:'evt_first',type:'customer.subscription.created',created:1000,data:{object:{id:'sub_test',customer:'cus_test'}}};await applyBillingEvent(event);assert.equal(row('sentinel_users',u.id).billing_status,'active');await applyBillingEvent(event);assert.equal(sqlite.prepare("SELECT COUNT(*) n FROM sentinel_billing_events WHERE id='evt_first'").get().n,1);
 subscription={...subscription,status:'canceled'};await applyBillingEvent({...event,id:'evt_cancel',type:'customer.subscription.deleted',created:1002});assert.equal(row('sentinel_users',u.id).billing_status,'canceled');subscription={...subscription,status:'active'};await applyBillingEvent({...event,id:'evt_old',created:1001});assert.equal(row('sentinel_users',u.id).billing_status,'canceled');
 const invoice={id:'evt_invoice',type:'invoice.paid',created:1003,data:{object:{customer:'cus_test',subscription:'sub_test',amount_paid:4900,currency:'usd'}}};await applyBillingEvent(invoice);await applyBillingEvent(invoice);assert.equal(sqlite.prepare("SELECT SUM(amount_cents) n FROM sentinel_billing_events WHERE type='invoice.paid'").get().n,4900);
 subscription={...subscription,metadata:{sentinel_user_id:'somebody-else'}};await assert.rejects(applyBillingEvent({...event,id:'evt_bad',created:1004}),/mismatch/);assert.equal(row('sentinel_billing_events','evt_bad'),undefined);
 owner();await assert.rejects(billingAction('checkout','Plus'),/Staff/);
});
