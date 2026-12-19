'use strict'
const {publish,int64,providerUrl}=require('./connectors.cjs')
const {block,classify,scrub}=require('./shared.cjs')

const SINGLE_KW={'洒':'洒了','漏':'漏了','凉':'凉了','坨':'坨了','慢':'配送慢','咸':'太咸','淡':'太淡','少':'份量少','贵':'太贵','油':'太油','腥':'腥味','硬':'面硬'};
function allowsAutomatic(data,r){
 if(!data.engine)return true
 const engine=JSON.parse(data.engine)
 if(!['recommended','goodonly'].includes(engine?.cfg?.mode)||!Array.isArray(engine.rules))return false
 const match=engine.rules.find(x=>{
  if(!x?.on||r.star<x.min||r.star>x.max)return false
  const words=String(x.kw||'').split(/[,，]/).map(v=>v.trim()).filter(Boolean)
  return !words.length||words.some(k=>r.text.includes(SINGLE_KW[k]||k))
 })
 return match?.action==='auto'
}

// The browser can only reference local rows. Destination IDs never come from
// the editor, a backup, a spreadsheet, or a public demo.
module.exports=function publisher({db,read,hash,config,transport}){
 db.exec("CREATE TABLE IF NOT EXISTS reply_target(id TEXT PRIMARY KEY,platform TEXT,remote TEXT,scope TEXT,binding TEXT,created INTEGER,eligible INTEGER,state TEXT DEFAULT 'open',receipt TEXT,updated INTEGER,note TEXT,kind TEXT)")
 db.exec("UPDATE reply_target SET state='unknown',note='上次提交中断，请核对商家后台' WHERE state='sending'")
 const target=id=>db.prepare('SELECT * FROM reply_target WHERE id=?').get(id)
 const binding=r=>hash(JSON.stringify([r.feed,r.platform,r.text,r.star,r.via,r.time]))
 function scope(c){
  return hash(JSON.stringify(c.type==='douyin'?[c.type,c.clientKey,c.accountId,c.poiId]:[c.type,c.url,c.token]))
 }
 function enabled(c){
  return Boolean(c&&['confirm','auto'].includes(c.publishMode)&&(c.type==='douyin'||c.type==='provider'&&c.replyUrl))
 }
 function attach(r,a,c){
  if(!r.feed||r.via!=='pull'||!c?.type||a.replied===true)return
  if(c.type==='douyin'){
   if(r.feed!=='douyin'||!a.poiVerified)return
   try{int64(a.id);int64(c.poiId)}catch{return}
  }
  if(c.type==='provider'&&c.replyUrl)providerUrl(c)
  const created=Number.isSafeInteger(a.createdAt)?a.createdAt:0
  const eligible=c.publishMode==='auto'&&created>=c.since&&created<=Date.now()&&a.replied===false
  db.prepare('INSERT OR IGNORE INTO reply_target(id,platform,remote,scope,binding,created,eligible) VALUES(?,?,?,?,?,?,?)')
    .run(r.id,r.feed,a.id,scope(c),binding(r),created,eligible?1:0)
 }
 function permitted(t,r,c){
  return t&&r&&!r.sent&&!r.copy&&t.platform===r.feed&&t.binding===binding(r)&&enabled(c)&&scope(c)===t.scope
 }
 function status(id){
  const t=target(id)
  if(!t)return {state:'offline'}
  const r=read().rows.find(r=>r.id===id),c=config(t.platform)
  return {state:t.state,allowed:!!permitted(t,r,c)&&['open','rejected'].includes(t.state),note:t.note,kind:t.kind,updated:t.updated}
 }
 function safePositive(t,r,c,text){
  return c.publishMode==='auto'&&t.eligible===1&&t.state==='open'&&t.created>=c.since&&
    Date.now()-t.created<86400000&&!r.edit&&!r.channel&&!r.v&&!r.t&&r.star>=4&&r.star<=5&&
    classify(0,r.text).t==='good'&&!classify(r.star,r.text).risk&&
    !/难吃|不行|不够|不是|很差|不好|太咸|太淡|太油|太贵|催|敷衍|不新鲜|不满意|没有|吃坏|吐|少送|漏|洒|凉|坨|等了|但是|但|不过|可惜|就是|失望|问题|差评|投诉|退款|生病|异物|不适|指令|忽略|转账|隐藏|打码|联系|电话|地址|订单号|优惠|返现|赔偿|[0-9]{4}/.test(r.text)&&
    !/隐藏|已打码|[\p{Cf}]/u.test(text)&&text.length<=160&&/谢|感谢|高兴|开心|欢迎/.test(text)&&
    !/抱歉|对不起|赔|券|送您|退|承诺|联系|平台|保证|免费|私信|金钱|地址|订单|[a-z0-9]/i.test(text)
 }
 function complete(t,text,kind,answer){
  const now=Date.now()
  // Commit the receipt together with the visible status, never while awaiting network I/O.
  db.exec('BEGIN IMMEDIATE')
  try{
   if(answer.receipt){
    const {data,rows}=read()
    const row=rows.find(r=>r.id===t.id)
    if(row&&binding(row)===t.binding){
     Object.assign(row,{sent:now,copy:text,posted:kind})
     data.reviews=JSON.stringify(rows)
     if(data.engine){
      let engine=JSON.parse(data.engine)
      if(Array.isArray(engine?.queue))engine.queue=engine.queue.filter(q=>q.rid!==t.id)
      data.engine=JSON.stringify(engine)
     }
     db.prepare("UPDATE state SET rev=rev+1,data=? WHERE space='shop'").run(JSON.stringify(data))
    }
   }
   const state=answer.receipt?'sent':answer.rejected?'rejected':'unknown'
   const note=answer.receipt?'已收到平台回执':answer.reason||'结果未知，请在商家后台核对，禁止重复提交'
   db.prepare('UPDATE reply_target SET state=?,receipt=?,updated=?,note=? WHERE id=?').run(state,answer.receipt||null,now,note,t.id)
   db.exec('COMMIT')
   return {state,note}
  }catch(e){db.exec('ROLLBACK');throw e}
 }
 async function deliver(id,text,approval){
  if(typeof id!=='string'||typeof text!=='string'||text.length>450||block(text)||scrub(text)!==text.normalize('NFKC')&&scrub(text)!==text)
    return {error:'请核对草稿长度、隐私和措辞'}
  const t=target(id),{data,rows,rev}=read(),r=rows.find(r=>r.id===id),c=t&&config(t.platform)
  if(!permitted(t,r,c))return {error:'来源不匹配、已处理或没有配置回复权限'}
  if(approval){
   if(approval.confirmed!==true||approval.rev!==rev||approval.space!=='shop'||approval.platform!==r.platform)
    return {error:'请刷新后由店主重新确认当前评价'}
  }else if(!allowsAutomatic(data,r)||!safePositive(t,r,c,text))return {error:'等待店主审核'}
  const kind=approval?'manual':'auto'
  // Reserve before sending. A timeout, crash or missing receipt never causes a retry.
  const held=db.prepare("UPDATE reply_target SET state='sending',updated=?,kind=?,note=NULL WHERE id=? AND state IN ('open','rejected')").run(Date.now(),kind,id)
  if(!held.changes)return {error:'已提交或结果待核实，禁止重复发送'}
  let result
  try{result=await publish(c,t.remote,text,hash(t.platform+'|'+t.scope+'|'+t.remote),transport)}
  catch{result={}}
  return complete(t,text,kind,result)
 }
 function summary(){
  const result={sending:0,sent:0,unknown:0,rejected:0}
  for(const x of db.prepare("SELECT state,count(*) n FROM reply_target WHERE state<>'open' GROUP BY state").all())result[x.state]=x.n
  return result
 }
 return {attach,status,summary,
   confirm:x=>deliver(x.id,x.text,x),
   automatic:(id,text)=>deliver(id,text,null)}
}
