# رادار فرصت سرمایه‌گذاری (PWA + Vercel)
public/ = برنامه (PWA) | api/prices.js = دریافت قیمت از tgju | /api/prices = آدرس سرویس
استقرار: پوشه را در GitHub بگذارید، در Vercel گزینه Add New > Project > Import. Framework Preset = Other، بقیه پیش‌فرض.
بعد از استقرار: آدرس-سایت/api/prices را باز کنید و اگر errors داشت برای من بفرستید.

## ثبت‌نام مخاطب
فرم ثبت‌نام در تب «تنظیمات» است و اطلاعات را به تلگرام شما می‌فرستد.
در Vercel: Project ← Settings ← Environment Variables، این دو را اضافه کنید و دوباره Deploy کنید:
- TELEGRAM_BOT_TOKEN : توکن ربات (از @BotFather)
- TELEGRAM_CHAT_ID  : شناسه‌ی چت شما (با @userinfobot)
اگر تنظیم نشود، ثبت‌نام فقط روی دستگاه خود کاربر ذخیره می‌شود و برای شما ارسال نمی‌شود.

## سابقه‌ی روزانه‌ی رادار و هشدار تلگرام
هر روز ساعت ۰۷:۰۰ به وقت تهران، `/api/snapshot` نظر رادار (حباب و برچسب دلار، طلا و سکه‌ها) را در فایل `public/history.json` مخزن GitHub شما ثبت می‌کند. چون تاریخ‌دار و در تاریخچه‌ی Git ثابت است، برای نشان‌دادن اعتبار کار می‌کند. اگر حباب از سطوح ۵٪، ۱۵٪، ۲۵٪ و… بگذرد یا نظر رادار عوض شود، به تلگرام هم پیام می‌دهد.
تنظیمات (Vercel ← Settings ← Environment Variables)، سپس Redeploy:
- GITHUB_TOKEN : در GitHub ← Settings ← Developer settings ← Fine-grained tokens، فقط روی مخزن Radar و با دسترسی Contents: Read and write
- GITHUB_REPO  : مثلاً hassanst67-blip/Radar
- CRON_SECRET  : یک رشته‌ی تصادفی بلند (برای جلوگیری از اجرای ناخواسته)
- (اختیاری) TELEGRAM_ALERT_CHAT_ID : کانال/چت مخصوص هشدارها؛ اگر نباشد از TELEGRAM_CHAT_ID استفاده می‌شود
آزمایش دستی: آدرس‌سایت/api/snapshot?key=همان_CRON_SECRET را یک بار باز کنید. باید saved:true ببینید.
نکته‌ی GitHub: مسیر پیش‌فرض فایل rahdar-vercel/rahdar-vercel/public/history.json است (با متغیر HISTORY_PATH قابل تغییر).

## ارسال خودکار به کانال تلگرام
۱) امنیت: اگر توکن ربات را جایی (چت، گروه، عکس) نشان داده‌اید، حتماً در @BotFather ← /mybots ← ربات ← API Token ← Revoke current token بزنید و توکن تازه را فقط در متغیرهای Vercel بگذارید. توکن هرگز داخل کد یا مخزن GitHub نباشد.
۲) ربات باید ادمین کانال باشد (با اجازه‌ی ارسال پیام).
۳) در Vercel ← Settings ← Environment Variables این‌ها را بسازید و Redeploy کنید:
- TELEGRAM_BOT_TOKEN : توکن تازه
- TELEGRAM_CHANNEL   : @forexsignalchanee
- POST_SECRET        : یک رشته‌ی تصادفی بلند (رمز فراخوانی)
- SITE_URL           : آدرس برنامه (مثلاً https://radar-rahdar-vercel.vercel.app) — زیر پیام‌ها چاپ می‌شود
- PINNED_YIELD       : (اختیاری) ۴۱.۷ — بازده ثبت‌شده‌ی ماهور
۴) آزمایش اتصال: آدرس‌سایت/api/post?slot=test&key=POST_SECRET — باید یک پیام «اتصال برقرار است» در کانال بیاید.
۵) پیش‌نمایش بدون ارسال: آدرس‌سایت/api/post?slot=1&dry=1&key=POST_SECRET  (slot از ۱ تا ۹)
۶) زمان‌بندی (ساعت تهران): ۰۸:۰۰ قیمت‌ها و حباب‌ها | ۰۹:۳۰ اخبار | ۱۰:۳۰ اونس و پیش‌بینی | ۱۲:۰۰ سهم‌های ارزنده | ۱۳:۳۰ صندوق‌های درآمد ثابت | ۱۵:۳۰ به‌روزرسانی عصر | ۱۷:۳۰ اخبار | ۱۹:۳۰ جمع‌بندی | ۲۱:۳۰ گزارش پایان روز.

### راه الف: GitHub Actions (رایگان؛ بدون سهام و صندوق)
در مخزن GitHub: Add file ← Create new file، نام را دقیقاً `.github/workflows/telegram.yml` بنویسید و محتوای فایل `github-actions/telegram.yml` را بچسبانید. سپس Settings ← Secrets and variables ← Actions ← دو Secret بسازید: SITE_URL (آدرس برنامه بدون / در آخر) و POST_SECRET (همان رمز بالا).
محدودیت: سرور خارجی به بورس و فیپیران دسترسی ندارد، پس پیام‌های سهم‌ها و صندوق‌ها (۱۲:۰۰ و ۱۳:۳۰) و بخش بورس رتبه‌بندی خالی می‌مانند. زمان‌بند GitHub ممکن است چند دقیقه دیر کند.

### راه ب: میزبان ایرانی یا کامپیوتر خودتان (همه‌ی بخش‌ها)
Node.js نسخه‌ی ۱۸ یا بالاتر لازم است. متغیرهای بالا (بدون POST_SECRET) را در محیط تنظیم کنید و اجرا کنید: `node iran-host/poster.js`. برای آزمایش: `node iran-host/poster.js test`. باید همیشه روشن بماند. فقط یکی از دو راه را فعال کنید، وگرنه پیام‌ها دوبار می‌آیند.
