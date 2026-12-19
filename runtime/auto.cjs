'use strict'
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto')
const {classify,baseDraft,block,names,tableSource,textTable,xlsxTables,scrub,reviewKey,fingerprint}=require('./shared.cjs')
const connectors=require('./connectors.cjs')
module.exports=function start({db,dir,generate,platforms,privacy,hash,isBusy,transport}){
 const cfgFile=path.join(dir,'自动同步.json'),inbox=path.resolve(dir,'..','自动收件箱')
 const keys=Object.keys(platforms),folder=k=>path.join(inbox,platforms[k].replace('样式',''))
 for(const k of keys)fs.mkdirSync(folder(k),{recursive:true})
 if(!fs.existsSync(cfgFile))fs.writeFileSync(cfgFile,JSON.stringify({meituan:{},eleme:{},douyin:{},dianping:{}},null,2))
 db.exec('CREATE TABLE IF NOT EXISTS auto_meta(k TEXT PRIMARY KEY,v TEXT); CREATE TABLE IF NOT EXISTS auto_job(id TEXT PRIMARY KEY,rank INTEGER, tries INTEGER DEFAULT 0,due INTEGER DEFAULT 0, reply TEXT, note TEXT);')
 const get=(k,f)=>JSON.parse(db.prepare('SELECT v FROM auto_meta WHERE k=?').get(k)?.v??JSON.stringify(f))
 const set=(k,v)=>db.prepare('INSERT OR REPLACE INTO auto_meta VALUES(?,?)').run(k,JSON.stringify(v))
 const read=()=>{let s=db.prepare("SELECT * FROM state WHERE space='shop'").get(),data=JSON.parse(s?.data||'{}');return {rev:s?.rev||0,data,rows:JSON.parse(data.reviews||'[]')}}
 const stats=get('stats',{}),setting=get('setting',{ai:true,watch:true,pull:true})
 const report=(k,x)=>{stats[k]={...stats[k],...x};set('stats',stats)}
 function enqueue(r){
   if(!r.sent&&!r.copy&&!r.edit)db.prepare('INSERT OR IGNORE INTO auto_job(id,rank) VALUES(?,?)').run(r.id,classify(r.star,r.text).t==='bad'?1:0)
 }
 function edited(before,after){
   const old=new Set(before.map(r=>r.id)),ids=new Set(after.map(r=>r.id))
   for(const r of after)if(!old.has(r.id))enqueue(r)
   for(const r of before)if(!ids.has(r.id))db.prepare('DELETE FROM auto_job WHERE id=?').run(r.id)
 }
 function accept(k,items,via){
   config()
   const targets=new Map()
   const {rev,data,rows}=read(),seen=new Set(rows.map(reviewKey)),byId=new Set(rows.map(r=>r.id)),added=[]
   for(const a of items){
    if(!a||typeof a.text!=='string'||!a.text.trim()||a.text.length>2000||!Number.isInteger(a.star)||a.star<0||a.star>5)throw Error('内容或星级格式不正确')
    const api=via!=='file'
    if(api&&(typeof a.id!=='string'||!a.id.trim()||a.id.length>500))throw Error('缺少评价编号')
    const id=api?hash(k+'|'+a.id).slice(0,24).split('').map(c=>parseInt(c,16)).join('-'):Array.from(crypto.randomBytes(16)).join('-')
    const r={id,star:a.star,text:api?privacy(scrub(a.text.trim())):scrub(a.text.trim()),time:Date.now(),platform:platforms[k],via}
    if(api){r.feed=k;r.importTag=fingerprint(['id','',a.id])}
    else if(a.ref)r.importTag=fingerprint(a.ref[0]==='id'?a.ref:[...a.ref,r.star,r.text])
    if(byId.has(id)||seen.has(reviewKey(r)))continue
    byId.add(id);seen.add(reviewKey(r));added.push(r);if(api)targets.set(id,a)
   }
   if(added.length){
    data.reviews=JSON.stringify(added.concat(rows))
    if(JSON.stringify(data).length>10500000||added.length>2000)throw Error('容量不足或单批超过两千条')
    db.exec('BEGIN IMMEDIATE')
    try{
      db.prepare("INSERT OR REPLACE INTO state VALUES('shop',?,?)").run(rev+1,JSON.stringify(data))
      for(const r of added){enqueue(r);if(r.feed)publisher.attach(r,targets.get(r.id),cfg[k])}
      db.exec('COMMIT')
    }catch(e){db.exec('ROLLBACK');throw e}
   }
   report(k,{[via]:Date.now(),[via+'Count']:added.length})
   return added.length
 }
 let scanning=false,files=new Map(),signals={},activePull=new Set(),nextAt={},errors={},aiRunning=false
 async function scan(){
   if(scanning||!setting.watch)return
   scanning=true
   try{for(const k of keys){
    let err='',count=0
    try{
     const folderPath=folder(k)
     if(fs.lstatSync(folderPath).isSymbolicLink())throw Error()
     for(const f of fs.readdirSync(folderPath,{withFileTypes:true})){
      if(!f.isFile()||/^[.~]/.test(f.name))continue
      const file=path.join(folderPath,f.name),key='file:'+hash(file)
      try{
       let st=fs.statSync(file),sig=st.size+'-'+st.mtimeMs
       if(get(key,null)===sig)continue
       if(!/\.(txt|csv|tsv|xlsx)$/i.test(f.name)){err='存在不支持的文件格式';continue}
       if(files.get(file)!==sig){files.set(file,sig);continue}
       if(!st.size||st.size>12500000)throw Error()
       let buf=fs.readFileSync(file),sheets,ext=f.name.split('.').pop().toLowerCase()
       if(ext==='xlsx')sheets=await xlsxTables(buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.byteLength))
       else{let s;try{s=new TextDecoder('utf-8',{fatal:true}).decode(buf)}catch{s=new TextDecoder('gb18030').decode(buf)}
        if(s.includes('\0'))throw Error()
        sheets=[['',textTable(s,ext)]]}
       let items=[]
       for(let [n,t] of sheets){let a=tableSource(n,t,platforms[k]);if(a.cause.length||a.out.some(r=>r.platform&&r.platform!==platforms[k]))throw Error();items.push(...a.out)}
       let end=fs.statSync(file)
       if(sig!==end.size+'-'+end.mtimeMs||!setting.watch)continue
       accept(k,items,'file');set(key,sig);count++
      }catch{err='有文件未入库，请核对格式、平台或容量，修正后重新保存'}
     }
    }catch{err='目录无法读取，请重建平台子目录'}
    if(err!==signals[k]||count)report(k,{fileError:err})
    signals[k]=err
   }}finally{scanning=false}
 }
 let cfg={},cfgError=false
 function config(){try{let v=JSON.parse(fs.readFileSync(cfgFile,'utf8').replace(/^\uFEFF/,''));if(!v||typeof v!=='object')throw Error();cfg=v;cfgError=false}catch{cfgError=true;cfg={}}}
 const publisher=require('./publish.cjs')({db,read,hash,config:k=>{config();return cfg[k]},transport})
 function configured(k){return cfg[k]?.type==='provider'||k==='douyin'&&cfg[k]?.type==='douyin'}
 async function pull(k){
   let c=cfg[k]
   if(!configured(k)||activePull.has(k)||!setting.pull||Date.now()<(nextAt[k]||0))return
   activePull.add(k)
   try{
    const ck='cursor:'+hash(JSON.stringify([k,c.type,c.url,c.accountId,c.poiId,c.clientKey]))
    let result=await connectors[c.type](c,get(ck,{}),transport)
    if(!setting.pull||JSON.stringify(cfg[k])!==JSON.stringify(c))return
    accept(k,result.rows,'pull');set(ck,result.next);report(k,{pullError:''});errors[k]=0
    nextAt[k]=Date.now()+(result.more?1000:Math.max(30,Math.min(3600,+c.seconds||60))*1000)
   }catch(e){
    errors[k]=(errors[k]||0)+1
    nextAt[k]=Date.now()+Math.min(900,30*2**Math.min(5,errors[k]-1))*1000
    report(k,{pullError:/^(HTTP \d+|抖音接口错误 \d+|抖音授权失败|服务商格式不匹配|请补全抖音应用配置|分页游标未更新|容量不足或单批超过两千条)$/.test(e.message)?e.message:'取数失败，请核对网络、配置或接口格式'})
   }finally{activePull.delete(k)}
 }
 function tick(){config();scan().catch(()=>{});for(let k of keys)pull(k).catch(()=>{})}
 async function ai(){
   if(!setting.ai||aiRunning||isBusy())return
   const j=db.prepare('SELECT * FROM auto_job WHERE reply IS NULL AND tries<3 AND due<=? ORDER BY rank DESC,rowid ASC LIMIT 1').get(Date.now())
   if(!j)return
   let r=read().rows.find(r=>r.id===j.id)
   if(!r||r.edit||r.copy||r.sent){db.prepare('DELETE FROM auto_job WHERE id=?').run(j.id);return}
   aiRunning=true
   try{
    let ans
    await generate({text:r.text,tone:names[r.t||classify(r.star,r.text).t],plan:classify(r.star,r.text).risk?'诚恳致歉，请通过平台私信核实。不得断言原因。':(r.t||classify(r.star,r.text).t)==='good'?'感谢顾客提到的具体优点，不引导改评。':'回应具体细节，说明准备核对什么，不推卸责任。',style:['自然亲切中文','诚恳简洁中文','口语简短中文'][j.tries]},x=>{ans=x})
    if(!ans?.reply||ans.reply===baseDraft(r)||block(ans.reply)||/正在(核|查|联系|处理|反馈|调整)|请您再次确认|(已|刚才|刚刚)经?(查|核|确|通知|处理|反馈|联系|帮|安排|提醒|解决|改|向|为|重新|加强)|补发|保证|绝对|一定会|经核实|确认了|退费|赔偿/.test(ans.reply))throw Error()
    let latest=read().rows.find(x=>x.id===r.id)
    if(!latest||latest.edit||latest.sent||latest.copy||latest.text!==r.text)return
    db.prepare('UPDATE auto_job SET reply=?,note=NULL WHERE id=?').run(ans.reply,j.id)
    if(setting.ai)await publisher.automatic(j.id,ans.reply).catch(()=>{/* Never retry a publish as part of drafting. */})
   }catch{
    db.prepare('UPDATE auto_job SET tries=tries+1,due=?,note=? WHERE id=?').run(Date.now()+10000*(j.tries+1),'待人工核实',j.id)
   }finally{aiRunning=false}
 }
 function state(){
   const jobs=db.prepare('SELECT count(*) AS total,count(reply) AS ready,coalesce(sum(tries>=3),0) AS failed FROM auto_job').get()
   return {setting,jobs,delivery:publisher.summary(),cfgError,sources:Object.fromEntries(keys.map(k=>[k,{...stats[k],publishMode:cfg[k]?.publishMode||'off',linked:configured(k),pulling:activePull.has(k),next:nextAt[k]||0}]))}
 }
 function control(x){
   if(x.action==='sync'){nextAt={};tick()}
   else if(x.action==='retry')db.exec('UPDATE auto_job SET tries=0,due=0 WHERE tries>=3 AND reply IS NULL')
   else if(['watch','pull','ai'].includes(x.action)&&typeof x.on==='boolean'){setting[x.action]=x.on;set('setting',setting);tick()}
   else throw Error()
   return state()
 }
 function draft(id){return db.prepare('SELECT reply,tries FROM auto_job WHERE id=?').get(id)||{}}
 function startTimers(){tick();setInterval(tick,3500).unref();setInterval(()=>ai().catch(()=>{}),1600).unref()}
 return {publisher,accept,edited,scan,control,state,draft,startTimers,ai,pull,config}
}


