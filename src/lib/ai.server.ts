// Lovable AI calls, server only: understanding the request and wording the "why" lines.
import { streamChatCompletion } from "@lovable.dev/ai-gateway";

import type { AiGroup } from "./planner";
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

const CATEGORIES = ["supermarket", "gift", "coffee", "pharmacy", "bakery", "clothes", "perfume", "electronics", "restaurant", "other"];

const UNDERSTAND = `You read errands written in Saudi colloquial Arabic and return them as JSON groups, one group per kind of place the person must visit.
Rules:
- Every thing the person wants must appear in exactly one group's "items". Never drop one and never invent one.
- category is one of: ${CATEGORIES.join(", ")}. Groceries and home supplies (حليب، بيض، خبز، رز، ماء، منظفات…) are "supermarket". Donuts, cakes and pastries are "bakery". Coffee drinks are "coffee". Perfume, oud and bukhoor are "perfume". Meals are "restaurant". Anything that fits nothing else is "other".
- "label" is a short Arabic name for the group. "items" are the item names in Arabic as the person meant them, with normal spelling (قهوه → قهوة), without verbs or filler words.
- If the person says they need groceries (مقاضي، أغراض البيت) without naming any, return a supermarket group with an empty "items" list.
- "brand" is a shop or brand the person named for that group (بنده، دنكن، ستاربكس، النهدي…), otherwise null. A different named shop makes a separate group.
- "place_hint" is a place the person said they want to go to for that group: a city, neighbourhood, street or mall (الرياض، حي الملقا، النخيل مول…), otherwise null. Where they start from is not a place_hint.
- "max_price" is a price in riyals the person wrote for that group ("قهوة بـ ١٥" → 15), as a plain number, otherwise null.
Return only the JSON.`;

const nullable = (type: string) => ({ type: [type, "null"] });
const GROUPS_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["groups"],
  properties: {
    groups: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["category", "label", "items", "brand", "max_price", "place_hint"],
        properties: {
          category: { type: "string", enum: CATEGORIES },
          label: { type: "string" },
          items: { type: "array", items: { type: "string" } },
          brand: nullable("string"),
          max_price: nullable("number"),
          place_hint: nullable("string"),
        },
      },
    },
  },
};

const text = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim().slice(0, 80) : null);

/** One AI call: free text to groups. Throws when the answer is unusable so the caller can fall back. */
export async function understandText(request: string): Promise<AiGroup[]> {
  const raw = (await askJson(UNDERSTAND, request, "errands", GROUPS_SCHEMA)) as { groups?: unknown };
  if (!Array.isArray(raw.groups)) throw new Error("AI returned no groups");
  const groups: AiGroup[] = [];
  for (const g of raw.groups as Record<string, unknown>[]) {
    const category = typeof g["category"] === "string" && CATEGORIES.includes(g["category"]) ? g["category"] : "other";
    const items = Array.isArray(g["items"]) ? g["items"].map(text).filter((v): v is string => v !== null).slice(0, 30) : [];
    const price = typeof g["max_price"] === "number" && g["max_price"] > 0 ? g["max_price"] : null;
    groups.push({ category, label: text(g["label"]) ?? "", items, brand: text(g["brand"]), max_price: price, place_hint: text(g["place_hint"]) });
  }
  if (groups.length === 0) throw new Error("AI returned no groups");
  return groups.slice(0, 12);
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
