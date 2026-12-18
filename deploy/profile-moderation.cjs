// Run after: cd backend; npm run build
// Synthetic images only. This measures model resources, not classification accuracy.
const { createRequire } = require('node:module');
const path = require('node:path');
const backendRequire = createRequire(path.resolve(__dirname, '../backend/package.json'));
const sharp = backendRequire('sharp');
process.env.MODERATION_MAX_CONCURRENT = '1';
const { moderateContent } = backendRequire('./dist/modules/artworks/contentModeration');

(async () => {
  const image = await sharp({ create: {
    width: 1024, height: 1024, channels: 3, background: { r: 90, g: 130, b: 170 },
  } }).png().toBuffer();
  for (let run = 1; run <= 3; run++) {
    const start = Date.now();
    const result = await moderateContent(image);
    console.log(JSON.stringify({
      run, model: result.modelName, status: result.status, elapsedMs: Date.now() - start,
      rssMiB: Math.round(process.memoryUsage().rss / 1048576),
      peakRssMiB: Math.round(process.resourceUsage().maxRSS / 1024),
    }));
    if (result.status === 'FAILED') process.exitCode = 1;
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
