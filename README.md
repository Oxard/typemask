# Typemask 3.1.0

An offline Figma Design plugin for creating static, monochrome English and Modern Standard Arabic typefaces. Choose English or العربية in the header. Drag the lower-right corner to resize the window.

## Install or upgrade

Extract the entire ZIP. In Figma desktop use **Plugins → Development → Import plugin from manifest…** and select the included manifest.json. If Figma already points to an earlier release, save a portable .tpmsk backup and keep its original plugin folder. Import the new manifest, or point your existing development installation to the new files. V3 opens V1 and V2 projects, retaining glyph identities, styles, anchors and existing kerning pairs. Newly saved projects use format version 3.

## Alternates in 3.1

1. Under **Print → Character sets**, type one line per alternate in **Alternates**: the character, an optional Arabic form (isolated, initial, medial, final), then one or more feature tags. Examples: `a ss01`, `g ss01 salt`, `0 zero`, `ي final salt`, `ك fina ss02`.
2. Supported tags: ss01–ss20, salt, swsh, zero, onum, lnum, tnum, pnum, smcp, c2sc and cv01–cv99. Each tag prints its own frame, such as **a · ss01  U+0061**.
3. Draw the alternate on the same guides and load it like any glyph. In **Glyphs** it shows with a small tag; set its width, bearings and anchors there.
4. **Preview** shows a checkbox for each feature in the style, so you can proof alternates before exporting.
5. Exported fonts contain the features plus `aalt` (all alternates) for glyph panels. An alternate is exported only when its base glyph is drawn. It inherits its base glyph's kerning, joins and mark anchors.
6. Projects with alternates save as format version 4. Typemask 3.0 cannot open them; keep a 3.0 backup if you need to go back.

### البدائل في الإصدار 3.1

اكتب في حقل **البدائل** سطرًا لكل بديل: المحرف، ثم الشكل العربي إن وُجد (منفصل، أولي، وسطي، نهائي)، ثم وسم الخاصية مثل `ي نهائي salt` أو `a ss01`. يُطبع لكل وسم إطار مستقل. ارسم البديل وحمّله كأي حرف، وجرّبه من **معاينة** بتفعيل الخاصية. يُصدَّر البديل مع حرفه الأصلي ويرث تباعده ومراسيه.

## Special words in 3.1

On Print, type one word per line under **Special words**, for example `الله`, `لله`, `fi`, or `محمد dlig`. Each word prints a wider frame named after it. Draw the whole word there as one shape, then Load Prints. When someone types those letters, the font shows your drawing instead. Vowel marks still sit on top of it.

- Words are on by default (`liga`). Add `dlig` to make a word optional, so it only appears when that feature is turned on.
- An Arabic word matches when it stands on its own, not joined to the letters around it. `لله` also covers `الله` and `بالله`, because the alef before it does not join forward.
- `الله` is saved as ﷲ (U+FDF2) and `fi`/`fl`/`ff` as their standard ligature characters. Other words get a private code point that stays the same between prints.

**Lam-alef:** لا only becomes one glyph when its frames (U+FEFB and U+FEFC, plus لأ لإ لآ) are drawn. While they are empty, لا shows as ل + ا, and Preview now says so.

### الكلمات الخاصة في 3.1

في صفحة الطباعة اكتب كلمة في كل سطر تحت «كلمات خاصة»، مثل `الله` أو `لله` أو `محمد dlig`. تُطبع لكل كلمة إطار أعرض باسمها. ارسم الكلمة كاملة كشكل واحد ثم حمّل الرسومات. عند كتابة حروفها يعرض الخط رسمك بدلها. «لله» تغطي «الله» و«بالله» أيضًا. اللام ألف لا تظهر كمحرف واحد إلا بعد رسم إطاراتها، وإلا فتظهر كـ ل + ا.

## Kerning tab in 3.1

- **Pair editor** — type a pair or pick one, then drag the slider (or use −5 / +5). The preview updates live with the draft value. **Apply** saves it, **Skip** keeps the saved value, and both move to the next pair.
- **Arabic joining forms** — add ـ to target one form: `ـمد` is medial م before final د, `بـب` is initial ب before final ب, `ببـ` is initial ب before medial ب. Without ـ a pair covers every form of both letters, as before. A form pair overrides the general pair.
- **Pair browser** — choose English letters, Arabic letters or numbers, and whether the letter comes first or second. Open a letter to see it with every drawn partner, rendered in your font. For Arabic, pick the letter's form; partners appear in the forms that can join it. Click a pair to edit it, then Apply or Skip through the rest. Filled chips are set; dashed chips inherit a general pair.

