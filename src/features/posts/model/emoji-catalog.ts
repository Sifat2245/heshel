import data from "./emoji-catalog-data.json";

// Derived from https://www.unicode.org/Public/18.0.0/emoji/emoji-test.txt.
// Fully-qualified sequences and standalone components are included.
// The Unicode License V3 ships in public/licenses/unicode-v3.txt.
export interface Emoji {
  symbol: string;
  label: string;
}

const normalizeSearch = (text: string) => text.toLowerCase().normalize("NFD")
  .replace(/\p{Diacritic}/gu, "").replace(/['’]/g, "").replace(/[-_]/g, " ");

const groups = data.map(({ title, items }) => ({
  title: title === "Component" ? "Skin Tones & Hair" : title,
  items: items.map(([symbol, label, keywords]) => ({
    symbol,
    label,
    searchText: normalizeSearch(`${symbol} ${label} ${keywords ?? ""}`),
  })),
}));

const emojis = groups.flatMap(({ items }) => items);
export const emojiBySymbol = new Map(emojis.map((emoji) => [emoji.symbol, emoji]));

const hasTone = (symbol: string) => /[🏻-🏿]/u.test(symbol) && !/^[🏻-🏿]$/u.test(symbol);
const unmodified = (symbol: string) => symbol.replace(/[🏻-🏿\uFE0F]/gu, "");
const neutral = emojis.filter(({ symbol }) => !hasTone(symbol));
const neutralBySymbol = new Map(neutral.map((emoji) => [unmodified(emoji.symbol), emoji]));
const neutralByLabel = new Map(neutral.map((emoji) => [emoji.label, emoji]));
const baseByVariant = new Map<string, Emoji>();
const variantsByBase = new Map<string, Emoji[]>();

for (const emoji of emojis) {
  if (!hasTone(emoji.symbol)) continue;
  const [name, description] = emoji.label.split(": ", 2);
  const traits = description?.split(", ").filter((trait) => !trait.endsWith("skin tone"));
  const neutralLabel = traits?.length && !traits.every((trait) => trait === "person")
    ? `${name}: ${traits.join(", ")}`
    : name;
  const base = neutralBySymbol.get(unmodified(emoji.symbol)) ?? neutralByLabel.get(neutralLabel);
  if (!base) continue;
  baseByVariant.set(emoji.symbol, base);
  const variants = variantsByBase.get(base.symbol);
  if (variants) variants.push(emoji);
  else variantsByBase.set(base.symbol, [base, emoji]);
}

export const emojiGroups = groups.map(({ title, items }) => ({
  title,
  items: items.filter(({ symbol }) => !baseByVariant.has(symbol)),
}));

export function emojiSkinTones(symbol: string): Emoji[] | undefined {
  return variantsByBase.get(baseByVariant.get(symbol)?.symbol ?? symbol);
}

export function searchEmojis(query: string): Emoji[] {
  const terms = normalizeSearch(query).trim().split(/\s+/).filter(Boolean);
  if (!terms.length) return [];
  const matches = emojis.filter(({ searchText }) => terms.every((term) => searchText.includes(term)));
  const matchingSymbols = new Set(matches.map(({ symbol }) => symbol));
  return matches.filter(({ symbol }) => {
    const base = baseByVariant.get(symbol);
    return !base || !matchingSymbols.has(base.symbol);
  });
}
