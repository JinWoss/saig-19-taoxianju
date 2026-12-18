'use strict'
const {DOMParser}=require('./xml')
function toHalf(s){return String(s??'').replace(/[０-９Ａ-Ｚａ-ｚ]/g,c=>String.fromCharCode(c.charCodeAt(0)-0xFEE0)).replace(/：/g,':').replace(/　/g,' ')}
const SEVERE_RE=/头发|异物|拉肚子|腹泻|变质|过期|虫子|蟑螂|苍蝇|不卫生|上吐下泻|馊|异味|医院|食物中毒|呕吐|吃坏|发霉|生蛆|玻璃渣|钢丝/;
const HARD_RE=/头发|异物|拉肚子|腹泻|变质|过期|虫子|蟑螂|苍蝇|不卫生|上吐下泻|馊|异味|医院|食物中毒|呕吐|吃坏|发霉|生蛆|玻璃渣|钢丝|退款|投诉|举报|赔偿|食品安全/;
function isSevere(text){return SEVERE_RE.test(String(text||''))}
function isHardManual(text){return HARD_RE.test(String(text||''))}
function bannedHit(text){
  const raw=toHalf(String(text||''));
  const compact=raw.replace(/[\s\-_.·•|/\\]+/g,'');
  const rules=[
    [/删(除|掉)?评|删(除|掉)?评价/,'删评'],[/改(成|掉)?评|修改评价|改成五星|改成好评/,'改评'],
    [/返现|返钱|返款|退钱给|好评返|五星返|晒图返/,'返现/返钱'],[/红包/,'红包'],
    [/加微信|微信号|加我微|v信|威信|vx/i,'微信号/加微信'],
    [/最好吃|全网第一|第一名|行业第一|最正宗|最佳|顶级|绝无仅有|独一无二/,'极限词']];
  for(const [re,label] of rules)if(re.test(compact))return label;
  const digits=raw.replace(/(?<=\d)[\s\-_.·](?=\d)/g,'');
  if(/1[3-9]\d{9}/.test(digits))return '手机号';
  return null}
function mask(s){
  let t=toHalf(String(s??''));
  t=t.replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g,'邮箱已打码');
  t=t.replace(/\d{6}[\s\-]?\d{8}[\s\-]?\d{3}[\dXx]/g,'身份证已打码');
  t=t.replace(/\d{15}(?!\d)/g,'身份证已打码');
  t=t.replace(/1[3-9](?:[\s\-_.·]?\d){9}/g,'手机号已打码');
  t=t.replace(/0\d{2,3}[\s\-]\d{7,8}(?:[\s\-](?:转|分机)?\d{1,6})?/g,'座机已打码');
  t=t.replace(/(?:qq|QQ|Q号|扣扣)\s*[:：是为]?\s*\d{5,12}/g,'QQ已打码');
  t=t.replace(/(?:微信号|vx|VX|V信|威信)\s*[:：是为]?\s*[^\s，。；,;、]+/gi,'微信已打码');
  t=t.replace(/微信\s*[:：是为]\s*[^\s，。；,;、]+/g,'微信已打码');
  return t}
function parseStarLine(line){let s=toHalf(String(line||'').trim());
  const cn={'一':1,'二':2,'三':3,'四':4,'五':5};
  let m=s.match(/^\[?\s*([1-5一二三四五])\s*(?:星|分)(?:\.0)?\s*\]?\s*[:：、.\-]?\s*(.*)$/);
  if(m)return{star:cn[m[1]]||+m[1],text:m[2]};
  m=s.match(/^(★{1,5})\s*[:：]?\s*(.*)$/);if(m)return{star:m[1].length,text:m[2]};
  m=s.match(/^(?:评分|星级)\s*[:：]?\s*([1-5一二三四五])\s*(?:星|分)?\s*[:：]?\s*(.*)$/);
  if(m)return{star:cn[m[1]]||+m[1],text:m[2]};
  m=s.match(/^([1-5])\.0\s*(?:星|分)?\s*[:：]\s*(.*)$/);if(m)return{star:+m[1],text:m[2]};
  return{star:0,text:s}}
