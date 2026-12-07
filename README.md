# Dabberha Errand Trip Planner

Build a mobile-first Arabic (RTL) app called "دبّرها | DABBERHA" — tagline "مشاويرك علينا، ووقتك لك." It turns a person's errands (written in plain Saudi Arabic) into one short trip inside their time and budget. Match the attached screenshots exactly.

Tech: React + Vite + TypeScript + Tailwind + shadcn/ui, PWA. Use mock data in this prompt; real logic comes later.
Language: ALL UI text in Saudi colloquial Arabic, dir="rtl", Arabic-Indic numerals (٠١٢٣) everywhere.
Font: IBM Plex Sans Arabic 400/500/700. Max app width 440px, centered.
Colors: green #214836, lime #B4E058, lime-light #E4F2C1, background #F5F8F3, text #0E271B, muted #5A675F, border #DADBE0, soft #EEF3EA, danger #B23A2E, "demo data" badge beige #FBF0D6 with text #6A4A10.
Shapes: pill buttons 54px high (primary = green with white text; secondary = white with grey border; disabled = #7E9286), cards white radius 24 with 1.5px #E4E8E1 border, inputs radius 18. Logo: use the uploaded files, never redraw.
Bottom tab bar on Home, Today, Trips, Account: الرئيسية / دبّر مشوار (+) / رحلاتك / حسابي — active tab icon sits on a lime pill.

Screens (keep these names and this order):
01 البداية: top half a dark-green illustrated map with a glowing lime route from a home pin through 3 lime stop pins (gift "هدية لأمي ٨٠ ر.س", coffee "كوفي ٢٥ ر.س", cart "حليب وبيض وخبز ٣٥ ر.س"), white wordmark top-right; a floating white card (٣ محطات · ١ س ٣٥ د المدة · ١٤٠ ر.س التكلفة); headline "مشاويرك علينا، ووقتك لك." (lime underline under "ووقتك لك."), subtext "اكتب مشاويرك بكلامك، ونرتّبها لك داخل وقتك وميزانيتك.", primary "ابدأ ←", link "عندي حساب؟ سجّل دخول".
02 الرئيسية: "هلا {name}"; a big input-like button "وش مشوارك اليوم؟" with a green send button (opens 03); lime reminder card "تذكير · أجّلت الكوفي من رحلة ٤ ديسمبر · ما كفّى الوقت، تبي تضيفه لمشوار اليوم؟" with "أضفه لمشوارك" and "شيله"; card "آخر رحلة · ٤ ديسمبر — هدية، كوفي، مقاضي — ٣ محطات · ١٤٠ ر.س · ١ س ٣٥ د" with "كرّرها"; card "عروض هالأسبوع قريبة منك" (badge "تجريبية", "آخر تحديث: اليوم ٩ ص") listing items with a + button each ("حليب ٢ لتر · سوبرماركت الحي · ٩٫٥ بدل ١١ ر.س", "بوكيه ورد · هدايا الورد · خصم ١٥٪") and hint "اضغط + ونضيفه لمشوارك الجاي."
03 وش مشاويرك اليوم؟: back button + title; link "جرّب المثال" (fills "أبي أشتري هدية لأمي، وأمر على كوفي، وآخذ حليب وبيض وخبز للبيت."); fields: مشاويرك (textarea, placeholder "مثلًا: أبي حليب وبيض وخبز، وهدية، وأمر على كوفي."), كم ميزانيتك؟ (number + "ر.س"), كم عندك وقت؟ = two combo fields side by side: hours (list ٠–٥) and minutes (list ٠/١٥/٣٠/٤٥), each pick-from-list OR type any number, hint "اختار من القائمة أو اكتب الرقم بنفسك. تقدر تحط دقائق بس." (default ٢ ساعة ٠ دقيقة; minutes-only is valid), من وين بتبدأ؟ (field + locate button), وش يهمك أكثر؟ (الأسرع / الأوفر / المتوازن, default المتوازن, selected = lime-light with 2px green border). Sticky primary "راجع طلبي ✦", disabled until text + start location + time > 0.
04 إذن الموقع: bottom sheet "نبي موقعك إذا تسمح، عشان نشوف أقرب المتاجر لك" · "نستخدمه لهالمشوار بس، وما نحفظه." · "اسمح بالموقع" / "اكتب الحي بنفسك".
06 فهمنا طلبك: "هذي الأغراض اللي فهمناها من كلامك. عدّل أو احذف أو أضف قبل ما ندبّرها." Items grouped by store type: محل هدايا [هدية لأمي], كوفي [قهوة], سوبرماركت · نقارن أسعارها بين المحلات [chips: حليب × بيض × خبز ×]; each row has edit (pencil) and delete (trash); "+ أضف غرض"; summary pills (٣٠٠ ر.س · ساعتين · حي النرجس · المتوازن); sticky "دبّرها لي ✦".
06ب: if the user wrote only "مقاضي" with no items, the supermarket group becomes a lime card "وش تبي من المقاضي؟ · اكتب الأغراض عشان نقارن أسعارها بين المحلات" with an input and suggestion chips (حليب، بيض، خبز، رز، ماء). "دبّرها لي" stays disabled until it has items.
07 ندبّرها لك: spinner + 4 steps that tick one by one: فهمنا مشاويرك / لقينا أقرب الأماكن / نرتّب المحطات / نتأكد من الوقت والميزانية.
08 دبّرناها لك!: title + badge "بيانات تجريبية" + line "الأماكن والأسعار هنا تجريبية للعرض بس، مو معلومات حقيقية."; ONE elevated white summary card with 3 columns (١٤٠ ر.س التكلفة المتوقعة · ١ س ٣٥ د المدة كلها · ١٦٠ ر.س الباقي من ميزانيتك) and below it "٣ محطات · ١٦ كم · يبقى لك ٢٥ دقيقة"; stop cards: lime number circle, category icon + name, store name, "٨٠ ر.س تقريبًا · محدّث اليوم · ٢٠ دقيقة زيارة · ٧ دقائق طريق", a short "why" line (e.g. "أرخص محل للحليب والبيض والخبز بعد عرض هالأسبوع، وآخر محطة عشان تبقى باردة."), an "عدّل" pill and a heart button (filled green when saved to favourites, toast "حفظنا المحل في مفضلتك"); "خلّنا نرتّبها من جديد"; dark-green map with lime route and numbered icon pins; primary "يلا ننطلق"; secondary "افتح الرحلة في قوقل ماب". If over budget: red alert "الخطة تعدّت ميزانيتك. جرّب الأوفر أو احذف محطة" and the remaining number turns red.
08ب الوقت ما يكفي: lime header "وقتك ما يكفي كل المشاوير · الخطة تحتاج ٢ س ١٠ د وعندك ساعتين"; "وش تأجّل أو تشيل؟" with radio options (أجّل الكوفي · توفّر ٣١ د / اختار سوبرماركت أقرب · توفّر ١٢ د والسعر +٤ ر.س / زِد وقتك ١٥ دقيقة); primary "حدّث الخطة". A postponed stop becomes the reminder card on Home.
09 عدّل المحطة: bottom sheet "بدّل محطة هدايا · مفضلتك أول، وبعدها أماكن قريبة على طريقك": radio list (favourites first with a "♥ من مفضلتك" tag, current one marked "· الحالي", each with price and minutes), input "أو اكتب اسم محل تبيه، مثلًا: بنده" (finds the nearest branch), "اعتمدها وحدّث الخطة", red outline "ما أبيها، احذف المحطة", "إلغاء". Editing never re-plans from scratch; the changed card flashes lime and toast "حدّثنا الخطة".
10 مشوارك اليوم (tab دبّر مشوار while a trip is active): "٣ محطات · هدية، كوفي، مقاضي"; green card "المحطة الجاية · ٢ من ٣" with name, "باقي لك ٦ دقائق · ١٫٢ كم", progress bars and lime "كمّل المشوار ←"; list of stops with status (✓ خلّصت / الجاية / later); link "+ دبّر مشوار جديد".
11 في الطريق (أ/ب/ج): full dark-green map, white direction card on top ("بعد ٣٠٠ م لف يمين · على طريق الملك فهد") with an exit button; travelled path solid lime, rest dotted; bottom sheet with progress bars, "المحطة ١ من ٣ · هدايا", stop name, "٨٠ ر.س · ٧ دقائق وتوصل", primary "وصلت، المحطة اللي بعدها ←" (last: "وصلت، خلّصت مشاويري ✓"), "افتح هالمحطة في قوقل ماب", link "اطلع من المشوار" (toast "طلعت من المشوار، خطتك محفوظة", goes to 10).
12 خلّصت مشاويرك!: logo icon on lime tile, "٣ محطات في رحلة وحدة، والباقي من وقتك لك.", cards (وقت الرحلة · الباقي من ميزانيتك), card "كم صرفت فعلًا؟" prefilled with our estimate + "حطّينا تقديرنا للرحلة، عدّله إذا صرفت غير كذا.", primary "احفظ وارجع للرئيسية".
13 رحلاتك ومصاريفك: period chips (هالشهر / الشهر اللي فات / كل الوقت); green card (صرفت في مشاويرك ١٬٢٤٠ ر.س, "↓ وفّرت ٣١٠ ر.س مع دبّرها", ١٢ رحلة · ٣٤ محطة · ٩ س وقت وفّرته); "وين راحت فلوسك؟" bars by category; lime card "سجّل مصاريفك تلقائي" with a switch; "+ أضف مصروف بنفسك"; "آخر رحلاتك".
14 اختصار المصاريف: bottom sheet "ركّب اختصار المصاريف بخطوتين" — ١) اضغط «أضف الاختصار» ويفتح لك تطبيق الاختصارات في الآيفون. ٢) اختر اسم بنكك كمرسل، وخلّه يشتغل بدون ما يسألك. Note "يرسل لنا رسائل الشراء الجديدة بس، ونطلع منها المبلغ والمحل والتاريخ. تقدر توقفه من الاختصارات متى ما تبي." Buttons "أضف الاختصار" / "لا، بضيفها بنفسي".
15 when on: switch on, text "شغّال: أي رسالة شراء جديدة من بنكك تنضاف هنا لحالها.", rows tagged "من رسالة البنك" (manual ones tagged "يدوي").
16 أضف مصروف: bottom sheet with big amount "٨٥ ر.س", category tiles (مقاضي، كوفي، هدايا، صيدلية), Arabic numeric keypad, "احفظ المصروف" ("اكتب المبلغ أول" if empty).
17 حسابي: avatar + name + "موظفة · الرياض"; card "موقع البيت — البيت · حي النرجس · تبدأ منه رحلاتك وترجع له" with "غيّر"; card "محلاتك المفضلة" (list with filled hearts to remove) + note "تطلع لك أول لما تبدّل محطة. تضيفها بالقلب في خطتك."; red link "تسجيل الخروج".

Screens slide horizontally; respect prefers-reduced-motion; touch targets ≥ 44px; icon buttons have Arabic aria-labels.

This is a mobile app, NOT a marketing landing page. No hero sections, no "how it works" sections, no footer. The app opens directly on screen 01 and every screen fits a phone viewport (max width 440px, centered on desktop).
The two attached screen images show the main screens numbered 01–12 in flow order (right to left). Where the image numbers differ from the screen numbers in this prompt, follow this prompt's screen list.
Logo files: the attached PNG is the full logo (green rounded-square icon with a lime route and pin + the wordmark). Use the icon part of it as the app icon, PWA icon, and on screen 12. Use dabberha-wordmark.svg on light backgrounds and dabberha-wordmark-white.svg on dark green backgrounds.

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://dabberha-errand-trip-planner.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/8a9c07a4-d6f1-4277-9cc2-0a9af281fac2).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
