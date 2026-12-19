// 评委预览使用隔离的内存数据，不访问门店接口。
const fs=require('node:fs')
const html=fs.readFileSync('runtime/index.html','utf8')
  .replace("connect-src 'self'","connect-src 'none'")
  .replace('</style>','#gen,#style,#p6,#bar button:nth-child(7),#exitBtn,#pairBtn,#mode,#webtools,.platlinks,#p3>p,#p7>details,#p3>h3,#nowSync{display:none!important}#sync{background:#fff1d9;color:#724312;font-weight:bold}#net{color:#724312!important}#bar button:nth-child(8){display:none}#p0 h1{font-size:22px}</style>')
  .replace('门店协作版','SAIG 19 评委演示')
  .replace('<button onclick="helpBox()">使用说明</button>','<button class="push" onclick="simulateBad()">模拟新差评</button><button onclick="simulateFlow()">自动回复试跑</button><button onclick="location.reload()">重置演示</button>')
  .replace('＋ 多平台导入','试导入')
  .replace('只导入已获授权的评价。','演示专用，请仅导入虚构内容。')
  .replace('自动接收与起草','演示数据')
  .replace("if(location.hash){let code=location.hash.slice(1);history.replaceState(null,'','/');await api('pair',{},code)}","")
  .replace("mode=location.search.includes('space=demo')?'demo':'shop'","mode='demo'")
  .replace(/async function api\(url,data,code\)[\s\S]*?async function flush/,()=>[
    'let sample={rev:0,desktop:false,data:{}}',
    'async function api(url,data){',
    " if(url==='demo/rev')return {rev:sample.rev}",
    " if(url!=='demo')throw Error('仅门店版支持')",
    " if(data)sample={rev:sample.rev+1,data:structuredClone(data.data),desktop:false}",
    ' return structuredClone(sample)}',
    "function online(){net('SAIG 19　·　50 条模拟评价　｜　规则草稿演示，刷新重置。AI 和平台接入请使用门店版。')}",
    'async function flush'].join('\n'))
  .replace('if(location.search.includes(\'monitor=1\'))pane(7);','')
  .replace("if(new URLSearchParams(location.search).get('import')==='1')openImport()","if(new URLSearchParams(location.search).get('import')==='1')openImport()")
  .replace(/window.onbeforeunload=e=>\{if\(dirty\|\|busy\).*$/m,'')
  .replace("function goPlatform(){","function goPlatform(){return msg('演示不跳转商家后台。');")
  .replace('平台后台 ↗','模拟环境')
  .replace("请在平台核对后发布","模拟内容，请勿对外发布")
  .replace('已在平台发布，登记','模拟发布登记')
  .replace('已复制，尚未登记。请到商家后台发布后再登记。','仅供演示，禁止将模拟内容发到真实平台。')
fs.mkdirSync('docs',{recursive:true})
fs.writeFileSync('docs/index.html',html)
fs.writeFileSync('docs/.nojekyll','')

