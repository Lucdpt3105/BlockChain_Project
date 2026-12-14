export type SeedConfig = {
  users: number;
  categories: number;
  collections: number;
  artworks: number;
  listings: number;
  sales: number;
  transfers: number;
  priceUpdates: number;
  cancellations: number;
};

function count(name: string, fallback: number, min: number, max: number): number {
  const raw = process.env[name];
  const value = raw === undefined || raw === "" ? fallback : Number(raw);
  if (!Number.isSafeInteger(value) || value < min || value > max) {
    throw new Error(`${name} phải là số nguyên từ ${min} đến ${max}.`);
  }
  return value;
}

export function seedConfig(): SeedConfig {
  const config = {
    users: count("SEED_USERS", 10, 3, 20),
    categories: count("SEED_CATEGORIES", 6, 1, 50),
    collections: count("SEED_COLLECTIONS", 8, 1, 100),
    artworks: count("SEED_ARTWORKS", 50, 1, 200),
    listings: count("SEED_LISTINGS", 30, 0, 200),
    sales: count("SEED_SALES", 20, 0, 200),
    transfers: count("SEED_TRANSFERS", 3, 0, 200),
    priceUpdates: count("SEED_PRICE_UPDATES", 5, 0, 200),
    cancellations: count("SEED_CANCELLATIONS", 3, 0, 200),
  };
  if (config.listings + config.sales > config.artworks) throw new Error("SEED_LISTINGS + SEED_SALES không được vượt SEED_ARTWORKS.");
  if (config.transfers > config.sales) throw new Error("SEED_TRANSFERS không được vượt SEED_SALES.");
  if (config.priceUpdates > config.listings || config.cancellations > config.listings) throw new Error("Số lần đổi giá hoặc hủy list không được vượt số NFT niêm yết cuối cùng.");
  return config;
}
