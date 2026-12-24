# طريقة تطبيق إصلاحات موقع «شجرة قبيلة فزارة»

1. فك ضغط الملف `fazara-fixes.zip` وانقل الملفات التالية إلى مجلد المشروع بجانب `index.html`:
   - `fazara-ui-fix.css`
   - `fazara-view-persist.js`
   - `check-and-apply.ps1`
2. افتح PowerShell داخل مجلد المشروع وشغّل الأمر:
   ```powershell
   powershell -ExecutionPolicy Bypass -File .\check-and-apply.ps1
   ```
   سيقوم السكربت بـ:
   - حفظ نسخة احتياطية باسم `index.html.bak`.
   - فحص ملف `name-review.js` عبر `node --check` لإظهار رقم السطر الذي يسبب `Invalid or unexpected token`.
   - ربط ملف `fazara-ui-fix.css` (خط `Cairo`، تثبيت الشريط السفلي، تصغير زر التبرع، ضبط مقاس الورق، تحسين نتائج البحث، تنسيق الحالة الفارغة).
   - ربط ملف `fazara-view-persist.js` (حفظ وضع عرض الشجرة، تنظيف قيمة `"زائر"` إلى `placeholder`، وإضافة زر إغلاق `×` لنافذة حسابي).
   - تحديث أرقام الإصدارات `?v=` لكسر الكاش في GitHub Pages.
3. بعد إصلاح السطر الظاهر في `name-review.js`، ارفع التعديلات إلى GitHub:
   ```bash
   git add .
   git commit -m "Fix UI, Arabic font, sticky bottom nav, and tree view persistence"
   git push
   ```
