// Maintainer utility: refresh the public-domain source manifest.
// Does not access the application database or Pinata.
const fs = require('node:fs');
const path = require('node:path');
const catalogPath = path.resolve(__dirname, '../src/seed/sources.json');
const headers = { 'User-Agent': 'ArtMarketDemo/1.0 (public-domain educational seed)' };
async function json(url) {
  const response = await fetch(url, { headers, signal: AbortSignal.timeout(30000) });
  if (!response.ok) throw new Error(`${response.status}: ${url}`);
  return response.json();
}
async function main() {
  const portraits = [
    ['Claude Monet', 'Claude Monet 1899 Nadar.jpg'],
    ['Berthe Morisot', 'Berthe Morisot, 1875.jpg'],
    ['Mary Cassatt', '1914 Mary Cassatt.jpg'],
    ['Pierre-Auguste Renoir', 'Renoir, Pierre-Auguste, by Dornac, BNF Gallica.jpg'],
    ['Edgar Degas', 'Edgar Degas (1834-1917).jpg'],
    ['Édouard Manet', 'Édouard Manet, en buste, de face - Nadar.jpg'],
  ];
  const avatars = [];
  for (const [person, file] of portraits) {
    const url = new URL('https://commons.wikimedia.org/w/api.php');
    url.search = new URLSearchParams({ action: 'query', format: 'json', titles: `File:${file}`, prop: 'imageinfo', iiprop: 'url|extmetadata' });
    const result = await json(url);
    const image = Object.values(result.query.pages)[0].imageinfo?.[0];
    if (image?.extmetadata?.LicenseShortName?.value !== 'Public domain') throw new Error(`Portrait is not public domain: ${file}`);
    const imageUrl = new URL(image.url); imageUrl.search = '';
    avatars.push({ person, photographer: image.extmetadata.Artist?.value.replace(/<[^>]*>/g, '').replace(/(?:Unknown author)+/g, 'Unknown photographer').trim(), imageUrl: imageUrl.href, sourceUrl: image.descriptionurl, license: 'Public domain' });
  }
  const result = await json('https://openaccess-api.clevelandart.org/api/artworks/?type=Painting&cc0=1&has_image=1&limit=1000');
  const candidates = result.data.filter(item => item.share_license_status === 'CC0' && item.images?.web?.url);
  const artworks = candidates.slice(0, 200).map(item => ({
    id: String(item.id), title: item.title,
    artist: item.creators.map(creator => creator.description || creator.name).join('; ') || 'Unknown artist',
    date: item.creation_date || '', medium: item.technique || '',
    imageUrl: item.images.web.url, sourceUrl: item.url,
    license: 'CC0-1.0', institution: 'The Cleveland Museum of Art',
    theme: /portrait|mrs\.|miss |lady|nathaniel|gentleman|woman|girl|boy|man with/i.test(item.title) ? 'portrait'
      : /still life|fruit/i.test(item.title) ? 'still life'
      : /flower|rose|peony|peonies|lilies/i.test(item.title) ? 'flowers'
      : /landscape|river|lake|sea|mountain|forest|woods|valley|coast|sunset|sunrise|snow|brook|autumn|spring/i.test(item.title) ? 'landscape'
      : /city|street|church|cathedral|venice|village|bridge/i.test(item.title) ? 'city' : 'painting',
  }));
  if (artworks.length !== 200) throw new Error('Not enough CC0 paintings.');
  fs.writeFileSync(catalogPath, JSON.stringify({ avatars, artworks }, null, 2) + '\n');
  console.log(`[Sources] Saved ${artworks.length} paintings and ${avatars.length} photographic portraits.`);
}
main().catch(error => { console.error(error); process.exitCode = 1; });
