// Fire-and-forget Telegram message. Never throws; never logs the bot token.
// chat "" is the server's own chat (TELEGRAM_CHAT_ID).
export async function notify(text: string, chat = ""): Promise<boolean> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = chat || process.env.TELEGRAM_CHAT_ID;
  if (!token || !chatId) {
    console.error("telegram: not configured");
    return false;
  }
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text, disable_web_page_preview: true }),
      signal: AbortSignal.timeout(5_000),
    });
    if (!res.ok) console.error(`telegram: HTTP ${res.status}`);
    return res.ok;
  } catch (err) {
    console.error(`telegram: send failed (${err instanceof Error ? err.name : "unknown"})`);
    return false;
  }
}
