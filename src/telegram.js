export class TelegramClient {
  constructor(botToken) {
    if (!botToken) throw new Error("Bot token tidak ditemukan!");
    this.apiUrl = `https://api.telegram.org/bot${botToken}`;
  }

  async sendChatAction(chatId, action = 'typing') {
    try {
      await fetch(`${this.apiUrl}/sendChatAction`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: chatId, action })
      });
    } catch (err) {
      console.error("[Action Error]:", err.message);
    }
  }

  async sendMessage(chatId, text, options = {}) {
    const payload = {
      chat_id: chatId,
      text: text,
      parse_mode: options.parse_mode !== undefined ? options.parse_mode : 'Markdown',
      ...options
    };

    let response = await fetch(`${this.apiUrl}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    // Fallback jika Markdown formatting invalid
    if (!response.ok && payload.parse_mode) {
      delete payload.parse_mode;
      response = await fetch(`${this.apiUrl}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
    }

    return response.json();
  }

  async sendDocument(chatId, filename, fileContent, caption = '', replyToMessageId = null) {
    const formData = new FormData();
    formData.append('chat_id', chatId);
    if (replyToMessageId) formData.append('reply_to_message_id', replyToMessageId);
    if (caption) formData.append('caption', caption);

    const blob = new Blob([fileContent], { type: 'text/plain;charset=utf-8' });
    formData.append('document', blob, filename);

    const res = await fetch(`${this.apiUrl}/sendDocument`, {
      method: 'POST',
      body: formData
    });

    return res.json();
  }
}