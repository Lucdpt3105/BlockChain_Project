import "dotenv/config";
import { prisma } from "../config/prisma";
import { migrateDemoAvatarsToCloudinary } from "./sourceImages";

migrateDemoAvatarsToCloudinary()
  .then(result => console.log(`[Demo avatars] Found ${result.found}; migrated ${result.migrated}; skipped ${result.skipped}.`))
  .catch(error => { console.error(`[Demo avatars] ${error instanceof Error ? error.message : String(error)}`); process.exitCode = 1; })
  .finally(() => prisma.$disconnect());
