import { GeminiService } from '../../src/gemini.js';
import { TelegramClient } from '../../src/telegram.js';
import { SecurityGuard } from '../../src/security.js';

export const handler = async (event) => {
  if (event.httpMethod !== 'POST') return { statusCode: 405, body: 'Method Not Allowed' };

  const {
    TELEGRAM_BOT_TOKEN,
    ADMIN_BOT_TOKEN,
    ADMIN_TELEGRAM_ID,
    GEMINI_API_KEY,
    BOT_USERNAME
  } = process.env;

  let body;
  try {
    body = JSON.parse(event.body);
  } catch (err) {
    return { statusCode: 400, body: 'Invalid JSON' };
  }

  const message = body.message || body.edited_message;
  if (!message || !message.text) return { statusCode: 200, body: 'OK' };

  const chatId = message.chat.id;
  const userId = message.from.id;
  const userFullName = `${message.from.first_name || ''} ${message.from.last_name || ''}`.trim() || 'Anonymous';
  const username = message.from.username ? `@${message.from.username}` : 'Tidak ada username';
  const messageId = message.message_id;
  const isGroup = message.chat.type === 'group' || message.chat.type === 'supergroup';
  const rawText = message.text.trim();
  const botUser = BOT_USERNAME ? BOT_USERNAME.toLowerCase().replace('@', '') : 'vexelbot';

  const vexelClient = new TelegramClient(TELEGRAM_BOT_TOKEN);
  const adminBotClient = ADMIN_BOT_TOKEN ? new TelegramClient(ADMIN_BOT_TOKEN) : null;

  // 1. Perintah /start
  if (rawText.toLowerCase() === '/start') {
    const welcomeText =
      ` *Hello! Saya Vexel.*\n\n` +
      `AI Agent cerdas dan realistis yang dibuat oleh *@danzyzid*, ditenagai oleh Google Gemini.\n\n` +
      `📌 *Panduan Penggunaan:*\n` +
      `• Tanyakan apa saja: coding, website, logika, analisis, atau diskusi umum.\n` +
      `• *Buat Website / File:* Saya langsung mengirimkan file dokumen yang siap kamu download.\n` +
      `• *Laporan / Feedback:* Ketik /laporan untuk terhubung langsung dengan Admin/Owner.\n\n` +
      `Kirimkan pertanyaanmu sekarang!`;

    await vexelClient.sendMessage(chatId, welcomeText, { reply_to_message_id: messageId });
    return { statusCode: 200, body: 'OK' };
  }

  // 2. Perintah /laporan (Trigger Pertanyaan)
  if (rawText.toLowerCase() === '/laporan') {
    await vexelClient.sendMessage(
      chatId,
      `💬 *Apa yang ingin kamu sampaikan?*\n\n_Silakan balas (reply) pesan ini dengan pesan/laporan lengkap yang ingin kamu kirimkan ke tim kami._`,
      {
        reply_to_message_id: messageId,
        reply_markup: {
          force_reply: true,
          input_field_placeholder: "Ketik laporan Anda di sini..."
        }
      }
    );
    return { statusCode: 200, body: 'OK' };
  }

  // 3. Deteksi User Membalas Pertanyaan /laporan
  const isReplyingToReportPrompt = message.reply_to_message &&
    message.reply_to_message.text &&
    message.reply_to_message.text.includes("Apa yang ingin kamu sampaikan?");

  if (isReplyingToReportPrompt) {
    const securityCheck = SecurityGuard.validate(rawText);
    if (!securityCheck.safe) {
      await vexelClient.sendMessage(chatId, `⚠️ ${securityCheck.reason}`, { reply_to_message_id: messageId });
      return { statusCode: 200, body: 'Security Triggered' };
    }

    if (!adminBotClient || !ADMIN_TELEGRAM_ID) {
      await vexelClient.sendMessage(chatId, `❌ Fitur laporan sedang dalam pemeliharaan (Konfigurasi Admin belum lengkap).`, { reply_to_message_id: messageId });
      return { statusCode: 200, body: 'Admin Config Missing' };
    }

    // Format pesan yang akan diterima Bot 2 & Admin
    const reportForAdmin =
      `📩 *[LAPORAN BARU DITERIMA]*\n\n` +
      `👤 *Pengirim:* ${userFullName}\n` +
      `🔗 *Username:* ${username}\n` +
      `🆔 *User ID:* \`${userId}\`\n` +
      `📅 *Waktu:* ${new Date().toISOString()}\n\n` +
      `📝 *Isi Laporan / Pesan:*\n` +
      `${rawText}\n\n` +
      `💡 *Cara Membalas:* _Cukup balas (Reply) langsung pesan ini di Bot Kedua, balasan Anda akan otomatis sampai ke ${userFullName} via Vexel._`;

    // Bot 2 meneruskan laporan ke Admin/Owner
    await adminBotClient.sendMessage(ADMIN_TELEGRAM_ID, reportForAdmin);

    // Konfirmasi ke Pengguna
    await vexelClient.sendMessage(
      chatId,
      `✅ *Laporan berhasil dikirim!*\n\nPesan Anda telah diteruskan ke Admin. Anda akan menerima notifikasi balasan langsung di chat ini jika admin telah merespons. Terima kasih.`,
      { reply_to_message_id: messageId }
    );
    return { statusCode: 200, body: 'OK' };
  }

  // --- Penanganan AI Biasa (Gemini) ---
  if (isGroup) {
    const isMentioned = rawText.toLowerCase().includes(`@${botUser}`);
    const isRepliedToBot = message.reply_to_message &&
      message.reply_to_message.from &&
      message.reply_to_message.from.is_bot;

    if (!isMentioned && !isRepliedToBot && !rawText.startsWith('/vexel') && !rawText.startsWith('/ask')) {
      return { statusCode: 200, body: 'Ignored Group Message' };
    }
  }

  const cleanPrompt = rawText.replace(new RegExp(`@${botUser}`, 'gi'), '').replace(/^\/(vexel|ask)\s*/i, '').trim();

  // Validasi Keamanan
  const securityCheck = SecurityGuard.validate(cleanPrompt);
  if (!securityCheck.safe) {
    await vexelClient.sendMessage(chatId, `⚠️ ${securityCheck.reason}`, { reply_to_message_id: messageId });
    return { statusCode: 200, body: 'Security Triggered' };
  }

  try {
    await vexelClient.sendChatAction(chatId, 'typing');
    const gemini = new GeminiService(GEMINI_API_KEY);

    let contextHistory = [];
    if (message.reply_to_message && message.reply_to_message.text) {
      contextHistory.push({
        role: message.reply_to_message.from.is_bot ? 'model' : 'user',
        parts: [{ text: message.reply_to_message.text }]
      });
    }

    const aiResponse = await gemini.generateReply(cleanPrompt, contextHistory);

    // Ekstraksi file dokumen
    const fileRegex = /:::FILE:([a-zA-Z0-9_\-\.]+):::([\s\S]*?):::ENDFILE:::/g;
    let match;
    const generatedFiles = [];

    while ((match = fileRegex.exec(aiResponse)) !== null) {
      generatedFiles.push({
        filename: match[1].trim(),
        content: match[2].trim()
      });
    }

    const cleanedText = aiResponse.replace(fileRegex, '').trim();
    if (cleanedText) {
      await vexelClient.sendMessage(chatId, cleanedText, { reply_to_message_id: messageId });
    }

    for (const file of generatedFiles) {
      await vexelClient.sendChatAction(chatId, 'upload_document');
      await vexelClient.sendDocument(chatId, file.filename, file.content, `📄 File: *${file.filename}*`, messageId);
    }
  } catch (error) {
    console.error("[Handler Error]:", error);
    await vexelClient.sendMessage(chatId, `❌ Terjadi kesalahan internal: ${error.message}`, { reply_to_message_id: messageId });
  }

  return { statusCode: 200, body: 'OK' };
};