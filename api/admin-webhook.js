import { TelegramClient } from "../src/telegram.js";

export default async function handler(req, res) {
  // Hanya menerima POST
  if (req.method !== "POST") {
    return res.status(405).send("Method Not Allowed");
  }

  const {
    TELEGRAM_BOT_TOKEN,
    ADMIN_BOT_TOKEN,
    ADMIN_TELEGRAM_ID
  } = process.env;

  // Validasi environment variable
  if (!TELEGRAM_BOT_TOKEN || !ADMIN_BOT_TOKEN) {
    console.error("Telegram token belum dikonfigurasi.");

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

  // Tidak ada pesan teks
  if (!message || !message.text) {
    return res.status(200).send("OK");
  }

  const senderId = String(message.from?.id || "");

  const adminBotClient =
    new TelegramClient(ADMIN_BOT_TOKEN);

  const vexelClient =
    new TelegramClient(TELEGRAM_BOT_TOKEN);

  /*
   * ==============================
   * VERIFIKASI ADMIN
   * ==============================
   */

  if (
    ADMIN_TELEGRAM_ID &&
    senderId !== String(ADMIN_TELEGRAM_ID)
  ) {
    await adminBotClient.sendMessage(
      message.chat.id,
      "Akses ditolak. Anda bukan Administrator bot ini."
    );

    return res.status(200).send("Unauthorized");
  }

  const text = message.text.trim();

  let targetUserId = null;
  let replyContent = "";

  /*
   * ==============================
   * OPSI 1
   * ADMIN REPLY PESAN LAPORAN
   * ==============================
   */

  if (
    message.reply_to_message &&
    message.reply_to_message.text
  ) {
    const originalText =
      message.reply_to_message.text;

    const idMatch =
      originalText.match(
        /User ID:\s*`?(\d+)`?/i
      ) ||
      originalText.match(
        /ID:\s*`?(\d+)`?/i
      );

    if (idMatch && idMatch[1]) {
      targetUserId = idMatch[1];
      replyContent = text;
    }
  }

  /*
   * ==============================
   * OPSI 2
   * /reply USER_ID PESAN
   * ==============================
   */

  if (
    !targetUserId &&
    text.startsWith("/reply")
  ) {
    const parts = text.split(/\s+/);

    if (parts.length >= 3) {
      targetUserId = parts[1];

      replyContent =
        parts
          .slice(2)
          .join(" ")
          .trim();
    } else {
      await adminBotClient.sendMessage(
        message.chat.id,
        "Format salah.\n\n" +
        "Gunakan:\n" +
        "/reply <USER_ID> <pesan>\n\n" +
        "atau cukup Reply pesan laporan."
      );

      return res.status(200).send("Bad Format");
    }
  }

  /*
   * ==============================
   * KIRIM BALASAN KE USER
   * ==============================
   */

  if (
    targetUserId &&
    replyContent
  ) {
    try {
      const userMessage =
        `*Balasan dari Admin / @danzyzid:*\n\n` +
        `${replyContent}\n\n` +
        `_Jika masih ada yang ingin ditanyakan, gunakan perintah /laporan kembali._`;

      await vexelClient.sendMessage(
        targetUserId,
        userMessage
      );

      /*
       * KONFIRMASI KE ADMIN
       */

      await adminBotClient.sendMessage(
        message.chat.id,
        `*Balasan berhasil dikirimkan.*\n\n` +
        `User ID: \`${targetUserId}\``,
        {
          reply_to_message_id:
            message.message_id
        }
      );

    } catch (err) {
      console.error(
        "[Relay Error]:",
        err
      );

      await adminBotClient.sendMessage(
        message.chat.id,
        `Gagal mengirim balasan ke User ID \`${targetUserId}\`.\n\n` +
        `Error: ${err.message}`,
        {
          reply_to_message_id:
            message.message_id
        }
      );
    }

    return res.status(200).send("OK");
  }


  await adminBotClient.sendMessage(
    message.chat.id,
    `*Panel Relay Admin Vexel*\n\n` +
    `Untuk membalas laporan user:\n\n` +
    `1. Reply pesan laporan yang masuk.\n` +
    `2. Atau gunakan:\n` +
    `/reply <USER_ID> <Pesan Anda>`
  );

  return res.status(200).send("OK");
}