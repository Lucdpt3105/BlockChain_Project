export function formatEthPrice(value) {
  const raw = String(value ?? "").trim();
  if (!/^\d+(?:\.\d+)?$/.test(raw)) return raw;
  const [wholeRaw, fractionRaw = ""] = raw.split(".");
  const whole = wholeRaw.replace(/^0+(?=\d)/, "");
  const fraction = fractionRaw.replace(/0+$/, "");
  if (!fraction) return whole;
  const firstDigit = fraction.search(/[1-9]/);
  if (whole === "0" && firstDigit >= 6) return "<0.000001";
  const digits = whole !== "0" ? 4 : Math.max(4, Math.min(6, firstDigit + 3));
  const visible = fraction.slice(0, firstDigit >= digits ? firstDigit + 1 : digits).replace(/0+$/, "");
  return `${whole}.${visible}`;
}
