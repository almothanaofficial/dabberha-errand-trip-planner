// Lovable AI calls, server only: understanding the request and wording the "why" lines.
import { streamChatCompletion } from "@lovable.dev/ai-gateway";

import type { AiGroup, Understood } from "./planner";
import type { StopFacts } from "./route-plan";

const MODEL = "google/gemini-3.8-flash";

async function askJson(system: string, user: string, name: string, schema: Record<string, unknown>): Promise<unknown> {
  const stream = await streamChatCompletion({
    model: MODEL,
    messages: [
      { role: "system", content: system },
      { role: "user", content: user },
    ],
    response_format: { type: "json_schema", json_schema: { name, schema, strict: true } },
  });
  let text = "";
  for await (const event of stream) text += event.choices?.[0]?.delta?.content ?? "";
  return JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, ""));
}

const CATEGORIES = ["supermarket", "gift", "coffee", "pharmacy", "bakery", "clothes", "perfume", "electronics", "restaurant", "watches", "entertainment", "other"];

const UNDERSTAND = `You read errands written in Saudi colloquial Arabic and return JSON: the things to buy grouped by the kind of shop, plus the budget and the time the person has.
Items and groups:
- Every thing the person wants to buy or do must appear in exactly one group's "items". Never drop one and never invent one.
- A group exists only for a real thing to buy or a place to visit. Never make a group from filler, budget or time words (ميزانية، ريال، وقت، مشوار، بسرعة).
- category is one of: ${CATEGORIES.join(", ")}. Groceries and home supplies (حليب، بيض، خبز، رز، ماء، منظفات…) are "supermarket". Donuts, cakes and pastries are "bakery". Coffee drinks are "coffee". Perfume, oud and bukhoor are "perfume". Meals are "restaurant". Wrist watches and smart watches are "watches". Activities and places to play or have fun (بلياردو، بولينج، سينما، ملاهي، ألعاب) are "entertainment", with label "ترفيه" and "search" set to the activity itself ("بلياردو", "بولينج"); never turn one activity into another. Use "other" only for a real item that fits no other category.
- "label" is the Arabic store type for the group: سوبرماركت، محل هدايا، كوفي، صيدلية، مخبز، محل ملابس، محل عطور، محل إلكترونيات، مطعم، محل ساعات, or for "other" the kind of shop that sells the item.
- "items" are the item names in Arabic as the person meant them, with normal spelling (قهوه → قهوة), without verbs or filler words.
- "search" is a short Arabic phrase to type into Google Maps to find any shop that sells the items, built from the item itself: "دونات", "عطور", "ملابس رجالية", "ساعات", "قهوة مختصة", "هدايا", "ورد". For supermarket use "سوبرماركت"; for pharmacy use "صيدلية". Do not put a city or a brand in it.
- If the person says they need groceries (مقاضي، أغراض البيت) without naming any, return a supermarket group with an empty "items" list.
- "brand" is a shop or brand the person named for that group (بنده، دنكن، ستاربكس، النهدي…), otherwise null. A different named shop makes a separate group.
- "place_hint" is a place the person said they want to go to for that group: a city, neighbourhood, street, mall or university (الرياض، حي الملقا، النخيل مول…), otherwise null. Where they start from is not a place_hint.
- "max_price" is a price in riyals attached directly to that item ("عطر بـ ٢٠٠", "قهوة بـ ١٥"), as a plain number, otherwise null. A number that is the whole trip's budget is never a max_price.
Budget and time:
- "budget_sar" is the whole trip's budget in riyals when stated ("بميزانية 400", "معي ٣٠٠ ريال"), otherwise null. ريال and ميزانية are always money, never items.
- "time_min" is how long the person has, in minutes, when stated as a duration ("عندي ساعة" → 60, "خلال ساعتين" → 120, "عندي نص ساعة" → 30, "بميزانية 400 وساعة" → 60), otherwise null.
- Decide by meaning, not by the word. ساعة / ساعتين / دقيقة is TIME when it is a duration, but an ITEM in category "watches" when it is something to buy ("أبي أشتري ساعة", "ساعة يد", "ساعة هدية لأبوي", "ساعة ذكية").
- If you cannot tell which one a time word means, keep it as a "watches" item, leave time_min null, and set "unclear_time" to {"word": the word as written, "minutes": the minutes it would mean as a duration}. Otherwise "unclear_time" is null.
- "budget_open" is true when the person says they have no budget limit ("بدون ميزانية", "الميزانية مفتوحة", "ما حددت ميزانية", "الميزانية عادي"); then budget_sar is null. Otherwise false.
- "time_open" is true when the person says they have no time limit ("وقتي مفتوح", "ما حددت وقت", "بدون وقت محدد", "الوقت عادي"); then time_min is null. Otherwise false.
Return only the JSON.`;