### تبويب التباعد في 3.1

اختر زوجًا واسحب المؤشر لترى التباعد مباشرة، ثم «تطبيق» أو «تخطّي» للانتقال إلى الزوج التالي. أضف ـ لاختيار شكل الاتصال: `ـمد` ميم وسطية مع دال نهائية. في «متصفح الأزواج» افتح أي حرف لترى أزواجه مع كل الحروف المرسومة.

## Working with Claude (file bridge)

TypeMask 3.1 mirrors a readable copy of the project into the Figma file: glyph widths, bearings, anchors, metrics and kerning (no outlines). It sits in the file's shared plugin data under the namespace `typemask`, so Claude can read it through the Figma connector.

1. Open the font's Figma file and run TypeMask 3.1 once, so the snapshot is written. It refreshes about a second after each change.
2. Ask Claude in a chat with the Figma connector, for example: "Read TypeMask in <file link> and suggest kerning for the Arabic medial forms." Claude can also look at the glyph frames themselves.
3. Claude writes a `suggestions` record into the same file. With the plugin open, it appears within a few seconds at the top of the **Kerning** tab: a note, every change with its old and new value, and anything it rejected.
4. **Apply all** applies it, **Dismiss** throws it away, and **Undo** restores the style as it was. Nothing changes before you press Apply.

Record format: see `README` in `src/bridge.js` (also written into the file as the `readme` key).

### العمل مع Claude

يكتب TypeMask 3.1 نسخة مقروءة من المشروع داخل ملف فيغما (العرض والهوامش والمراسي والتباعد). يقرؤها Claude عبر موصل فيغما ويكتب اقتراحاته في الملف نفسه، فتظهر أعلى تبويب **التباعد** لتراجعها ثم تختار **تطبيق الكل** أو **تجاهل**، ويمكنك **التراجع** بعد التطبيق.

## Kerning in V3

1. Under **Print → Kerning sheet**, choose English, Arabic, or both. Set the number of extra blank rows and click **Print kerning sheet**. Presets include AV, To, Wa, رب, بب and Arabic-Indic numerals. Your saved custom pairs are included. Starter values are open for the designer to set.
2. Edit the **Pair** and **Adjustment** text layers. Use a signed number in font units. For example, −40 tightens the pair by 40 units in the 1024-unit em. Arabic-Indic digits are accepted. A dash in the amount skips the row. Zero clears an existing adjustment. Fill the blank rows at the end or duplicate a whole row to add more. A proof image appears for pairs whose drawings have already been loaded. It captures the font when printed.
3. Select the sheet, individual rows, or a field inside a row. Click **Load kerning settings**, review the values, then **Apply and preview**. Only the listed pairs are updated in the active style. Conflicting values or invalid rows are reported before any change is applied.
4. In **Preview → Pair kerning**, type two characters in their normal typing order and apply a value. Select a saved pair to edit or proof it again. You can save settings before drawing the letters and see their final spacing once the outlines are loaded.
5. Save your .tpmsk project or export a font. Both TTF and OTF contain OpenType kerning. Arabic letter rules include available positional forms. Test a joining pair inside a word when refining its value. For a lam–alef ligature, the internal gap is drawn inside its single outline.

### تباعد الأزواج في الإصدار الثالث

من **طباعة ← ورقة تباعد الأزواج** اختر الإنجليزية أو العربية أو اللغتين. حرّر نص الزوج وقيمة التباعد في فيغما. القيمة السالبة تقرّب الحرفين والموجبة تباعدهما، والصفر يلغي التعديل. أضف أزواجك في الصفوف الفارغة أو كرّر صفًا كاملًا. حدّد الورقة أو الصفوف التي عدّلتها، ثم اختر **تحميل إعدادات التباعد ← تطبيق ومعاينة**. يمكنك أيضًا إدخال زوج جديد مباشرةً من تبويب **معاينة**. اكتب المحرفين العربيين بترتيب الكتابة المعتاد.

## First bilingual font

