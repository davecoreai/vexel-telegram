import { TelegramClient } from '../../src/telegram.js';

export const handler = async (event) => {
  if (event.httpMethod !== 'POST') return { statusCode: 405, body: 'Method Not Allowed' };

  const {
    TELEGRAM_BOT_TOKEN,
    ADMIN_BOT_TOKEN,
    ADMIN_TELEGRAM_ID
  } = process.env;

  let body;
  try {
    body = JSON.parse(event.body);
  } catch (err) {
    return { statusCode: 400, body: 'Invalid JSON' };
  }

  const message = body.message || body.edited_message;
  if (!message || !message.text) return { statusCode: 200, body: 'OK' };

  const senderId = String(message.from.id);
  const adminBotClient = new TelegramClient(ADMIN_BOT_TOKEN);
  const vexelClient = new TelegramClient(TELEGRAM_BOT_TOKEN);

  // Verifikasi hanya Admin yang berhak membalas
  if (ADMIN_TELEGRAM_ID && senderId !== String(ADMIN_TELEGRAM_ID)) {
    await adminBotClient.sendMessage(message.chat.id, "⛔ Akses ditolak. Anda bukan Administrator bot ini.");
    return { statusCode: 200, body: 'Unauthorized' };
  }

  const text = message.text.trim();
  let targetUserId = null;
  let replyContent = "";

  // Opsi 1: Admin membalas pesan laporan via Telegram Reply
  if (message.reply_to_message && message.reply_to_message.text) {
    const originalText = message.reply_to_message.text;
    
    // Ekstraksi User ID Telegram pengirim dari format laporan
    const idMatch = originalText.match(/🆔 \*?User ID:\*?\s*`?(\d+)`?/i) || originalText.match(/ID:\s*`?(\d+)`?/i);
    if (idMatch && idMatch[1]) {
      targetUserId = idMatch[1];
      replyContent = text;
    }
  }

  // Opsi 2: Admin menggunakan format manual: /reply <USER_ID> <Pesan>
  if (!targetUserId && text.startsWith('/reply')) {
    const parts = text.split(' ');
    if (parts.length >= 3) {
      targetUserId = parts[1];
      replyContent = parts.slice(2).join(' ');
    } else {
      await adminBotClient.sendMessage(message.chat.id, "⚠️ Format salah. Gunakan: `/reply <USER_ID> <pesan>` atau cukup reply pesan laporan.");
      return { statusCode: 200, body: 'Bad Format' };
    }
  }

  if (targetUserId && replyContent) {
    try {
      // Vexel mengirimkan balasan Admin ke User
      const userMessage =
        `📬 *Balasan dari Admin / @danzyzid:*\n\n` +
        `${replyContent}\n\n` +
        `_Jika masih ada yang ingin ditanyakan, gunakan perintah /laporan kembali._`;

      await vexelClient.sendMessage(targetUserId, userMessage);

      // Beri konfirmasi ke Admin
      await adminBotClient.sendMessage(
        message.chat.id,
        `✅ *Balasan berhasil dikirimkan ke Pengguna (ID: \`${targetUserId}\`).*`,
        { reply_to_message_id: message.message_id }
      );
    } catch (err) {
      console.error("[Relay Error]:", err);
      await adminBotClient.sendMessage(
        message.chat.id,
        `❌ Gagal mengirim balasan ke ID \`${targetUserId}\`: ${err.message}`,
        { reply_to_message_id: message.message_id }
      );
    }
    return { statusCode: 200, body: 'OK' };
  }

  // Info status jika Admin chat tanpa reply
  await adminBotClient.sendMessage(
    message.chat.id,
    `🤖 *Panel Relay Admin Vexel*\n\nUntuk membalas laporan user:\n1. Tekan *Reply* pada pesan laporan yang masuk.\n2. Atau ketik: \`/reply <USER_ID> <Pesan Anda>\``
  );

  return { statusCode: 200, body: 'OK' };
};