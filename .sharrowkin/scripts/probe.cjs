const fs = require('fs');
(async () => {
 for (const [name,url,options] of [['rpc','http://127.0.0.1:8545',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'eth_chainId',params:[]})}],['api','http://127.0.0.1:4000/health'],['client','http://127.0.0.1:3000/']]) {
 try { const r=await fetch(url,options); console.log(name,r.status,(await r.text()).slice(0,150)); } catch(e) { console.log(name,e.message); }
 }
 console.log('backend env exists:',fs.existsSync('backend/.env'));
})();
