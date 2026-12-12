# Typemask 3.0.0

An offline Figma Design plugin for creating static, monochrome English and Modern Standard Arabic typefaces. Choose English or العربية in the header. Drag the lower-right corner to resize the window.

## Install or upgrade

Extract the entire ZIP. In Figma desktop use **Plugins → Development → Import plugin from manifest…** and select the included manifest.json. If Figma already points to an earlier release, save a portable .tpmsk backup and keep its original plugin folder. Import the new manifest, or point your existing development installation to the new files. V3 opens V1 and V2 projects, retaining glyph identities, styles, anchors and existing kerning pairs. Newly saved projects use format version 3.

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
