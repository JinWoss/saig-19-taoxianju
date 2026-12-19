'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto')
const {DatabaseSync}=require('node:sqlite')
const start=require('../runtime/auto.cjs')
const {publish,providerUrl}=require('../runtime/connectors.cjs')
const reply='谢谢您喜欢这碗面，期待下次见！'
function setup(t,mode='auto',responder){
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'txj-')),dir=path.join(tmp,'private')
 fs.mkdirSync(dir)
 const db=new DatabaseSync(':memory:')
 t.after(()=>{db.close();fs.rmSync(tmp,{recursive:true,force:true})})
 db.exec("CREATE TABLE state(space TEXT PRIMARY KEY,rev INTEGER,data TEXT)")
 const config={type:'provider',url:'https://example.test/reviews',replyUrl:'https://example.test/replies',token:'test',publishMode:mode,since:Date.now()-60000}
 function save(){fs.writeFileSync(path.join(dir,'自动同步.json'),JSON.stringify({meituan:config}))}
 save()
 const requests=[]
 const options={db,dir,generate:async(x,send)=>send({reply}),platforms:{meituan:'美团样式'},privacy:s=>s,hash:s=>crypto.createHash('sha256').update(s).digest('hex'),isBusy:()=>false,
 transport:async(u,o)=>{
  const body=JSON.parse(o.body)
  requests.push({body,url:String(u),headers:o.headers})
  if(responder)return responder(body)
  return Response.json({id:body.id,ok:true,replyId:'reply-1'})
 }}
 const service=start(options)
 function state(){const q=db.prepare("SELECT * FROM state WHERE space='shop'").get();return {rev:q.rev,rows:JSON.parse(JSON.parse(q.data).reviews)}}
 function accept(params={},via='pull'){
  return service.accept('meituan',[{id:'review-1',text:'面条很好吃',star:5,createdAt:Date.now()-1000,replied:false,...params}],via)
 }
 function approval(){const {rev,rows}=state();return {id:rows[0].id,platform:rows[0].platform,confirmed:true,rev,space:'shop',text:reply}}
 return {requests,db,service,accept,state,approval,config,save,options}
}
test('新好评自动起草、提交一次、保存回执与发布记录',async t=>{
 const {service,accept,requests,state,db}=setup(t)
 assert.equal(accept(),1)
 await service.ai()
 assert.equal(requests.length,1)
 assert.equal(requests[0].url,'https://example.test/replies')
 assert.equal(requests[0].headers['Idempotency-Key'].length,64)
 assert.deepEqual(requests[0].body,{id:'review-1',text:reply})
 const row=state().rows[0]
 assert.equal(row.copy,reply)
 assert.equal(row.posted,'auto')
 assert.ok(row.sent)
 assert.equal(db.prepare('SELECT receipt FROM reply_target').get().receipt,'reply-1')
 assert.equal(accept(),0)
 await service.ai()
 assert.equal(requests.length,1)
})
test('高星风险、低星、过期或缺少来源信息、文件、已回复均不自动发送',async t=>{
 const {service,accept,requests,state}=setup(t)
 for(const [i,params] of [{text:'好吃，面里有头发'},{star:3},{createdAt:Date.now()-3600000},{createdAt:null},{replied:undefined},{replied:true},{text:'好吃但是有问题'}].entries())accept({...params,id:String(i)})
 accept({},'file')
 for(const r of state().rows)await service.ai()
 assert.equal(requests.length,0)
 assert.equal(service.publisher.status(state().rows[0].id).allowed,undefined)
})
test('确认发布核验正文、空间、版本、平台，阻止同时重复提交',async t=>{
 const {service,accept,requests,approval,state}=setup(t,'confirm')
 accept()
 await service.ai()
 assert.equal(requests.length,0)
 const params=approval(),send=service.publisher.confirm
 for(const x of [{confirmed:false},{space:'demo'},{platform:'抖音'},{rev:0},{text:'加微信返现'},{id:'1-2-3'}])assert.ok((await send({...params,...x})).error)
 const a=send(params),b=send(params)
 assert.ok((await b).error)
 assert.equal((await a).state,'sent')
 assert.equal(state().rows[0].posted,'manual')
 assert.equal(requests.length,1)
})
test('改变店铺配置、撤销发布权限、改写评价均停止发送',async t=>{
 const {service,accept,approval,config,save,db,state,requests}=setup(t,'confirm')
 accept()
 const params=approval()
 for(const setting of [{token:'other'},{token:'test',publishMode:'off'}]){
  Object.assign(config,setting);save()
  assert.ok((await service.publisher.confirm(params)).error)
 }
 config.publishMode='confirm';save()
 db.prepare("UPDATE state SET data=?").run(JSON.stringify({reviews:JSON.stringify([{...state().rows[0],text:'换过内容'}])}))
 assert.ok((await service.publisher.confirm(params)).error)
 assert.equal(requests.length,0)
})
test('超时、回执不匹配与进程中断均锁定，禁止自动重发',async t=>{
 for(const response of [()=>{throw Error('timeout')},()=>Response.json({ok:true,id:'wrong',replyId:'reply-2'})]){
  const {service,accept,approval,requests,db,options}=setup(t,'auto',response)
  accept();await service.ai()
  assert.equal(service.publisher.status(approval().id).state,'unknown')
  db.exec("UPDATE reply_target SET state='sending'")
  const restored=start(options)
  assert.equal(restored.publisher.status(approval().id).state,'unknown')
  assert.ok((await restored.publisher.confirm(approval())).error)
  await restored.ai()
  assert.equal(requests.length,1)
 }
})
test('明确拒绝留给店主，回复地址禁止跨域',async t=>{
 const {service,accept,approval,requests}=setup(t,'auto',r=>Response.json({id:r.id,ok:false,rejected:true}))
 accept();await service.ai();await service.ai()
 assert.equal(service.publisher.status(approval().id).state,'rejected')
 assert.equal(requests.length,1)
 assert.throws(()=>providerUrl({url:'https://a.test',replyUrl:'https://b.test'}))
})
test('抖音商户和评价编号保留原始精度，要求成功回执',async()=>{
 const c={type:'douyin',clientKey:'example',clientSecret:'test',accountId:'123',poiId:'7000000000000000001'}
 const result=await publish(c,'7000000000000000003',reply,'',async(u,o)=>{
  if(String(u).includes('client_token'))return Response.json({data:{access_token:'sample'}})
  assert.equal(o.method,'POST')
  assert.equal(o.headers['access-token'],'sample')
  assert.equal(String(u),'https://open.douyin.com/goodlife/v1/akte/comment/reply/')
  assert.match(o.body,/"poi_id":7000000000000000001,"rate_id":7000000000000000003/)
  return new Response('{"data":{"error_code":0,"reply_id":7000000000000000005}}')
 })
 assert.equal(result.receipt,'7000000000000000005')
 await assert.rejects(publish(c,'1e9',reply,''))
})

