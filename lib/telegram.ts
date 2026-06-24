// Telegram approval channel: send the post preview with buttons, wait for the tap.

const api = (token: string, method: string) =>
  `https://api.telegram.org/bot${token}/${method}`;

// Sends the ship card + post text with ✅/❌ buttons. Returns the message_id.
export async function sendForApproval(
  token: string,
  chatId: string,
  png: Buffer,
  caption: string,
): Promise<number> {
  const form = new FormData();
  form.set("chat_id", chatId);
  form.set("caption", caption);
  form.set("photo", new Blob([png as BlobPart], { type: "image/png" }), "card.png");
  form.set(
    "reply_markup",
    JSON.stringify({
      inline_keyboard: [
        [
          { text: "✅ Aprobar y postear", callback_data: "approve" },
          { text: "❌ Descartar", callback_data: "discard" },
        ],
      ],
    }),
  );

  const res = await fetch(api(token, "sendPhoto"), { method: "POST", body: form });
  const data: any = await res.json();
  if (!data.ok) throw new Error("sendPhoto: " + data.description);
  return data.result.message_id;
}

// Like sendForApproval but the buttons carry a Redis key (for the webhook flow).
export async function sendForApprovalKeyed(
  token: string,
  chatId: string,
  png: Uint8Array,
  caption: string,
  key: string,
): Promise<void> {
  const form = new FormData();
  form.set("chat_id", chatId);
  form.set("caption", caption);
  form.set("photo", new Blob([png as BlobPart], { type: "image/png" }), "card.png");
  form.set(
    "reply_markup",
    JSON.stringify({
      inline_keyboard: [
        [
          { text: "✅ Aprobar y postear", callback_data: `a:${key}` },
          { text: "❌ Descartar", callback_data: `d:${key}` },
        ],
      ],
    }),
  );
  const res = await fetch(api(token, "sendPhoto"), { method: "POST", body: form });
  const data: any = await res.json();
  if (!data.ok) throw new Error("sendPhoto: " + data.description);
}

export type Decision = "approve" | "discard" | "timeout";

// Long-polls for the user's button tap. Returns the decision.
export async function waitForDecision(
  token: string,
  chatId: string,
  timeoutSec = 300,
): Promise<Decision> {
  const deadline = Date.now() + timeoutSec * 1000;
  let offset = 0;

  while (Date.now() < deadline) {
    const url =
      api(token, "getUpdates") +
      `?offset=${offset}&timeout=25&allowed_updates=${encodeURIComponent('["callback_query"]')}`;
    const res = await fetch(url);
    const data: any = await res.json();
    if (!data.ok) continue;

    for (const upd of data.result) {
      offset = upd.update_id + 1;
      const cq = upd.callback_query;
      if (!cq || String(cq.message?.chat?.id) !== String(chatId)) continue;

      const decision: Decision = cq.data === "approve" ? "approve" : "discard";
      await fetch(api(token, "answerCallbackQuery"), {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          callback_query_id: cq.id,
          text: decision === "approve" ? "Posteando en X…" : "Descartado",
        }),
      });
      return decision;
    }
  }
  return "timeout";
}

// Sends a plain status message (after posting, or on discard).
export async function notify(token: string, chatId: string, text: string): Promise<void> {
  await fetch(api(token, "sendMessage"), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ chat_id: chatId, text, disable_web_page_preview: true }),
  });
}
