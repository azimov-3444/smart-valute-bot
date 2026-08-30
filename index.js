require("dotenv").config();

const http = require("http");
const TelegramBot = require("node-telegram-bot-api");
const axios = require("axios");

// Render va UptimeRobot uchun HTTP server
const PORT = process.env.PORT || 3000;
http.createServer((req, res) => {
  res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" });
  res.end("Smart Valute Bot ishlamoqda!");
}).listen(PORT, () => {
  console.log(`HTTP server ${PORT}-portda tinglamoqda (Render / UptimeRobot).`);
});

const CBU_API_URL = "https://cbu.uz/oz/arkhiv-kursov-valyut/json/";
const COMMON_CODES = ["USD", "EUR", "RUB", "GBP", "JPY", "CNY", "KZT", "TRY", "CHF", "AED"];

const token = process.env.BOT_TOKEN;

if (!token) {
  console.error("BOT_TOKEN topilmadi. .env fayliga BOT_TOKEN=... yozing.");
  process.exit(1);
}

const bot = new TelegramBot(token, { polling: true });

let cachedRates = null;
let cachedAt = 0;

async function getRates() {
  const tenMinutes = 10 * 60 * 1000;

  if (cachedRates && Date.now() - cachedAt < tenMinutes) {
    return cachedRates;
  }

  const { data } = await axios.get(CBU_API_URL, { timeout: 15000 });
  cachedRates = new Map(data.map((rate) => [rate.Ccy.toUpperCase(), rate]));
  cachedAt = Date.now();

  return cachedRates;
}

function mainKeyboard() {
  return {
    reply_markup: {
      inline_keyboard: [
        [{ text: "Valyuta kurslari", callback_data: "rates" }],
        [
          { text: "USD", callback_data: "rate:USD" },
          { text: "EUR", callback_data: "rate:EUR" },
        ],
        [
          { text: "RUB", callback_data: "rate:RUB" },
          { text: "KZT", callback_data: "rate:KZT" },
        ],
      ],
    },
  };
}

function ratesKeyboard() {
  const rows = [];

  for (let index = 0; index < COMMON_CODES.length; index += 2) {
    rows.push(
      COMMON_CODES.slice(index, index + 2).map((code) => ({
        text: code,
        callback_data: `rate:${code}`,
      })),
    );
  }

  rows.push([{ text: "Bosh menyu", callback_data: "menu" }]);

  return {
    reply_markup: {
      inline_keyboard: rows,
    },
  };
}

