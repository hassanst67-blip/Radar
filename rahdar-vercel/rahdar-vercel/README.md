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
