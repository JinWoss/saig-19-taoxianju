'use strict'
// 使用平台返回的原始数字字符串，防止 JSON 中的大整数丢失精度。
async function request(url,opts,fn=fetch){
 const r=await fn(url,{...opts,redirect:'error',signal:AbortSignal.timeout(15000)})
 if(!r.ok)throw Error('HTTP '+r.status)
 const str=await r.text()
 if(str.length>5000000)throw Error('响应过大')
 return JSON.parse(str,(k,v,c)=>typeof v==='number'&&Number.isInteger(v)&&!Number.isSafeInteger(v)?c.source:v)
}
let token,expires=0,tokenKey
async function access(c,fn){
 if(!c.clientKey||!c.clientSecret||!c.accountId)throw Error('请补全抖音应用配置')
 if(!token||expires<Date.now()||tokenKey!==c.clientKey){
  const j=await request('https://open.douyin.com/oauth/client_token/',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({client_key:c.clientKey,client_secret:c.clientSecret,grant_type:'client_credential'})},fn)
  if(!j.data?.access_token)throw Error('抖音授权失败')
  token=j.data.access_token;tokenKey=c.clientKey;expires=Date.now()+Math.max(30,Number(j.data.expires_in||7200)-300)*1000
 }
 return token
}
async function douyin(c,cursor,fn=fetch){
 const accessToken=await access(c,fn)
 let now=Math.floor(Date.now()/1000)
 let start=cursor.start||Math.max(now-89*86400,(cursor.last||now-Math.max(1,Math.min(89,+c.days||1))*86400)-180)
 let end=cursor.end||now
 let u=new URL('https://open.douyin.com/goodlife/v1/akte/comment/query/')
 u.search=new URLSearchParams({account_id:c.accountId,count:'50',cursor:cursor.page||'0',start_time:start,end_time:end,consume_status:cursor.consume||0})
 if(c.poiId){if(!/^\d+$/.test(c.poiId))throw Error('门店编号格式不正确');u.searchParams.set('poi_id_list','['+c.poiId+']')}
 const headers={'access-token':accessToken,'content-type':'application/json'}
 if(c.rootAccount)headers['Rpc-Transit-Life-Account']=c.rootAccount
 let {data:d,extra}=await request(u,{headers},fn)
 let err=d?.error_code||extra?.error_code
 if([2190002,2190008].includes(+err))expires=0
 if(err||!Array.isArray(d?.comments))throw Error('抖音接口错误 '+(Number(err)||0))
 const rows=d.comments.filter(i=>!i.poi_id||String(i.poi_id)===c.poiId).map(i=>i.comment_info&&{...i.comment_info,poiVerified:!!i.poi_id&&String(i.poi_id)===c.poiId}).filter(t=>t&&!t.has_merchant_reply&&t.rate_text?.trim()).map(t=>({id:String(t.rate_id??''),text:t.rate_text,star:[1,2,3,4,5].includes(+t.rate_score)?+t.rate_score:0,poiVerified:t.poiVerified,createdAt:Number(t.create_time)*(Number(t.create_time)<1e11?1000:1),replied:t.has_merchant_reply}))
 if(d.has_more&&(!d.cursor||String(d.cursor)===String(cursor.page||'0')))throw Error('分页游标未更新')
 let next=d.has_more?{start,end,consume:cursor.consume||0,page:String(d.cursor)}:cursor.consume?{last:end}:{start,end,consume:1}
 return {rows,next,more:!!next.start}
}
async function provider(c,cursor,fn=fetch){
 let u=new URL(c.url)
 if(u.protocol!=='https:'&&!(u.protocol==='http:'&&u.hostname==='127.0.0.1'))throw Error('只接受 HTTPS 或本机服务')
 if(u.username||u.password||!c.token)throw Error('请配置服务商令牌')
 u.searchParams.set('cursor',cursor.page||'');u.searchParams.set('limit','100')
 const j=await request(u,{headers:{Authorization:'Bearer '+c.token}},fn)
 if(!Array.isArray(j.reviews)||j.reviews.length>100||typeof j.nextCursor!=='string'||j.nextCursor.length>2048||j.hasMore&&j.nextCursor===(cursor.page||''))throw Error('服务商格式不匹配')
 return {rows:j.reviews,next:{page:j.nextCursor},more:!!j.hasMore}
}

// Keep platform Int64 values exact, including those above Number.MAX_SAFE_INTEGER.
function int64(v){
 if(typeof v!=='string'||!/^[1-9]\d{0,18}$/.test(v)||BigInt(v)>9223372036854775807n)throw Error('编号格式错误')
 return v
}
function providerUrl(c){
 const u=new URL(c.replyUrl)
 if(u.origin!==new URL(c.url).origin||u.username||u.password||u.hash||
    !(u.protocol==='https:'||(u.protocol==='http:'&&u.hostname==='127.0.0.1')))
   throw Error('回复地址应与取数地址同源')
 return u
}
async function publish(c,reviewId,text,key,fn=fetch){
 if(c.type==='douyin'){
  const poi=int64(c.poiId),rate=int64(reviewId)
  const headers={'access-token':await access(c,fn),'content-type':'application/json'}
  if(c.rootAccount)headers['Rpc-Transit-Life-Account']=c.rootAccount
  const body='{"account_id":'+JSON.stringify(String(c.accountId))+',"poi_id":'+poi+',"rate_id":'+rate+',"text":'+JSON.stringify(text)+'}'
  const j=await request('https://open.douyin.com/goodlife/v1/akte/comment/reply/',{method:'POST',headers,body},fn)
  const code=j.data?.error_code||j.extra?.error_code
  if([2190002,2190008].includes(+code))expires=0
  if([2100005,2190002,2190004,2190008,2119001,2119003,2119005,4000001,4000002].includes(+code))return {rejected:true,reason:'抖音错误码 '+Number(code)}
  if(j.data?.error_code!==0||j.extra?.error_code||!j.data.reply_id)throw Error('无法确认回执')
  return {receipt:int64(String(j.data.reply_id))}
 }
 if(c.type!=='provider')throw Error('未配置接口')
 const headers={Authorization:'Bearer '+c.token,'Content-Type':'application/json','Idempotency-Key':key}
 const j=await request(providerUrl(c),{method:'POST',headers,body:JSON.stringify({id:reviewId,text})},fn)
 if(j.ok===false&&j.rejected===true&&j.id===reviewId)return {rejected:true,reason:'服务商明确拒绝'}
 if(j.ok!==true||typeof j.replyId!=='string'||!j.replyId.trim()||j.replyId.length>200||j.id!==reviewId)
   throw Error('无法确认回执')
 return {receipt:j.replyId}
}
module.exports={douyin,provider,publish,providerUrl,int64}
