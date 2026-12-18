import "dotenv/config";
import { createHash } from "crypto";
import { promises as fs } from "fs";
import os from "os";
import path from "path";
import { prisma } from "../config/prisma";
import { uploadFileToIPFS, uploadJSONToIPFS } from "../config/pinata";
import { processArtworkImage } from "../common/utils/imageProcessor";
import { fingerprint } from "../modules/artworks/verification";
import { seedThemes as artThemes, artworkTheme, artworkSource, sourceDescription, sourceMetadata, avatarBio, downloadSeedImage, ensureSeedAvatar } from "./sourceImages";

// A separate namespace from the Hardhat seed, stable across restarts and reruns.
function demoId(kind: string, index: number): string {
  const hash = createHash("sha256").update(`exhibition-demo-v1:${kind}:${index}`).digest("hex");
  return `${hash.slice(0, 8)}-${hash.slice(8, 12)}-4${hash.slice(13, 16)}-a${hash.slice(17, 20)}-${hash.slice(20, 32)}`;
}

export async function seedExhibition(count = Number(process.env.SEED_EXHIBITION_ARTWORKS || 24)) {
  if (!Number.isInteger(count) || count < 1 || count > 200) throw new Error("SEED_EXHIBITION_ARTWORKS must be an integer from 1 to 200.");
  if (process.env.NODE_ENV === "production" && (!process.env.PINATA_API_KEY || !process.env.PINATA_SECRET_API_KEY || process.env.PINATA_API_KEY === "your_pinata_api_key")) {
    throw new Error("Production exhibition seed requires Pinata credentials.");
  }
  // Test storage and pHash before creating database records or uploading files.
  const temp = await fs.mkdtemp(path.join(os.tmpdir(), "artmarket-exhibition-"));
  let created = 0;
  try {
    // Run separately so reruns can also fill missing demo avatars.
    for (let index = 0; index < Math.min(count, artThemes.length); index++) {
      const artist = await prisma.user.upsert({ where: { id: demoId("artist", index) }, update: {}, create: {
        id: demoId("artist", index), username: `ArtMarket Demo ${index + 1}`, bio: avatarBio(index),
      } });
      // An optional portrait must not prevent creating the exhibition itself.
      // Rerunning the seed will retry portraits for users without an avatar.
      try { await ensureSeedAvatar(artist, index); }
      catch (error) {
        console.warn(`[Exhibition seed] Avatar ${index + 1} skipped: ${error instanceof Error ? error.message : String(error)}`);
      }
      if (!artist.bio || artist.bio === "Hồ sơ mẫu cho bộ sưu tập trưng bày ArtMarket.") {
        await prisma.user.updateMany({ where: { id: artist.id, bio: artist.bio }, data: { bio: avatarBio(index) } });
      }
    }
    for (let index = 0; index < count; index++) {
      const id = demoId("artwork", index);
      if (await prisma.artwork.findUnique({ where: { id }, select: { id: true } })) continue;
      const themeIndex = index % artThemes.length;
      const theme = artworkTheme(index);
      const source = artworkSource(index);
      const { title } = source;
      const description = sourceDescription(index);
      const original = path.join(temp, `${id}.png`);
      let thumbnailPath: string | undefined;
      try {
        await downloadSeedImage(source.imageUrl, original);
        const { sha256, pHash, algorithmVersion } = await fingerprint(original);
        const processed = await processArtworkImage(original, `${id}-${path.basename(temp)}.png`);
        thumbnailPath = processed.thumbnailPath;
        const originalIpfsCid = await uploadFileToIPFS(original, title);
        const thumbnailUrl = await uploadFileToIPFS(thumbnailPath, `${title} preview`);
        const metadataIpfsCid = await uploadJSONToIPFS({ name: title, description, image: originalIpfsCid, external_url: thumbnailUrl, ...sourceMetadata(index) }, title);
        const inserted = await prisma.$transaction(async tx => {
          const artist = await tx.user.findUniqueOrThrow({ where: { id: demoId("artist", themeIndex) } });
          const category = await tx.category.upsert({ where: { slug: theme.slug }, update: {}, create: { slug: theme.slug, name: theme.name, description: theme.description } });
          const collection = await tx.collection.upsert({ where: { id: demoId("collection", themeIndex) }, update: {}, create: {
            id: demoId("collection", themeIndex), name: `Trưng bày mẫu ${themeIndex + 1}`, ownerId: artist.id,
            description: "Bộ sưu tập demo gồm các tác phẩm trưng bày miễn phí.",
          } });
          const result = await tx.artwork.createMany({ skipDuplicates: true, data: [{
            id, title, description, price: "0", status: "DRAFT", tokenId: null,
            originalIpfsCid, thumbnailUrl, metadataIpfsCid,
            artistId: artist.id, ownerId: artist.id, categoryId: category.id, collectionId: collection.id,
          }] });
          if (result.count) await tx.artworkFingerprint.create({ data: { artworkId: id, sha256, pHash, algorithmVersion } });
          return result.count;
        });
        created += inserted;
        console.log(`[Exhibition seed] ${index + 1}/${count}: ${title}`);
      } finally {
        await fs.unlink(original).catch(() => undefined);
        if (thumbnailPath) await fs.unlink(thumbnailPath).catch(() => undefined);
      }
    }
  } finally { await fs.rm(temp, { recursive: true, force: true }); }
  console.log(`[Exhibition seed] Created ${created}, skipped ${count - created}. No NFTs or blockchain transactions.`);
  return { created, skipped: count - created };
}

if (require.main === module) {
  seedExhibition().catch(error => { console.error(`[Exhibition seed] ${error.message}`); process.exitCode = 1; })
    .finally(() => prisma.$disconnect());
}