const names={bad:'差评',mid:'中评',good:'好评'}
function classify(star,s){
let x=s.replace(/[\s，,。！!]/g,'').replace(/没什么异味|没有异味|没有头发|没有异物|没有虫子|没洒|没漏|不腥|不咸|不油|不坨|不慢|不难吃/g,'不错')
let risk=HARD_RE.test(x)||/虫卵|吃出虫|吃到虫|塑料片|肚子疼|肚子痛|食物有问题|吃完吐|发酸了|酸臭|吃出毛|有毛发/.test(x)
let strong=/难吃|不太好吃|不好吃|不推荐|失望|再也不|差评|太差|没法吃|吃不了|不满意|不新鲜|踩雷|恶心|无法下咽|不会再|别买|不干净|极差|真差|差劲|糟糕|无语|垃圾|不值|避雷|不敢吃|不想再|非常差|不如以前|没有收到|翻车|差到|太糟|特别差|好难吃|难以下咽|不会回购|再也不会|不想吃|态度恶劣|吃不下|敷衍/.test(x)
let neg=/太咸|齁|太油|太贵|太辣|坨|凉了|冷了|凉透|腥味|太腥|好慢|太慢|超时|迟到|漏了|送错|少送|忘放|没给|没放|没送|漏送|漏餐|撒了|洒|破了|缩水|份量少|分量少|没熟|没煮透|态度差|没人理|两小时|一个小时|太久|等了很久|很差|少给|少放|漏发|漏放|漏装|送来是凉的|冷冰冰|凉的|结成一团|不好喝|吃着不舒服|不香|不热情|没味道/.test(x)
let pos=/好吃|好评|很棒|不错|好香|好评如潮|很赞|给个赞|超赞|挺好|非常好|很好|超好|真好|很快|速度快|配送快|口感好|棒极了|性价比高|好评|满意|很香|真香|鲜香|酱香|味道香|鱼籽香|热情|筋道|劲道|推荐|回购|再来|还会点|绝了|很赞|很快|热乎|新鲜|好评|足量|量足|喜欢|好极了|太棒|好喝|值得|满分|给力|美味|完美|很快|很爽|好吃到|好吃得|棒棒|好$/.test(x)
let mixed=/有点|稍微|稍有|偏咸|偏辣|略|一般|还行|凑合|普通|中规中矩|还可以|马马虎虎|就是|但是|美中不足/.test(x)
let t=risk||star===1||star===2||strong||neg&&/好得很|真棒啊|厉害了|好极了/.test(x)?'bad':star===3?'mid':neg?mixed||pos?'mid':'bad':star>=4?'good':mixed?'mid':pos?'good':'mid'
return {t,risk,why:risk?'涉及卫生或售后，优先人工核实':star&&star<=2?'低星评价，需人工跟进':strong?'明显不满，优先于星级':neg?'正文含体验问题':star?star+' 星分档':mixed?'保留意见':pos?'正面表达':'情绪不明确，建议复核'}}
const issues=[
[/漏了|没给|没放|没送|送错|少送|漏送|漏餐|忘放|少了.*份|没有收到|漏掉/,'餐品核对','对照小票逐项核对餐品和随单用品'],
[/洒|撒了|渗漏|漏汤|破了|袋子里|漏出来/,'包装洒漏','检查盒盖密封和装袋时的摆放'],
[/坨|结块|成团|成饼/,'面条结团','核对拌面到出餐的间隔，看看酱和面是否需要分装'],
[/凉|冷了|不热了/,'餐品温度','查一下打包和交接时间，看看保温环节哪里能改'],
[/排队|等了|小时|分钟|超时|太慢|出餐慢|迟到|插队/,'等候时间','核对出餐顺序和交接时间'],
[/咸|齁/,'咸淡','复核每碗酱料的用量，尽量把咸淡调得更合适'],
[/油|腻/,'油量','请后厨复核每份酱里的用油量'],
[/硬|没煮透|没熟/,'面条软硬','请后厨复核煮面的时间和火候'],
[/腥|不习惯/,'鱼籽口感','和后厨核对鱼籽的处理和调味'],
[/辣/,'辣度','检查辣度备注和调料分量'],
[/分量|份量|缩水|少了|量少|时多时少/,'分量','核对出餐称量和菜单标注'],
[/态度|怼|没人理|不热情|服务|电话没人接/,'服务沟通','找当班同事了解当时的沟通情况'],
[/价格|太贵|涨价|小贵/,'定价','对照菜单检查价格和份量说明'],
[/座位|拼桌/,'用餐空间','看看高峰时段怎样安排座位更合适']]
const praises=[[/鱼籽/,'您喜欢鱼籽拌进面里的口感，我们听了真高兴'],[/烧梅|烧麦/,'很高兴这份烧梅合您的口味'],[/筋道|劲道/,'您喜欢面条的嚼劲，煮面的师傅听了会很开心'],[/热情|服务/,'谢谢您肯定店里的服务，这句夸奖也想让当班的伙伴听到'],[/份量|量足/,'这份量能让您吃得满足，我们也安心'],[/酸豆角/,'很高兴这口酸豆角搭配拌面正合您的意'],[/出餐快|送得快|很快/,'没让您久等就好，感谢认可这次的速度'],[/回购|常来/,'谢谢您又来光顾，老朋友的支持格外暖心'],[/辣/,'辣度正合您的口味就好'],[/酱香|酱/,'很开心您喜欢这口酱香'],[/价格/,'谢谢您认可这碗面的性价比']]
function baseDraft(r,v=0){
let {risk,t}=classify(r.star,r.text),s=r.text.replace(/不腥|没洒|没漏|不咸|不油|不坨|不辣|没有洒/g,'');t=r.t||t
let prefix=['很抱歉这次没让您吃得舒心。','这次体验让您失望了，对不起。','给您添麻烦了，实在抱歉。'][v]
if(risk)return prefix+(/退款|举报|投诉|赔偿/.test(s)&&!SEVERE_RE.test(s)?'关于您的售后诉求，店主会核对订单并通过平台跟进。':'您反映的情况我们很重视，店主会核查当班制作和打包记录。')+'方便的话，请通过平台订单页私信门店，公开区无需留下个人信息。'
let a=issues.filter(i=>i[0].test(s)).slice(0,2)
if(t==='good'){
let line=praises.find(x=>x[0].test(s))?.[1]||'很高兴这一餐合您的心意'
return ['谢谢您给陶仙居捎话！'+line+'。','您这句肯定我们收到了。'+line+'，下次见！',line+'。谢谢您特地抽时间写下感受，祝今天一切顺心！'][v]+(/排队|等久/.test(s)?'也谢谢您的耐心等候，我们会留意出餐节奏。':'')}
let start=t==='bad'?prefix:['谢谢您认真提意见。','感谢您把感受告诉我们。','谢谢您愿意说说这一餐。'][v]
if(/漏了|没给|没放|送错|漏送|少送/.test(s)){
let item=/烧梅|烧麦/.test(s)?'烧梅':/筷子/.test(s)?'筷子':/饮料/.test(s)?'饮料':'随单物品'
return start+'您提到的'+item+'，我们会对照订单逐项查打包记录。'+(/没人接/.test(s)?'也很抱歉没能及时接听。':'')+'麻烦您从订单页私信门店，方便我们跟进处理。'}
if(/洒|撒了|漏汤/.test(s))return start+'餐品送到时洒了，收拾起来也费心。我们会检查盒盖和装袋固定方式。'+(/坨|凉/.test(s)?'面条的口感和温度也会一起核查。':'')+'请从订单页联系店里跟进。'
if(/坨|成团|成饼/.test(s))return start+'面条结在一起，确实影响口感。我们会查一下出餐到交接的时间，'+(/凉|冷/.test(s)?'也会检查保温环节。':'看看酱和面分装能否改善。')
if(!a.length)return start+['方便的话，能在平台私信里说说哪一点最影响体验吗？店里想对着具体问题改。','您对口味、分量或服务有什么建议，都可以通过平台私信告诉店主。','我们想弄清楚这次哪里没做好，欢迎在订单页私信补充细节。'][v]
return start+'关于'+a.map(x=>x[1]).join('和')+'，我们会'+a.map(x=>x[2]).join('，也会')+'。'+(/漏了|漏送|少送|没给|洒了|送错/.test(s)?'请从平台订单页联系门店，方便我们核实处理。':'')}
function scrub(s){return mask(s).replace(/(?:收货人|联系人|姓名|地址|住址|订单号|单号|电话|手机号|微信|尾号)\s*[:：]?\s*[^，,。；;\s]+|[\u4e00-\u9fa5]{1,3}(?:先生|女士|小姐)|(?:\d[\s._-]*){6,}|[\u4e00-\u9fa5]{1,8}(?:小区|街道|大道|路)\d+号\S*/g,'[已隐藏]')}
function block(s){let x=s.normalize('NFKC').replace(/[\s\p{P}\p{Cf}]/gu,'')
return !s.trim()?'草稿不能为空':bannedHit(s)||bannedHit(x)||(/已打码|已隐藏|微信|电话|手机号|订单号|门牌|收货人|先生|女士|小姐|QQ|地址|小区|栋|单元|室号|@|邮箱|尾号|[0-9]{4}|[零一二三四五六七八九幺]{6}|https?|www|路\d+号/i.test(x)||scrub(s)!==toHalf(s)?'疑似个人信息':/好评|五星|5星|刷单|返利|改一下评价|删除评价|删掉评价|修改星级|改星|免费送|送券|补偿您|已经退款/.test(x)?'诱导评价或未核实承诺':'')}
const platformMap={'美团':'美团样式','饿了么':'饿了么','抖音':'抖音','大众点评':'大众点评样式','高德':'高德样式','Google':'Google','店主导入':'店主导入'}
const platformName=p=>String(p||'').replace(/样式$/,'')
function guessPlatform(s){let a=[[/大众点评|点评网|dianping/i,'大众点评'],[/美团|meituan/i,'美团'],[/饿了么|饿了吗|饿了麼|ele[. ]?me/i,'饿了么'],[/抖音|douyin/i,'抖音'],[/高德|amap/i,'高德'],[/google/i,'Google'],[/店主导入/,'店主导入']].filter(t=>t[0].test(s))
return a.length===1?platformMap[a[0][1]]:''}
function splitTable(s,delim){
let table=[],a=[],v='',q=false
function push(){if(a.length>=300)throw Error('列数过多，请只保留评价相关列');a.push(v.trim());v=''}
function end(){push();if(a.some(Boolean))table.push(a);if(table.length>10000)throw Error('请拆分为更小的文件');a=[]}
for(let i=0;i<s.length;i++){let ch=s[i]
if(q){if(ch==='"'){if(s[i+1]==='"'){i++;v+='"'}else q=false}else v+=ch}
else if(ch==='"'&&!v)q=true
else if(ch===delim)push()
else if(ch==='\r'||ch==='\n'){if(ch==='\r'&&s[i+1]==='\n')i++;end()}else v+=ch}
if(q)throw Error('引号未闭合，请检查文件');end();return table}
function textTable(s,ext){
s=s.replace(/^\ufeff/,'')
if(ext==='csv'||ext==='tsv'||s.includes('\t'))return splitTable(s,ext==='tsv'||s.split(/\r?\n/)[0].includes('\t')?'\t':',')
if(/^(平台|评价平台|星级|评分|评价内容|评价ID|平台名称)[,]/i.test(s.trim()))return splitTable(s,',')
return s.split(/\r?\n/).filter(t=>t.trim()).map(s=>[s.trim()])}
async function xlsxTables(buf){
const b=new Uint8Array(buf),view=new DataView(buf),u16=i=>view.getUint16(i,true),u32=i=>view.getUint32(i,true),dec=new TextDecoder()
let end=b.length-22
while(end>=Math.max(0,b.length-65557)&&u32(end)!==0x06054b50)end--
if(end<0||u32(end)!==0x06054b50||u16(end+10)>3000)throw Error('不是有效的 XLSX，请另存为 CSV')
let dirs=new Map(),budget=20000000
for(let i=0,p=u32(end+16);i<u16(end+10);i++){
if(u32(p)!==0x02014b50)throw Error('无法读取工作簿目录')
let len=u16(p+28),name=dec.decode(b.subarray(p+46,p+46+len))
dirs.set(name,{method:u16(p+10),size:u32(p+24),packed:u32(p+20),p:u32(p+42)})
p+=46+len+u16(p+30)+u16(p+32)}
async function xml(name){let f=dirs.get(name)
if(!f||f.size>budget||![0,8].includes(f.method))throw Error('工作簿过大或加密，请导出 CSV')
let p=f.p+30+u16(f.p+26)+u16(f.p+28),bytes=b.subarray(p,p+f.packed)
if(f.method===8){let stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(),out=new Uint8Array(f.size),k=0
for(;;){let {value,done}=await stream.read();if(done)break;if(k+value.length>out.length){await stream.cancel();throw Error('压缩数据不完整')}out.set(value,k);k+=value.length}bytes=out}
if(bytes.length!==f.size)throw Error('文件内容不完整')
budget-=bytes.length;let t=dec.decode(bytes);if(/<!DOCTYPE|<!ENTITY/i.test(t))throw Error('请改用 CSV')
let doc=new DOMParser().parseFromString(t,'application/xml');if(doc.getElementsByTagName('parsererror').length)throw Error('表格格式有误');return doc}
const els=(n,k)=>Array.from(n.getElementsByTagNameNS('*',k)),rich=n=>els(n,'t').map(t=>t.textContent).join('')
let ss=dirs.has('xl/sharedStrings.xml')?els(await xml('xl/sharedStrings.xml'),'si').map(rich):[]
let refs=new Map(els(await xml('xl/_rels/workbook.xml.rels'),'Relationship').map(n=>[n.getAttribute('Id'),n.getAttribute('Target')]))
let result=[]
for(let node of els(await xml('xl/workbook.xml'),'sheet')){
if(/hidden/i.test(node.getAttribute('state')))continue
let ref=refs.get(node.getAttribute('r:id'));if(!ref||!ref.includes('worksheets/'))continue
let path=ref.startsWith('/')?ref.slice(1):'xl/'+ref.replace(/^\.\//,''),doc=await xml(path),table=[]
for(let row of els(doc,'row')){let cells=[]
for(let c of els(row,'c')){let col=(c.getAttribute('r')||'').match(/^[A-Z]+/)?.[0],idx=col?[...col].reduce((a,t)=>26*a+t.charCodeAt(0)-64,0)-1:cells.length
if(idx>=300)continue
let type=c.getAttribute('t'),v=els(c,'v')[0]?.textContent||''
cells[idx]=String(type==='s'?ss[+v]||'':type==='inlineStr'?rich(c):v).trim()}
if(cells.some(Boolean))table.push(cells);if(table.length>10000)throw Error('表格过大，请拆分后再试')}
if(table.length)result.push([node.getAttribute('name'),table])}
if(!result.length)throw Error('没有可读取的工作表');return result}
const fieldNames={
text:/^(用户|客户|买家|顾客|消费者|食客|顾客的|用户的|订单|商户|外卖|商品|店铺)?(评价|评论|点评|评语|留言|反馈)(文本|详情|正文|内容|描述|原文|信息)?$|^(评价文字|内容|正文|文字内容|review|reviewtext|comment|text|content|commentcontent|reviewcontent)$/,
star:/^(综合|顾客|客户|用户|商家|商户|商品|总体|店铺|订单|评价|评论|餐品|商家评价)?(评分|星级|星数|分数|打分|星|得分)$|^(总分|评价分值|评价等级|评分星级|星级评分|star|stars|rating|score)$/,
platform:/^(所属|来源|评价|评论|渠道|订单|业务)?平台(名称)?$|^(来源|平台来源|渠道|评价来源|platform|source)$/,
rid:/^(评价|评论|点评)(id|编号|唯一码|号)$|^(reviewid|commentid)$/,
date:/^(评价|评论|点评|发布|创建|提交)(日期|时间)$|^(时间|日期|date|reviewtime|createdat)$/,
shop:/^(门店|店铺|分店|商家)(名称|名|id)?$|^(store|shop)$/}
function headerOf(line){let h={}
line.forEach((s,i)=>{let k=String(s).normalize('NFKC').toLowerCase().replace(/\([^)]*\)|[\s_*-]/g,'');for(let key in fieldNames)if(fieldNames[key].test(k)&&h[key]===undefined)h[key]=i})
return h}
function starVal(x){let t=String(x||'').normalize('NFKC').trim()
if(!t||/^(未评分|无|无星级|0|--|-)$/.test(t))return 0
if(/^[1-5](\.0+)?(分|星)?$/.test(t))return +t[0]
if(/^[一二三四五](星|分)?$/.test(t))return '一二三四五'.indexOf(t[0])+1
if(/^[★⭐]{1,5}☆*$/.test(t))return t.replaceAll('☆','').length
if(/^(好评|中评|差评)$/.test(t))return {好评:5,中评:3,差评:1}[t]
return -1}
function tableSource(name,table,source='',plain=false){
let guess=source||guessPlatform(name),h={},start=0,out=[],cause=[],noSource=0
for(let i=0;i<Math.min(12,table.length);i++){let a=headerOf(table[i]);if(a.text!=null&&(table[i].length>1||i===0)){h=a;start=i+1;break}}
let isHead=h.text!=null
if(!isHead&&table[0]?.length>1&&Object.keys(headerOf(table[0])).length)throw Error('没有识别评价内容列，请将列名改为“评价内容”')
for(let i=start;i<table.length;i++){
let line=table[i],text,star=0,platform='',ref=''
if(isHead){
text=line[h.text]||'';star=starVal(line[h.star]);platform=guessPlatform(line[h.platform]||'')
if(line[h.rid])ref=['id',line[h.shop]||'',line[h.rid]]
else if(line[h.date]||line[h.shop])ref=['time',line[h.shop]||'',line[h.date]||'']
}else if(line.length===1){let s=line[0]||'',prefix=s.match(/^\s*(美团外卖|美团|饿了么|抖音|大众点评|高德|Google)[\s:：|,，]+(.+)$/i);if(prefix){platform=guessPlatform(prefix[1]);s=prefix[2]}
let p=parseStarLine(s);text=p.text;star=p.star
}else if(line.length===2&&starVal(line[0])>=0){star=starVal(line[0]);text=line[1]}
else if(line.length===2&&guessPlatform(line[0])){platform=guessPlatform(line[0]);let p=parseStarLine(line[1]);text=p.text;star=p.star}
else if(line.length===3&&guessPlatform(line[0])){platform=guessPlatform(line[0]);star=starVal(line[1]);text=line[2]}
else{cause.push(i+1+' 行列名不明');continue}
text=scrub(text||'').trim()
if(!text||text.length>2000||star<0){cause.push((i+1)+' 行'+(!text?'无正文':star<0?'星级格式不支持':'正文超长'));continue}
if(!platform)noSource++
out.push({text,star,platform,ref})}
if(!out.length)throw Error(cause[0]||'没有找到评价，请核对表头')
return {name,guess:noSource&&h.platform!=null&&!source?'':guess,out,cause,noSource,override:false,plain}}
function fingerprint(value){let a=2166136261,b=5381;for(let c of JSON.stringify(value)){a=Math.imul(a^c.charCodeAt(0),16777619);b=Math.imul(b,33)^c.charCodeAt(0)}return (a>>>0).toString(36)+'-'+(b>>>0).toString(36)}
function reviewKey(r){return JSON.stringify([r.platform,r.importTag||(r.feed?r.id:[r.star,r.text.trim()])])}
module.exports={classify,baseDraft,block,names,tableSource,textTable,xlsxTables,scrub,reviewKey,fingerprint}