1. Open **Export** and set the family and style names. Under **Font metadata**, add optional Arabic family and style names for applications that display localized font names.
2. Choose **Print → Print kit → English and Arabic**. Each print includes a bilingual Figma instruction sheet and one 1024 × 1024 frame per glyph. A custom list such as ب automatically includes the applicable joining forms.
3. Draw in **Artwork**. Guides and instruction text are excluded when loading. Place English letters against their baseline and cap or x-height lines. Give I and W their own advance widths. For Arabic, draw each requested isolated, initial, medial or final form. Match the right entry and left exit points at the join and include distinguishing letter dots in the outline.
4. Draw tashkeel in separate mark frames. Each mark has zero advance and its own attachment point. For lam–alef, draw both shapes of لا، لأ، لإ، لآ. Select finished frames and click **Glyphs → Load Prints**. Reload a single edited shape to update only that form.
5. Click a loaded glyph in **Glyphs** to set its advance width, bearings and applicable anchors. Coordinates are in font units, positive rightward and upward from the glyph origin. For a ligature the first upper/lower anchors serve lam and the second pair serves alef. Reprint for refreshed guides.
6. In **Preview**, try **ببب**, **باب**, **بِلَا**, **مُحَمَّد**, **AV** and a mixed Arabic/English line. Direction can be automatic, right-to-left or left-to-right. Pair kerning is independently editable.
7. Choose **Export → Complete English and Arabic** to require the supported core sets. Draft mode permits early test exports. Save the current style as TTF or CFF-based OTF, or choose a ZIP of all drawn styles. Use **Save .tpmsk** to keep the editable project.

## البدء بالعربية

1. اختر **العربية** من أعلى الواجهة، ثم أدخل اسم العائلة والنمط من تبويب **تصدير**.
2. من **طباعة ← مجموعة الطباعة** اختر **العربية** أو **الإنجليزية والعربية**، ثم **طباعة على فيغما**. تظهر ورقة إرشادات باللغتين مع إطارات الحروف.
3. ارسم داخل **Artwork** في كل إطار. للباء مثلًا أربعة أشكال: ب، بـ، ـبـ، ـب. اضبط الوصل عند نقطة الدخول من اليمين والخروج من اليسار. نقاط الباء والتاء جزء من الحرف، والحركات مثل الفتحة والكسرة لها إطارات منفصلة.
4. حدّد الإطارات واضغط **الحروف ← تحميل الرسومات**. اختر الحرف لضبط عرضه ومراسيه. جرّب كتابة **باب** و**ببب** و**لَا** في **معاينة**. لتحديث شكل واحد حدّد إطاره وحده وأعد تحميله.
5. اختر فحص الاكتمال ثم صدّر الخط بصيغة TTF أو OTF. احفظ نسخة من المشروع بصيغة .tpmsk لتتمكن من تحريره لاحقًا.

## Font settings and scope

- **Style and identity** — Family and style names, optional localized Arabic names, PostScript name, version, designer, website, license and copyright. Each style has its own artwork, weight, width class and italic flag. These classifications describe the artwork you supply.
- **Metrics** — 1024 units per em, editable ascender with a complementary descender, cap height, x-height and line gap. Arabic defaults include joining height and upper/lower mark placement. Individual glyph anchors override those defaults.
- **OpenType layout** — Contextual initial/medial/final substitutions, lam–alef ligatures, cursive positioning, mark-to-base, mark-to-ligature and mark-to-mark attachment, and pair kerning. Type ordinary Arabic Unicode characters in the installed font.
- **Coverage** — English checks cover printable ASCII, with a space supplied at export. Arabic checks cover the supplied standard alphabet, its required contextual drawings, tatweel, common tashkeel, Arabic-Indic digits, Arabic punctuation and the lam–alef set. Additional characters may be entered manually. Extended Quranic annotations, variable axes and color fonts are outside this release.
- **Artwork** — Use solid vector fills and strokes. Outline live text and resolve masks or clipped artwork before import. A duplicate glyph prompts a choice. Empty or invalid artwork preserves the last loaded outline.
- **Project storage** — The plugin autosaves in the current Figma document context on this installation and can restore the preceding autosave. A .tpmsk file carries loaded outlines, styles, anchors, metrics, kerning and metadata. Use **Reprint all loaded glyphs** to reconstruct editable outlines in another Figma file.

## Build

The ZIP contains compiled plugin files. For source changes run npm ci, then npm run build using a current Node.js LTS. Third-party notices are under licenses/.
