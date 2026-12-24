# شغّل هذا السكربت داخل مجلد مشروع الموقع (بجانب index.html)
$ErrorActionPreference = "Stop"

if (-not (Test-Path "index.html")) {
  Write-Host "خطأ: ضع ملفات الحزمة داخل مجلد الموقع الذي يحتوي على index.html ثم أعد التشغيل." -ForegroundColor Red
  exit 1
}

# نسخة احتياطية
Copy-Item "index.html" "index.html.bak" -Force
Write-Host "تم إنشاء نسخة احتياطية: index.html.bak" -ForegroundColor Green

# فحص name-review.js إن وُجد
if (Test-Path "name-review.js") {
  Write-Host "`n--- فحص name-review.js ---" -ForegroundColor Cyan
  if (Get-Command node -ErrorAction SilentlyContinue) {
    node --check name-review.js
  } else {
    Write-Host "Node.js غير مثبت — افتح Console في المتصفح لمعرفة رقم السطر داخل name-review.js." -ForegroundColor Yellow
  }
}

# ربط fazara-ui-fix.css و fazara-view-persist.js في index.html
$html = Get-Content "index.html" -Raw -Encoding UTF8
if ($html -notmatch "fazara-ui-fix\.css") {
  $cssTag = '<link rel="stylesheet" href="fazara-ui-fix.css?v=20261224-1">' + "`n</head>"
  $html = $html -replace "</head>", $cssTag
}
if ($html -notmatch "fazara-view-persist\.js") {
  $jsTag = '<script src="fazara-view-persist.js?v=20261224-1" defer></script>' + "`n</body>"
  $html = $html -replace "</body>", $jsTag
}

# تحديث رقم إصدار name-review.js و style.css لكسر الكاش
$html = $html -replace "name-review\.js\?v=[^`"']+", "name-review.js?v=20261224-auth-fix4"
$html = $html -replace "style\.css\?v=[^`"']+", "style.css?v=20261224-fazara-ui-fix2"

Set-Content "index.html" -Value $html -Encoding UTF8
Write-Host "`nتم ربط ملفات الإصلاح وتحديث أرقام الإصدارات في index.html بنجاح!" -ForegroundColor Green
