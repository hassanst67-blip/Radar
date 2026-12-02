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