const nullable = (type: string) => ({ type: [type, "null"] });
const GROUPS_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["groups", "budget_sar", "time_min", "unclear_time", "budget_open", "time_open"],
  properties: {
    groups: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["category", "label", "items", "search", "brand", "max_price", "place_hint"],
        properties: {
          category: { type: "string", enum: CATEGORIES },
          label: { type: "string" },
          items: { type: "array", items: { type: "string" } },
          search: { type: "string" },
          brand: nullable("string"),
          max_price: nullable("number"),
          place_hint: nullable("string"),
        },
      },
    },
    budget_sar: nullable("number"),
    time_min: nullable("number"),
    budget_open: { type: "boolean" },
    time_open: { type: "boolean" },
    unclear_time: {
      type: ["object", "null"],
      additionalProperties: false,
      required: ["word", "minutes"],
      properties: { word: { type: "string" }, minutes: { type: "number" } },
    },
  },
};

const text = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim().slice(0, 80) : null);
const amount = (v: unknown, max: number) => (typeof v === "number" && v > 0 && v <= max ? Math.round(v) : null);

/** One AI call: free text to groups, budget and time. Throws when the answer is unusable so the caller can fall back. */
export async function understandText(request: string): Promise<Understood> {
  const raw = (await askJson(UNDERSTAND, request, "errands", GROUPS_SCHEMA)) as Record<string, unknown>;
  if (!Array.isArray(raw["groups"])) throw new Error("AI returned no groups");
  const groups: AiGroup[] = [];
  for (const g of raw["groups"] as Record<string, unknown>[]) {
    const category = typeof g["category"] === "string" && CATEGORIES.includes(g["category"]) ? g["category"] : "other";
    const items = Array.isArray(g["items"]) ? g["items"].map(text).filter((v): v is string => v !== null).slice(0, 30) : [];
    const price = typeof g["max_price"] === "number" && g["max_price"] > 0 ? g["max_price"] : null;
    groups.push({
      category, label: text(g["label"]) ?? "", items, brand: text(g["brand"]), max_price: price, place_hint: text(g["place_hint"]), search: text(g["search"]),
    });
  }
  const budget = amount(raw["budget_sar"], 999_999);
  const time = amount(raw["time_min"], 24 * 60);
  if (groups.length === 0 && budget === null && time === null && raw["budget_open"] !== true && raw["time_open"] !== true) throw new Error("AI returned nothing");
  const unclear = raw["unclear_time"] as { word?: unknown; minutes?: unknown } | null;
  const word = text(unclear?.word);
  const minutes = amount(unclear?.minutes, 24 * 60);
  return {
    groups: groups.slice(0, 12),
    budget_sar: budget,
    time_min: time,
    unclear_time: word && minutes && groups.some((g) => g.category === "watches") ? { word, minutes } : null,
    budget_open: budget === null && raw["budget_open"] === true,
    time_open: time === null && raw["time_open"] === true,
  };
}

const WHY = `أنت تكتب سطر قصير باللهجة السعودية لكل محطة في مشوار، يشرح ليش اخترناها.
القواعد:
- استخدم فقط الحقائق المعطاة لكل محطة (المسافة، التقييم، مفتوح الحين، السلة أرخص، على الطريق، من المفضلة، آخر محطة عشان المقاضي تبقى باردة).
- لا تخترع عروض ولا خصومات ولا آراء ناس ولا أي رقم غير موجود في الحقائق. لا تذكر حقيقة قيمتها false أو null.
- سطر واحد لكل محطة، أقل من ١٤ كلمة، ودّي وبسيط، بدون إيموجي.
- اكتب الأرقام بالأرقام العربية (٠١٢٣٤٥٦٧٨٩).
رجّع JSON فيه "lines" بنفس عدد المحطات وبنفس ترتيبها.`;

const LINES_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["lines"],
  properties: { lines: { type: "array", items: { type: "string" } } },
};

/** One AI call per plan: a short colloquial line for every stop, from real facts only. */
export async function whyLines(facts: StopFacts[]): Promise<string[]> {
  const raw = (await askJson(WHY, JSON.stringify({ stops: facts }), "why_lines", LINES_SCHEMA)) as { lines?: unknown };
  const lines = Array.isArray(raw.lines) ? raw.lines.map((l) => (typeof l === "string" ? l.trim().slice(0, 160) : "")) : [];
  if (lines.length !== facts.length || lines.some((l) => !l)) throw new Error("AI returned the wrong number of lines");
  return lines;
}