function money(value) {
  return Number(value).toLocaleString("uz-UZ", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatRate(rate) {
  const diff = Number(rate.Diff);
  const direction = diff > 0 ? "oshdi" : diff < 0 ? "tushdi" : "o'zgarmadi";
  const diffText = diff ? `${diff > 0 ? "+" : ""}${money(diff)}` : "0.00";

  return [
    `<b>${rate.Ccy} - ${rate.CcyNm_UZ || rate.Ccy}</b>`,
    `1 ${rate.Ccy} = <b>${money(rate.Rate)} UZS</b>`,
    `O'zgarish: <b>${diffText}</b> (${direction})`,
    `Sana: ${rate.Date}`,
  ].join("\n");
}

function formatRatesList(rates) {
  const lines = ["<b>Bugungi valyuta kurslari</b>"];

  for (const code of COMMON_CODES) {
    const rate = rates.get(code);
    if (rate) {
      const diff = Number(rate.Diff);
      lines.push(`${rate.Ccy}: <b>${money(rate.Rate)}</b> UZS (${diff > 0 ? "+" : ""}${money(diff)})`);
    }
  }

  lines.push("");
  lines.push("Konvertatsiya uchun masalan: <code>100 usd</code>");

  return lines.join("\n");
}

function parseConversion(text) {
  const clean = text.trim().replace(",", ".").toUpperCase();

  let match = clean.match(/^(\d+(?:\.\d+)?)\s*([A-Z]{3})$/);
  if (match) {
    return { amount: Number(match[1]), source: match[2], target: "UZS" };
  }

  match = clean.match(/^([A-Z]{3})\s*(\d+(?:\.\d+)?)$/);
  if (match) {
    return { amount: Number(match[2]), source: match[1], target: "UZS" };
  }

  match = clean.match(/^(\d+(?:\.\d+)?)\s*UZS\s*([A-Z]{3})$/);
  if (match) {
    return { amount: Number(match[1]), source: "UZS", target: match[2] };
  }

  return null;
}

function convert(conversion, rates) {
  const { amount, source, target } = conversion;

  if (source === "UZS") {
    const rate = rates.get(target);
    if (!rate) return null;

    const result = amount / Number(rate.Rate);
    return `${money(amount)} UZS = <b>${money(result)} ${target}</b>`;
  }

  const rate = rates.get(source);
  if (!rate) return null;

  const result = amount * Number(rate.Rate);
  return `${money(amount)} ${source} = <b>${money(result)} UZS</b>`;
}

async function sendRates(chatId) {
  const rates = await getRates();
  await bot.sendMessage(chatId, formatRatesList(rates), {
    parse_mode: "HTML",
    ...ratesKeyboard(),
  });
}

async function sendRate(chatId, code) {
  const rates = await getRates();
  const rate = rates.get(code.toUpperCase());

  if (!rate) {
    await bot.sendMessage(chatId, "Bunday valyuta topilmadi. Masalan: USD, EUR, RUB.", ratesKeyboard());
    return;
  }

  await bot.sendMessage(chatId, formatRate(rate), {
    parse_mode: "HTML",
    ...ratesKeyboard(),
  });
}

bot.onText(/\/start|\/help/, async (msg) => {
  await bot.sendMessage(
    msg.chat.id,
    [
      "Assalomu alaykum! CBU kurslari bo'yicha bot.",
      "",
      "Kurs ko'rish: <code>USD</code>",
      "Konvertatsiya: <code>100 usd</code> yoki <code>100000 uzs usd</code>",
    ].join("\n"),
    {
      parse_mode: "HTML",
      ...mainKeyboard(),
    },
  );
});

bot.onText(/\/kurs|\/rates/, async (msg) => {
  await sendRates(msg.chat.id);
});

bot.on("message", async (msg) => {
  const text = msg.text?.trim();

  if (!text || text.startsWith("/")) {
    return;
  }

  try {
    const code = text.toUpperCase();

    if (/^[A-Z]{3}$/.test(code)) {
      await sendRate(msg.chat.id, code);
      return;
    }

    const conversion = parseConversion(text);
    if (conversion) {
      const rates = await getRates();
      const result = convert(conversion, rates);

      await bot.sendMessage(msg.chat.id, result || "Konvertatsiya uchun valyuta topilmadi.", {
        parse_mode: "HTML",
        ...ratesKeyboard(),
      });
      return;
    }

    await bot.sendMessage(
      msg.chat.id,
      "Tushunmadim. Valyuta kodi yoki summa yuboring.\nMasalan: <code>USD</code>, <code>100 usd</code>",
      {
        parse_mode: "HTML",
        ...mainKeyboard(),
      },
    );
  } catch (error) {
    console.error(error);
    await bot.sendMessage(msg.chat.id, "Xatolik yuz berdi. Birozdan keyin qayta urinib ko'ring.");
  }
});

bot.on("callback_query", async (query) => {
  const chatId = query.message.chat.id;
  const data = query.data || "";

  try {
    await bot.answerCallbackQuery(query.id);

    if (data === "menu") {
      await bot.sendMessage(chatId, "Kerakli bo'limni tanlang:", mainKeyboard());
    } else if (data === "rates") {
      await sendRates(chatId);
    } else if (data.startsWith("rate:")) {
      await sendRate(chatId, data.split(":")[1]);
    }
  } catch (error) {
    console.error(error);
    await bot.sendMessage(chatId, "Xatolik yuz berdi. Birozdan keyin qayta urinib ko'ring.");
  }
});

bot.on("polling_error", (error) => {
  console.error("Polling xatosi:", error.message);
});

console.log("Smart Valute Bot ishga tushdi. To'xtatish uchun Ctrl+C bosing.");
