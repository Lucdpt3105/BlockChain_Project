const assert = require('node:assert/strict');
const { ethers } = require('ethers');
const sharp = require('sharp');
const nftConfig = require('../src/contracts/ArtNFT.json');
const marketConfig = require('../src/contracts/ArtMarketplace.json');
const base = process.env.TEST_API_URL || 'http://127.0.0.1:4002';
const provider = new ethers.JsonRpcProvider('http://127.0.0.1:8545');
async function request(path, options = {}, status = 200) {
 const response = await fetch(base + '/api' + path, options);
 const text = await response.text();
 let data; try { data = JSON.parse(text); } catch { data = { response: text.slice(0,120) }; }
 assert.equal(response.status, status, JSON.stringify(data));
 return data;
}
const post = (token, body) => ({method:'POST', headers:{'Content-Type':'application/json', ...(token ? {Authorization:`Bearer ${token}`} : {})}, body:JSON.stringify(body)});
async function login(signer) {
 const {nonce}=await request('/auth/nonce');
 const address=await signer.getAddress();
 const origin = new URL(process.env.TEST_CLIENT_URL || 'http://127.0.0.1:3000');
 const message=`${origin.host} wants you to sign in with your Ethereum account:\n${address}\n\nSign in to ArtMarket.\n\nURI: ${origin.origin}\nVersion: 1\nChain ID: 31337\nNonce: ${nonce}\nIssued At: ${new Date().toISOString()}`;
 const signature=await signer.signMessage(message);
 const result=await request('/auth/verify',post(null,{message,signature}));
 await request('/auth/verify',post(null,{message,signature}),401);
 return result.token;
}
(async()=>{
 const seller=await provider.getSigner(1), buyer=await provider.getSigner(2);
 const tokenA=await login(seller), tokenB=await login(buyer);
 console.log('PASS SIWE two wallets; nonce replay rejected');
 await request('/auth/dev-login',post(null,{walletAddress:await seller.getAddress()}),404);
 const png=await sharp({create:{width:800,height:600,channels:3,background:'#2952e3'}}).png().toBuffer();
 const form=new FormData();form.append('image',new Blob([png],{type:'image/png'}),'integration.png');
 form.append('title','Sắc xanh · kiểm thử tích hợp');form.append('description','Tác phẩm kiểm thử cục bộ, không phải tác phẩm thương mại.');form.append('price','0.1');
 const prepared=await request('/artworks/upload',{method:'POST',headers:{Authorization:`Bearer ${tokenA}`},body:form},201);
 const id=prepared.artwork.id;
 const metadata=await fetch(prepared.metadataUri).then(r=>r.json());
 assert.equal(metadata.name,'Sắc xanh · kiểm thử tích hợp');assert.equal((await fetch(metadata.image)).status,200);
 assert.equal(metadata.external_url,prepared.thumbnailUrl);
 assert.equal((await fetch(new URL(prepared.thumbnailUrl, base))).status,200);
 assert.ok(!(await request('/artworks')).artworks.some(a=>a.id===id));
 console.log('PASS authenticated upload, image, thumbnail, metadata; pending hidden');
 const nft=new ethers.Contract(nftConfig.address,nftConfig.abi,seller);
 const market=new ethers.Contract(marketConfig.address,marketConfig.abi,seller);
 const mint=await nft.mintArtwork(await seller.getAddress(),prepared.metadataUri);await mint.wait();
 await request(`/artworks/${id}/confirm-mint`,post(tokenB,{txHash:mint.hash}),403);
 await request(`/artworks/${id}/confirm-mint`,post(tokenA,{txHash:ethers.ZeroHash}),400);
 const confirmed=await request(`/artworks/${id}/confirm-mint`,post(tokenA,{txHash:mint.hash}));
 const tokenId=confirmed.artwork.tokenId;assert.equal(confirmed.artwork.status,'DRAFT');
 await request(`/artworks/${id}/confirm-mint`,post(tokenA,{txHash:mint.hash}));
 console.log('PASS verified mint, wrong wallet/hash rejected, repeat idempotent');
 await (await nft.approve(marketConfig.address,tokenId)).wait();
 let tx=await market.listItem(nftConfig.address,tokenId,ethers.parseEther('0.1'));await tx.wait();
 assert.equal((await request(`/artworks/${id}/sync`,post(tokenA,{txHash:tx.hash}))).artwork.status,'LISTED');
 tx=await market.cancelListing(nftConfig.address,tokenId);await tx.wait();
 assert.equal((await request(`/artworks/${id}/sync`,post(tokenA,{txHash:tx.hash}))).artwork.status,'DRAFT');
 tx=await market.listItem(nftConfig.address,tokenId,ethers.parseEther('0.1'));await tx.wait();
 await request(`/artworks/${id}/sync`,post(tokenA,{txHash:tx.hash}));
 const before=await provider.send('eth_getBalance',[await seller.getAddress(),'latest']);
 tx=await market.connect(buyer).buyItem(nftConfig.address,tokenId,{value:ethers.parseEther('0.1')});await tx.wait();
 const sold=await request(`/artworks/${id}/sync`,post(tokenB,{txHash:tx.hash}));assert.equal(sold.artwork.status,'SOLD');
 await request(`/artworks/${id}/sync`,post(tokenB,{txHash:tx.hash}));
 assert.equal(await nft.ownerOf(tokenId),await buyer.getAddress());
 const after=await provider.send('eth_getBalance',[await seller.getAddress(),'latest']);assert.equal(BigInt(after)-BigInt(before),ethers.parseEther('0.0975'));
 const detail=(await request(`/artworks/${id}`)).artwork;
 assert.equal(detail.owner.walletAddress,(await buyer.getAddress()).toLowerCase());assert.equal(detail.transactions.length,1);
 assert.equal((await request('/artworks')).artworks.find(a=>a.id===id).status,'SOLD');
 console.log('PASS list/cancel/relist/buy; ownership, seller proceeds, single history record and gallery match chain');
 // No explicit sync for this last listing: gallery must recover missed events.
 await (await nft.connect(buyer).approve(marketConfig.address,tokenId)).wait();
 await (await market.connect(buyer).listItem(nftConfig.address,tokenId,ethers.parseEther('0.2'))).wait();
 assert.equal((await request('/artworks')).artworks.find(a=>a.id===id).status,'LISTED');
 console.log('PASS gallery reconciliation without explicit sync');
 console.log(`INTEGRATION PASSED: artwork ${id}, token #${tokenId}. Local test artwork retained for visual inspection.`);
 await provider.destroy();
})().catch(async e=>{console.error(e);await provider.destroy();process.exitCode=1;});
