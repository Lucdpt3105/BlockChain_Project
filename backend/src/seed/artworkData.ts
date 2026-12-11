import { createHash } from "crypto";
import sharp from "sharp";

export const artThemes = [
  { slug: "truu-tuong", name: "Trừu tượng", description: "Màu sắc và chuyển động tự do.", palette: ["#2b1a67", "#f77091", "#f9d978", "#9b8aff"] },
  { slug: "thien-nhien", name: "Thiên nhiên", description: "Phong cảnh và hình thái tự nhiên.", palette: ["#123c46", "#3ab795", "#c5e899", "#f7e8b5"] },
  { slug: "chan-dung", name: "Chân dung", description: "Những gương mặt tưởng tượng.", palette: ["#3d2446", "#e58c75", "#ffe1ae", "#865b9d"] },
  { slug: "kien-truc", name: "Kiến trúc", description: "Cấu trúc và không gian đô thị.", palette: ["#16243d", "#5275a0", "#b3d8db", "#ffca82"] },
  { slug: "vu-tru", name: "Vũ trụ", description: "Hành tinh và ánh sáng xa xôi.", palette: ["#101333", "#6545a5", "#ff9ca9", "#f7da91"] },
  { slug: "hinh-hoc", name: "Hình học", description: "Nhịp điệu của đường và khối.", palette: ["#122845", "#2eb5a0", "#f2c14d", "#e46c80"] },
] as const;

const words = ["Bình minh", "Dòng chảy", "Dấu vết", "Khoảng lặng", "Giao điểm", "Nhịp thở", "Viễn cảnh", "Ánh sáng", "Mộng du", "Chân trời"];

function randomFor(key: string) {
  let state = createHash("sha256").update(key).digest().readUInt32LE(0);
  return () => { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return state / 4294967296; };
}

export function seedArtworkDetails(index: number, runId: string) {
  const theme = artThemes[index % artThemes.length];
  const title = `${words[index % words.length]} ${theme.name} ${String(index + 1).padStart(2, "0")}`;
  return { theme, title, description: `Tác phẩm số ${index + 1} thuộc chủ đề ${theme.name.toLowerCase()}, được tạo riêng cho bộ sưu tập mẫu KRYPT trên Hardhat Local.`, style: ["Màu nước số", "Gradient", "Khối mềm", "Ánh sáng", "Cắt giấy"][index % 5], seed: `${runId}:${index}` };
}

export async function generateSeedImage(index: number, runId: string, outputPath: string): Promise<void> {
  const { theme, seed } = seedArtworkDetails(index, runId);
  const [dark, mid, light, accent] = theme.palette;
  const rand = randomFor(seed);
  const type = index % artThemes.length;
  const circles = Array.from({ length: 10 }, (_, i) => {
    const x = Math.round(rand() * 1200), y = Math.round(rand() * 900), r = Math.round(30 + rand() * 160);
    return `<circle cx="${x}" cy="${y}" r="${r}" fill="${[mid, light, accent][i % 3]}" opacity="${(0.14 + rand() * 0.32).toFixed(2)}"/>`;
  }).join("");
  const motif = type === 0 ? Array.from({ length: 7 }, (_, i) => `<ellipse cx="${Math.round(180 + rand() * 840)}" cy="${Math.round(130 + rand() * 640)}" rx="${Math.round(70 + rand() * 180)}" ry="${Math.round(35 + rand() * 130)}" fill="none" stroke="${[light, accent, mid][i % 3]}" stroke-width="${8 + i * 3}" opacity=".75" transform="rotate(${Math.round(rand() * 150)},600,450)"/>`).join("")
    : type === 1 ? `<circle cx="940" cy="210" r="110" fill="${accent}" opacity=".9"/><path d="M0 650 Q260 360 520 600 T1200 500 V900 H0Z" fill="${mid}"/><path d="M0 780 Q300 550 650 760 T1200 620 V900 H0Z" fill="${light}" opacity=".8"/>`
    : type === 2 ? `<ellipse cx="600" cy="510" rx="265" ry="315" fill="${light}"/><path d="M340 410 Q380 100 650 180 Q890 210 860 450 Q670 300 340 410Z" fill="${dark}"/><circle cx="510" cy="490" r="21" fill="${dark}"/><circle cx="700" cy="490" r="21" fill="${dark}"/><path d="M510 650 Q600 720 700 640" fill="none" stroke="${dark}" stroke-width="15" stroke-linecap="round"/>`
    : type === 3 ? Array.from({ length: 8 }, (_, i) => { const x = 70 + i * 145; const height = 230 + Math.round(rand() * 420); return `<rect x="${x}" y="${900 - height}" width="${90 + Math.round(rand() * 35)}" height="${height}" rx="8" fill="${i % 2 ? mid : light}" opacity=".9"/><path d="M${x + 20} ${940 - height}V850 M${x + 55} ${940 - height}V850" stroke="${dark}" stroke-width="9" opacity=".35"/>`; }).join("")
    : type === 4 ? `<circle cx="620" cy="465" r="235" fill="url(#planet)"/><ellipse cx="620" cy="465" rx="395" ry="105" fill="none" stroke="${accent}" stroke-width="28" transform="rotate(-25 620 465)"/><circle cx="235" cy="220" r="38" fill="${light}"/><circle cx="1030" cy="715" r="65" fill="${mid}"/>`
    : Array.from({ length: 10 }, (_, i) => { const x = Math.round(rand() * 1100), y = Math.round(rand() * 780), size = 70 + Math.round(rand() * 180); return `<polygon points="${x},${y} ${x + size},${y + Math.round(size / 3)} ${x + Math.round(size / 2)},${y + size}" fill="${[mid, light, accent][i % 3]}" opacity=".75"/>`; }).join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="900" viewBox="0 0 1200 900"><defs><linearGradient id="bg" x2="1" y2="1"><stop stop-color="${dark}"/><stop offset="1" stop-color="${mid}"/></linearGradient><radialGradient id="planet"><stop stop-color="${accent}"/><stop offset="1" stop-color="${mid}"/></radialGradient></defs><rect width="1200" height="900" fill="url(#bg)"/>${circles}${motif}<rect x="32" y="32" width="1136" height="836" rx="35" fill="none" stroke="white" stroke-opacity=".25" stroke-width="3"/></svg>`;
  await sharp(Buffer.from(svg)).png({ compressionLevel: 8 }).toFile(outputPath);
}