test('规则要求人工或只起草时，商业模式服从更严格的设置',async t=>{
 for(const [mode,action] of [['allconfirm','auto'],['draftall','auto'],['recommended','manual'],['goodonly','skip']]){
  const {service,requests,accept,state,db}=setup(t)
  accept()
  db.prepare("UPDATE state SET data=?").run(JSON.stringify({reviews:JSON.stringify(state().rows),engine:JSON.stringify({cfg:{mode},rules:[{min:4,max:5,kw:'好吃',on:true,action}]})}))
  await service.ai()
  assert.equal(requests.length,0)
 }
})
test('抖音只对查询中明确对应本店的评价自动回复，兼容秒和毫秒时间戳',async t=>{
 const {config,options}=setup(t)
 const calls=[],now=Date.now()-2000
 const app={type:'douyin',clientKey:'example2',clientSecret:'test',accountId:'123',poiId:'8001',since:config.since,publishMode:'auto'}
 fs.writeFileSync(path.join(options.dir,'自动同步.json'),JSON.stringify({douyin:app}))
 const service=start({...options,platforms:{douyin:'抖音'},transport:async(u,o)=>{
  if(String(u).includes('client_token'))return Response.json({data:{access_token:'example2'}})
  if(String(u).includes('/query/'))return Response.json({data:{error_code:0,comments:[8001,8002,undefined,8001].map((poi_id,i)=>({poi_id,comment_info:{rate_text:'面条很好吃',rate_score:5,has_merchant_reply:false,rate_id:100+i,create_time:i?now:Math.floor(now/1000)}}))}})
  calls.push(JSON.parse(o.body).rate_id)
  return Response.json({data:{error_code:0,reply_id:999}})
 }})
 service.config();await service.pull('douyin')
 for(let i=0;i<4;i++)await service.ai()
 assert.deepEqual(calls,[100,103])
})
