# Smart Valute Bot

CBU API orqali valyuta kurslarini ko'rsatadigan Node.js Telegram bot.

## Ishga tushirish

`.env` faylida bot token borligini tekshiring:

```env
BOT_TOKEN=telegram_bot_tokeningiz
```

Botni oddiy rejimda ishga tushirish:

```bash
npm start
```

Nodemon bilan ishga tushirish:

```bash
npm run dev
```

## Foydalanish

- `/start` - menyuni ochadi
- `/kurs` - asosiy valyuta kurslari
- `USD` - bitta valyuta kursi
- `100 usd` - valyutani so'mga aylantiradi
- `100000 uzs usd` - so'mni tanlangan valyutaga aylantiradi

API: https://cbu.uz/oz/arkhiv-kursov-valyut/json/
