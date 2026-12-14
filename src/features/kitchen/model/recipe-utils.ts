export type Recipe = {
  id: string;
  title?: string;
  image?: string;
  caption?: string;
  postType?: string;
  isCommentDisabled?: boolean;
  servings?: number;
  preparationTime?: number;
  cookingTime?: number;
  cuisine?: string;
  author?: { id?: string; name?: string; image?: string };
  ingredients?: (
    | string
    | { name?: string; text?: string; quantity?: string; unit?: string }
  )[];
  instructions?: (string | { title?: string; details?: string })[];
};

export const ingredientText = (
  item: NonNullable<Recipe["ingredients"]>[number],
) =>
  typeof item === "string"
    ? item
    : item.text ||
      [item.quantity, item.unit, item.name].filter(Boolean).join(" ");
export const recipeTime = (recipe: Recipe) =>
  Number(recipe.preparationTime || recipe.cookingTime || 0);
export function recipeStep(step: NonNullable<Recipe["instructions"]>[number], fallbackTitle = "") {
  if (typeof step === "string") {
    try {
      const parsed = JSON.parse(step);
      if (parsed && typeof parsed === "object" && ("title" in parsed || "details" in parsed)) {
        return { title: parsed.title || fallbackTitle, details: parsed.details || "" };
      }
    } catch {
      // Plain text instruction
    }
    return { title: fallbackTitle, details: step };
  }
  return { title: step?.title || fallbackTitle, details: step?.details || "" };
}
export const recipeSteps = (recipe: Recipe) =>
  (recipe.instructions || [])
    .map((step, index) => recipeStep(step, `Step ${index + 1}`))
    .filter((step) => step.details && step.details.trim());


const fractions: Record<string, number> = {
  "¼": 0.25,
  "½": 0.5,
  "¾": 0.75,
  "⅓": 1 / 3,
  "⅔": 2 / 3,
  "⅛": 0.125,
};
export function scaleIngredient(text: string, factor: number) {
  if (factor === 1 || !Number.isFinite(factor) || factor <= 0) return text;
  const match = text.match(
    /^(\d+\s+\d+\/\d+|\d+\/\d+|\d+\s*[¼½¾⅓⅔⅛]|\d+(?:\.\d+)?|[¼½¾⅓⅔⅛])(?=\s|$|[a-zA-Z])/,
  );
  if (!match) return text;
  const quantity = match[1].split(" ").reduce((sum, part) => {
    const mixed = part.match(/^(\d+)([¼½¾⅓⅔⅛])$/);
    if (mixed) return sum + Number(mixed[1]) + fractions[mixed[2]];
    if (part in fractions) return sum + fractions[part];
    const [a, b] = part.split("/").map(Number);
    return sum + (part.includes("/") ? (b > 0 ? a / b : NaN) : a);
  }, 0);
  if (!Number.isFinite(quantity)) return text;
  return `${Number((quantity * factor).toFixed(2))}${text.slice(match[0].length)}`;
}

const pantryAliases: Readonly<Record<string, string>> = Object.fromEntries(
  [
    ["potato", "আলু", "potatoes"],
    ["garlic", "রসুন", "garlic cloves"],
    ["tomato", "টমেটো", "tomatoes"],
    ["onion", "পেঁয়াজ", "পেয়াজ", "onions"],
    ["rice", "চাল"],
    ["basmati rice", "বাসমতি চাল"],
    ["carrot", "গাজর", "carrots"],
    ["chickpea", "ছোলা", "chickpeas"],
    ["flour", "ময়দা", "all purpose flour", "plain flour"],
    ["rice flour", "চালের গুঁড়া", "চালের গুঁড়ো"],
    ["egg", "ডিম", "eggs"],
    ["milk", "দুধ"],
    ["salt", "লবণ"],
    ["olive oil", "জলপাই তেল", "অলিভ অয়েল"],
    ["ginger", "আদা"],
    ["prawn", "চিংড়ি", "shrimp", "shrimps", "prawns"],
    ["bean", "beans"],
    ["lentil", "lentils"],
    ["noodle", "noodles"],
    ["lemon", "lemons"],
    ["lime", "limes"],
    ["green chili", "কাঁচা মরিচ", "green chillies", "green chilies", "green chilli"],
  ].flatMap(([name, ...aliases]) => aliases.map((alias) => [alias.normalize("NFKC"), name])),
);

export function pantryIngredientKey(value: string) {
  const key = value
    .normalize("NFKC")
    .toLowerCase()
    .trim()
    .replace(/^[0-9০-৯]+(?:[0-9০-৯ .,/⁄–-]*[0-9০-৯])?\s*(?:(?:tablespoons?|teaspoons?|cups?|cloves?|pieces?|pinches|pinch|handfuls?|kilograms?|grams?|litres?|liters?|tbsp|tsp|kgs?|g|ml|l|কাপ|চা\s*চামচ|টেবিল\s*চামচ|চামচ|কোয়া|গ্রাম|কেজি|লিটার|টি|টা)(?=\s|$))?\s*/u, "")
    .replace(/(\s*,\s*(chopped|sliced|diced|minced|grated|peeled|crushed|shredded)|\s*\(\s*(chopped|sliced|diced|minced|grated|peeled|crushed|shredded|cut|washed|rinsed|soaked|drained|fried)(\s[^()]*)?\))+\s*$/u, "")
    .trim()
    .replace(/দিতে হবে$|পরিমাণমতো$|স্বাদমতো$|\s+to taste$/u, "")
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, " ")
    .trim()
    .replace(/^((of|small|medium|large|chopped|sliced|diced|minced|grated|peeled|crushed|shredded)\s+)+/, "")
    .replace(/\s+(chopped|sliced|diced|minced|grated|peeled|crushed|shredded)$/, "");
  return Object.prototype.hasOwnProperty.call(pantryAliases, key) ? pantryAliases[key] : key;
}

export function pantryMatch(ingredient: string, pantry: string[]) {
  const key = pantryIngredientKey(ingredient);
  return Boolean(key) && pantry.some((item) => pantryIngredientKey(item) === key);
}
export const localDate = (date = new Date()) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
export function weekDays(offset = 0) {
  const start = new Date();
  start.setHours(12, 0, 0, 0);
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7) + offset * 7);
  return Array.from({ length: 7 }, (_, i) => {
    const date = new Date(start);
    date.setDate(start.getDate() + i);
    return date;
  });
}
