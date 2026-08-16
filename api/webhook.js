import { GeminiService } from "../src/gemini.js";
import { TelegramClient } from "../src/telegram.js";
import { SecurityGuard } from "../src/security.js";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).send("Method Not Allowed");
  }

  const {
    TELEGRAM_BOT_TOKEN,
    ADMIN_BOT_TOKEN,
    ADMIN_TELEGRAM_ID,
    GEMINI_API_KEY,
    BOT_USERNAME
  } = process.env;

  if (!TELEGRAM_BOT_TOKEN || !GEMINI_API_KEY) {
    console.error("Environment variable belum lengkap.");

    return res.status(500).json({
      error: "Server configuration error"
    });
  }

  let body;

  try {
    body =
      typeof req.body === "string"
        ? JSON.parse(req.body)
        : req.body;
  } catch (err) {
    return res.status(400).send("Invalid JSON");
  }

  const message =
    body?.message ||
    body?.edited_message;

  if (!message || !message.text) {
    return res.status(200).send("OK");
  }

  const chatId = message.chat.id;
  const userId = message.from.id;

  const userFullName =
    `${message.from.first_name || ""} ${message.from.last_name || ""}`
      .trim() || "Anonymous";

  const username = message.from.username
    ? `@${message.from.username}`
    : "Tidak ada username";

  const messageId = message.message_id;

  const isGroup =
    message.chat.type === "group" ||
    message.chat.type === "supergroup";

  const rawText = message.text.trim();

  const botUser = BOT_USERNAME
    ? BOT_USERNAME
        .toLowerCase()
        .replace("@", "")
    : "vexelbot";

  const vexelClient =
    new TelegramClient(TELEGRAM_BOT_TOKEN);

  const adminBotClient =
    ADMIN_BOT_TOKEN
      ? new TelegramClient(ADMIN_BOT_TOKEN)
      : null;

  /*
   * ==============================
   * /start
   * ==============================
   */

  if (rawText.toLowerCase() === "/start") {
    const welcomeText =
      `*Hello! Saya Vexel.*\n\n` +
      `AI Agent cerdas dan realistis yang dibuat oleh ` +
      `*@danzyzid*, ditenagai oleh Google Gemini.\n\n` +
      `*Panduan Penggunaan:*\n` +
      `• Tanyakan apa saja: coding, website, logika, analisis, atau diskusi umum.\n` +
      `• *Buat Website / File:* Saya dapat mengirimkan file dokumen.\n` +
      `• *Laporan / Feedback:* Ketik /laporan untuk terhubung dengan Admin.\n\n` +
      `Kirimkan pertanyaanmu sekarang!`;

    await vexelClient.sendMessage(
      chatId,
      welcomeText,
      {
        reply_to_message_id: messageId
      }
    );

    return res.status(200).send("OK");
  }

  /*
   * ==============================
   * /laporan
   * ==============================
   */

  if (rawText.toLowerCase() === "/laporan") {
    await vexelClient.sendMessage(
      chatId,
      `*Apa yang ingin kamu sampaikan?*\n\n` +
      `_Silakan balas pesan ini dengan pesan/laporan lengkap yang ingin kamu kirimkan ke tim kami._`,
      {
        reply_to_message_id: messageId,
        reply_markup: {
          force_reply: true,
          input_field_placeholder:
            "Ketik laporan Anda di sini..."
        }
      }
    );

    return res.status(200).send("OK");
  }

  /*
   * ==============================
   * REPLY LAPORAN
   * ==============================
   */

  const isReplyingToReportPrompt =
    message.reply_to_message &&
    message.reply_to_message.text &&
    message.reply_to_message.text.includes(
      "Apa yang ingin kamu sampaikan?"
    );

  if (isReplyingToReportPrompt) {
    const securityCheck =
      SecurityGuard.validate(rawText);

    if (!securityCheck.safe) {
      await vexelClient.sendMessage(
        chatId,
        securityCheck.reason,
        {
          reply_to_message_id: messageId
        }
      );

      return res
        .status(200)
        .send("Security Triggered");
    }

    if (
      !adminBotClient ||
      !ADMIN_TELEGRAM_ID
    ) {
      await vexelClient.sendMessage(
        chatId,
        "Fitur laporan sedang dalam pemeliharaan.",
        {
          reply_to_message_id: messageId
        }
      );

      return res
        .status(200)
        .send("Admin Config Missing");
    }

    const reportForAdmin =
      `*[LAPORAN BARU DITERIMA]*\n\n` +
      `*Pengirim:* ${userFullName}\n` +
      `*Username:* ${username}\n` +
      `*User ID:* \`${userId}\`\n` +
      `*Waktu:* ${new Date().toISOString()}\n\n` +
      `*Isi Laporan / Pesan:*\n` +
      `${rawText}\n\n` +
      `*Cara Membalas:*\n` +
      `_Reply langsung pesan ini di Bot Admin._`;

    await adminBotClient.sendMessage(
      ADMIN_TELEGRAM_ID,
      reportForAdmin
    );

    await vexelClient.sendMessage(
      chatId,
      `*Laporan berhasil dikirim!*\n\n` +
      `Pesan Anda telah diteruskan ke Admin. ` +
      `Anda akan menerima balasan langsung di chat ini.`,
      {
        reply_to_message_id: messageId
      }
    );

    return res.status(200).send("OK");
  }

  /*
   * ==============================
   * GROUP HANDLER
   * ==============================
   */

  if (isGroup) {
    const isMentioned =
      rawText
        .toLowerCase()
        .includes(`@${botUser}`);

    const isRepliedToBot =
      message.reply_to_message &&
      message.reply_to_message.from &&
      message.reply_to_message.from.is_bot;

    const isCommand =
      rawText.startsWith("/vexel") ||
      rawText.startsWith("/ask");

    if (
      !isMentioned &&
      !isRepliedToBot &&
      !isCommand
    ) {
      return res
        .status(200)
        .send("Ignored Group Message");
    }
  }

  /*
   * ==============================
   * CLEAN PROMPT
   * ==============================
   */

  const cleanPrompt =
    rawText
      .replace(
        new RegExp(`@${botUser}`, "gi"),
        ""
      )
      .replace(
        /^\/(vexel|ask)\s*/i,
        ""
      )
      .trim();

  if (!cleanPrompt) {
    return res.status(200).send("OK");
  }

  /*
   * ==============================
   * SECURITY
   * ==============================
   */

  const securityCheck =
    SecurityGuard.validate(cleanPrompt);

  if (!securityCheck.safe) {
    await vexelClient.sendMessage(
      chatId,
      securityCheck.reason,
      {
        reply_to_message_id: messageId
      }
    );

    return res
      .status(200)
      .send("Security Triggered");
  }

  /*
   * ==============================
   * GEMINI
   * ==============================
   */

  try {
    await vexelClient.sendChatAction(
      chatId,
      "typing"
    );

    const gemini =
      new GeminiService(GEMINI_API_KEY);

    const contextHistory = [];

    if (
      message.reply_to_message &&
      message.reply_to_message.text
    ) {
      contextHistory.push({
        role:
          message.reply_to_message.from?.is_bot
            ? "model"
            : "user",

        parts: [
          {
            text:
              message.reply_to_message.text
          }
        ]
      });
    }

    const aiResponse =
      await gemini.generateReply(
        cleanPrompt,
        contextHistory
      );

    /*
     * ==============================
     * FILE EXTRACTION
     * ==============================
     */

    const fileRegex =
      /:::FILE:([a-zA-Z0-9_\-.]+):::\s*([\s\S]*?):::ENDFILE:::/g;

    let match;

    const generatedFiles = [];

    while (
      (match = fileRegex.exec(aiResponse)) !== null
    ) {
      generatedFiles.push({
        filename: match[1].trim(),
        content: match[2].trim()
      });
    }

    /*
     * ==============================
     * CLEAN AI RESPONSE
     * ==============================
     */

    const cleanedText =
      aiResponse
        .replace(fileRegex, "")
        .trim();

    if (cleanedText) {
      await vexelClient.sendMessage(
        chatId,
        cleanedText,
        {
          reply_to_message_id: messageId
        }
      );
    }

    /*
     * ==============================
     * SEND GENERATED FILES
     * ==============================
     */

    for (const file of generatedFiles) {
      await vexelClient.sendChatAction(
        chatId,
        "upload_document"
      );

      await vexelClient.sendDocument(
        chatId,
        file.filename,
        file.content,
        `File: *${file.filename}*`,
        messageId
      );
    }

  } catch (error) {
    console.error(
      "[Vercel Handler Error]:",
      error
    );

    try {
      await vexelClient.sendMessage(
        chatId,
        `Terjadi kesalahan internal: ${error.message}`,
        {
          reply_to_message_id: messageId
        }
      );
    } catch (telegramError) {
      console.error(
        "[Telegram Error]:",
        telegramError
      );
    }
  }

  return res.status(200).send("OK");
}