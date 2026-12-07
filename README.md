<div align="center">

# دبّرها | DABBERHA

**مشاويرك علينا، ووقتك لك**

AI errand & trip planner — tell it what you need in plain Saudi Arabic, and it plans the whole trip within your time and budget.

[**Try it → dabberha.app**](https://dabberha.app)

</div>

---

## المشكلة | The Problem

عندك ٥ مشاوير اليوم، وميزانية محددة، وساعتين بس. تفتح الخرائط عشان المواقع، والمتاجر عشان الأسعار، وتطبيقات ثانية عشان العروض… وفي الأخير تروح لمحل مسكّر أو تلف المدينة مرتين.

Errand info is scattered across maps, stores and offer apps. Planning a multi-stop trip by hand wastes time, fuel and money.

## الحل | The Solution

**دبّرها** وكيل ذكاء اصطناعي: تكتب له مشاويرك بلهجتك العادية، ويطلع لك خطة كاملة — وين تروح، بأي ترتيب، وكم بتصرف، وكم بتاخذ من وقتك.

> «أبي هدية لأمي، وأمر على كوفي، وآخذ حليب وبيض وخبز للبيت. ميزانيتي ٣٠٠ وعندي ساعتين.»

## المميزات | Features

- **فهم الطلب باللهجة السعودية** — يحوّل الكلام العشوائي لقائمة أغراض مرتبة حسب نوع المحل
- **ثلاث خطط** — الأسرع، الأوفر، والمتوازنة
- **تقدير التكلفة والوقت** — لكل خطة: التكلفة المتوقعة، مدة الرحلة كاملة، وكم يبقى من ميزانيتك ووقتك
- **محلات قريبة منك ومن بعض** — بدون لفّات بعيدة، ومحطة وحدة تخدم أكثر من غرض
- **فتح الرحلة في Google Maps** — لكل محطة أو المسار كامل بضغطة
- **تعديل الخطة** — بدّل محل، أجّل محطة، أو احذفها، والخطة تتحدّث
- **ينبّه ولا يمنع** — لو الميزانية أو الوقت ما يكفي، يعطيك خطة مع ملاحظة واضحة بدل الرفض
- **رحلاتك ومصاريفك** — سجل الرحلات، كم صرفت، وكم وفّرت

## التقنيات | Tech Stack

| Layer | Tech |
|---|---|
| Frontend | React, TypeScript, TanStack Start, Vite |
| UI | Tailwind CSS, shadcn/ui — Arabic RTL, mobile-first PWA |
| Backend & Auth | Supabase, Drizzle ORM |
| Maps | Google Maps Platform (Places, Routes) |
| AI | LLM for needs extraction & plan reasoning |

## الفريق | Team

Built for **هاكاثون نمكّن للذكاء الاصطناعي ٢٠٢٦** (Numakkin AI Hackathon 2026).

| الاسم | التخصص | الدور |
|---|---|---|
| **المثنى الذبياني** | علوم الحاسب | قائد الفريق — توزيع المهام، بناء التطبيق، الهوية البصرية، وتصميم مميزات المنتج |
| **أريام الحارثي** | هندسة البرمجيات | صاحبة فكرة المشروع — العرض التقديمي، والمشاركة في الهوية البصرية والبوسترات |
| **ريان باجندوح** | هندسة الحاسب | بناء نسخة أولية تجريبية من التطبيق |
| **نبراس الغامدي** | تفاعل الإنسان مع الحاسب | مسودات البوسترات |

## التشغيل محلياً | Run Locally

Requires Node.js and npm.

    git clone https://github.com/almothanaofficial/dabberha-errand-trip-planner.git
    cd dabberha-errand-trip-planner
    npm i
    npm run dev

---

<sub>Prototyped with Lovable.</sub>
