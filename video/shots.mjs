import puppeteer from "/home/hatch/workspace/chrome-local/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js";
const exe="/home/hatch/workspace/makefun-best-game-01/.shot-tools/chrome/linux-157.0.8103.78/chrome-linux64/chrome";
const out="/home/hatch/workspace/contextcon-nevertwice/video/";
const b=await puppeteer.launch({executablePath:exe,headless:true,args:["--no-sandbox","--disable-gpu","--window-size=1280,720"]});
const p=await b.newPage(); await p.setViewport({width:1280,height:720});
await p.goto("http://localhost:4173/",{waitUntil:"networkidle0"});
await new Promise(r=>setTimeout(r,600));
await p.screenshot({path:out+"shot-tour-top.png"});
await p.evaluate(()=>window.scrollTo(0,520)); await new Promise(r=>setTimeout(r,400));
await p.screenshot({path:out+"shot-tour-memory.png"});
async function solve(text,agent,name){
 await p.evaluate(()=>window.scrollTo(0,0));
 await p.$eval("#text",(el,v)=>el.value=v,text);
 await p.$eval("#agent",(el,v)=>el.value=v,agent);
 await p.evaluate(()=>solve());
 await new Promise(r=>setTimeout(r,700));
 await p.screenshot({path:out+name});
 const t=await p.$eval("#out",el=>el.innerText); console.log(name,"::",t.replace(/\n/g," | ").slice(0,300));
}
await solve("Payment callbacks failing signature check after we changed the secret, orders not confirmed","agent-citra","shot-reused-webhook.png");
await solve("Database requests timing out, connection pool exhausted under load","agent-dodi","shot-learned-db.png");
await solve("Pool exhausted again, database timeouts at peak traffic","agent-citra","shot-reused-pool.png");
await solve("Quantum flux capacitor overheating in the warp core","agent-dodi","shot-escalated.png");
await p.evaluate(()=>window.scrollTo(0,520)); await new Promise(r=>setTimeout(r,400));
await p.screenshot({path:out+"shot-traces.png"});
await b.close(); console.log("shots done");
