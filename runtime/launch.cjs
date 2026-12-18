const url='http://127.0.0.1:19319/'
async function check(){try{return (await fetch(url+'shop/rev',{headers:{'X-Shop':'1'},signal:AbortSignal.timeout(1500)})).ok}catch{return false}}
async function launch(){
 if(!await check()){require('./server.cjs');await new Promise(r=>setTimeout(r,1200))}
 if(!await check())throw Error('服务未启动，请检查端口 19319')
 console.log('店铺服务正在运行。请保留此窗口。电脑地址 '+url)
 require('node:child_process').execFile('explorer.exe',[url],{windowsHide:true},()=>{})
}
launch()
