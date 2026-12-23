const fs=require('fs');const path=require('path');
fs.mkdirSync(path.resolve(__dirname,'../dist/contracts'),{recursive:true});
for(const name of ['ArtNFT','ArtMarketplace']) fs.copyFileSync(path.resolve(__dirname,`../src/contracts/${name}.json`),path.resolve(__dirname,`../dist/contracts/${name}.json`));
fs.copyFileSync(path.resolve(__dirname,'../src/modules/artworks/phash.py'),path.resolve(__dirname,'../dist/modules/artworks/phash.py'));
fs.copyFileSync(
  path.resolve(__dirname, '../src/modules/auth/artkrypt-logo.png'),
  path.resolve(__dirname, '../dist/modules/auth/artkrypt-logo.png'),
);
