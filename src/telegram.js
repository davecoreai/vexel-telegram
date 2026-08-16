export class TelegramClient {
  constructor(botToken) {
    if (!botToken) {
      throw new Error("Bot token tidak ditemukan!");
    }

    this.apiUrl = `https://api.telegram.org/bot${botToken}`;
  }

  /**
   * Request umum ke Telegram Bot API
   */
  async request(method, payload) {
    const response = await fetch(
      `${this.apiUrl}/${method}`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify(payload)
      }
    );

    let data;

    try {
      data = await response.json();
    } catch {
      throw new Error(
        `Telegram API mengembalikan response tidak valid (${response.status})`
      );
    }

    if (!response.ok || !data.ok) {
      throw new Error(
        data?.description ||
        `Telegram API error (${response.status})`
      );
    }

    return data;
  }

  /**
   * Menampilkan status typing/uploading di Telegram
   */
  async sendChatAction(
    chatId,
    action = "typing"
  ) {
    try {
      return await this.request(
        "sendChatAction",
        {
          chat_id: chatId,
          action
        }
      );
    } catch (err) {
      console.error(
        "[Telegram Action Error]:",
        err.message
      );

      return null;
    }
  }

  /**
   * Mengirim pesan teks
   */
  async sendMessage(
    chatId,
    text,
    options = {}
  ) {
    const {
      parse_mode = "Markdown",
      ...otherOptions
    } = options;

    const payload = {
      ...otherOptions,
      chat_id: chatId,
      text
    };

    if (parse_mode) {
      payload.parse_mode = parse_mode;
    }

    try {
      return await this.request(
        "sendMessage",
        payload
      );

    } catch (err) {
      /*
       * Telegram terkadang menolak pesan karena
       * karakter Markdown yang tidak valid.
       *
       * Coba ulang tanpa parse_mode.
       */

      if (parse_mode) {
        console.warn(
          "[Telegram Markdown Fallback]:",
          err.message
        );

        const fallbackPayload = {
          ...otherOptions,
          chat_id: chatId,
          text
        };

        return await this.request(
          "sendMessage",
          fallbackPayload
        );
      }

      throw err;
    }
  }

  /**
   * Mengirim file sebagai document
   */
  async sendDocument(
    chatId,
    filename,
    fileContent,
    caption = "",
    replyToMessageId = null,
    options = {}
  ) {
    const formData = new FormData();

    formData.append(
      "chat_id",
      String(chatId)
    );

    /*
     * Reply ke pesan tertentu
     */
    if (replyToMessageId) {
      formData.append(
        "reply_to_message_id",
        String(replyToMessageId)
      );
    }

    /*
     * Caption file
     */
    if (caption) {
      formData.append(
        "caption",
        caption
      );

      /*
       * Gunakan Markdown secara default
       */
      formData.append(
        "parse_mode",
        options.parse_mode || "Markdown"
      );
    }

    /*
     * Tambahan Telegram options
     */
    if (options.disable_notification) {
      formData.append(
        "disable_notification",
        "true"
      );
    }

    if (options.protect_content) {
      formData.append(
        "protect_content",
        "true"
      );
    }

    /*
     * Buat file
     */
    const blob = new Blob(
      [fileContent],
      {
        type: "text/plain;charset=utf-8"
      }
    );

    formData.append(
      "document",
      blob,
      filename
    );

    let response = await fetch(
      `${this.apiUrl}/sendDocument`,
      {
        method: "POST",
        body: formData
      }
    );

    let data;

    try {
      data = await response.json();
    } catch {
      throw new Error(
        `Response sendDocument tidak valid (${response.status})`
      );
    }

    /*
     * Jika caption Markdown error,
     * coba kirim ulang tanpa parse_mode.
     */
    if (
      (!response.ok || !data.ok) &&
      caption &&
      options.parse_mode !== null
    ) {
      console.warn(
        "[Telegram Document Markdown Fallback]:",
        data?.description || response.status
      );

      const fallbackFormData =
        new FormData();

      fallbackFormData.append(
        "chat_id",
        String(chatId)
      );

      if (replyToMessageId) {
        fallbackFormData.append(
          "reply_to_message_id",
          String(replyToMessageId)
        );
      }

      if (caption) {
        fallbackFormData.append(
          "caption",
          caption
        );
      }

      if (options.disable_notification) {
        fallbackFormData.append(
          "disable_notification",
          "true"
        );
      }

      if (options.protect_content) {
        fallbackFormData.append(
          "protect_content",
          "true"
        );
      }

      const fallbackBlob = new Blob(
        [fileContent],
        {
          type: "text/plain;charset=utf-8"
        }
      );

      fallbackFormData.append(
        "document",
        fallbackBlob,
        filename
      );

      response = await fetch(
        `${this.apiUrl}/sendDocument`,
        {
          method: "POST",
          body: fallbackFormData
        }
      );

      try {
        data = await response.json();
      } catch {
        throw new Error(
          `Response fallback sendDocument tidak valid (${response.status})`
        );
      }
    }

    if (!response.ok || !data.ok) {
      throw new Error(
        data?.description ||
        `Gagal mengirim document (${response.status})`
      );
    }

    return data;
  }
}