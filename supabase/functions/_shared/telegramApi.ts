import type { BotCommandDefinition } from "./commands.ts";

export interface TelegramUser {
  id: number;
  is_bot?: boolean;
  first_name?: string;
  username?: string;
}

export interface TelegramChat {
  id: number;
  type: "private" | "group" | "supergroup" | "channel";
}

export interface TelegramPhotoSize {
  file_id: string;
  file_unique_id: string;
  width: number;
  height: number;
  file_size?: number;
}

export interface TelegramMessage {
  message_id: number;
  from?: TelegramUser;
  chat: TelegramChat;
  date: number;
  text?: string;
  caption?: string;
  photo?: TelegramPhotoSize[];
  document?: {
    file_id: string;
    mime_type?: string;
    file_name?: string;
    file_size?: number;
  };
}

export interface TelegramCallbackQuery {
  id: string;
  from: TelegramUser;
  message?: TelegramMessage;
  data?: string;
}

export interface TelegramUpdate {
  update_id: number;
  message?: TelegramMessage;
  callback_query?: TelegramCallbackQuery;
}

export interface TelegramInlineButton {
  text: string;
  callback_data?: string;
  url?: string;
}

export interface TelegramInlineKeyboardMarkup {
  inline_keyboard: TelegramInlineButton[][];
}

const textEncoder = new TextEncoder();

export function escapeHtml(input: string): string {
  return input
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export function truncateLabel(input: string, maxChars = 28): string {
  const chars = [...input.trim()];
  if (chars.length <= maxChars) return chars.join("");
  return `${chars.slice(0, Math.max(1, maxChars - 1)).join("")}…`;
}

export function cbButton(text: string, callbackData: string): TelegramInlineButton {
  const bytes = textEncoder.encode(callbackData).length;
  if (bytes > 64) {
    throw new Error(`Telegram callback_data exceeds 64 bytes (${bytes}): ${callbackData}`);
  }
  return { text, callback_data: callbackData };
}

export function urlButton(text: string, url: string): TelegramInlineButton {
  return { text, url };
}

export function buildInlineKeyboard(rows: TelegramInlineButton[][]): TelegramInlineKeyboardMarkup {
  return {
    inline_keyboard: rows.filter((r) => r.length > 0),
  };
}

interface TelegramApiResponse<T> {
  ok: boolean;
  result?: T;
  description?: string;
  error_code?: number;
}

async function callTelegram<T>(
  botToken: string,
  method: string,
  payload: Record<string, unknown>,
): Promise<T> {
  const res = await fetch(`https://api.telegram.org/bot${botToken}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  const json = (await res.json()) as TelegramApiResponse<T>;
  if (!json.ok) {
    throw new Error(`Telegram ${method} error (${json.error_code ?? res.status}): ${json.description ?? "unknown"}`);
  }
  return json.result as T;
}

export async function sendMessage(
  botToken: string,
  chatId: number,
  htmlText: string,
  replyMarkup?: TelegramInlineKeyboardMarkup,
): Promise<TelegramMessage> {
  return await callTelegram<TelegramMessage>(botToken, "sendMessage", {
    chat_id: chatId,
    text: htmlText,
    parse_mode: "HTML",
    disable_web_page_preview: true,
    ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
  });
}

export async function sendPhoto(
  botToken: string,
  chatId: number,
  photoUrl: string,
  captionHtml: string,
  replyMarkup?: TelegramInlineKeyboardMarkup,
): Promise<TelegramMessage> {
  const safeCaption = captionHtml.length > 1000 ? `${captionHtml.slice(0, 995)}...` : captionHtml;
  try {
    return await callTelegram<TelegramMessage>(botToken, "sendPhoto", {
      chat_id: chatId,
      photo: photoUrl,
      caption: safeCaption,
      parse_mode: "HTML",
      ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
    });
  } catch {
    // Graceful fallback if signed URL or photo fetch fails on Telegram side
    return await sendMessage(botToken, chatId, captionHtml, replyMarkup);
  }
}

export async function editMessageText(
  botToken: string,
  chatId: number,
  messageId: number,
  htmlText: string,
  replyMarkup?: TelegramInlineKeyboardMarkup,
): Promise<void> {
  try {
    await callTelegram(botToken, "editMessageText", {
      chat_id: chatId,
      message_id: messageId,
      text: htmlText,
      parse_mode: "HTML",
      disable_web_page_preview: true,
      ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes("message is not modified")) {
      return;
    }
    if (msg.includes("there is no text in the message to edit")) {
      await sendMessage(botToken, chatId, htmlText, replyMarkup);
      return;
    }
    throw err;
  }
}

export async function editOrSend(
  botToken: string,
  chatId: number,
  messageId: number | undefined,
  htmlText: string,
  replyMarkup?: TelegramInlineKeyboardMarkup,
): Promise<void> {
  if (messageId) {
    try {
      await editMessageText(botToken, chatId, messageId, htmlText, replyMarkup);
      return;
    } catch {
      // Fallback to sending fresh message if original message is too old or uneditable
    }
  }
  await sendMessage(botToken, chatId, htmlText, replyMarkup);
}

export async function answerCallbackQuery(
  botToken: string,
  callbackQueryId: string,
  text?: string,
  showAlert = false,
): Promise<void> {
  try {
    await callTelegram(botToken, "answerCallbackQuery", {
      callback_query_id: callbackQueryId,
      ...(text ? { text: truncateLabel(text, 180) } : {}),
      show_alert: showAlert,
    });
  } catch {
    // Ignore expired callback query errors so user flow continues smoothly
  }
}

export async function getTelegramFileBytes(
  botToken: string,
  fileId: string,
): Promise<{ bytes: Uint8Array; ext: string; contentType: string }> {
  const fileInfo = await callTelegram<{ file_path?: string }>(botToken, "getFile", {
    file_id: fileId,
  });
  if (!fileInfo.file_path) {
    throw new Error("Telegram getFile returned no file_path");
  }

  const downloadRes = await fetch(
    `https://api.telegram.org/file/bot${botToken}/${fileInfo.file_path}`,
  );
  if (!downloadRes.ok) {
    throw new Error(`Failed downloading Telegram file (${downloadRes.status})`);
  }

  const buf = new Uint8Array(await downloadRes.arrayBuffer());
  const lower = fileInfo.file_path.toLowerCase();
  if (lower.endsWith(".png")) {
    return { bytes: buf, ext: "png", contentType: "image/png" };
  }
  if (lower.endsWith(".webp")) {
    return { bytes: buf, ext: "webp", contentType: "image/webp" };
  }
  return { bytes: buf, ext: "jpg", contentType: "image/jpeg" };
}

export async function setMyCommands(
  botToken: string,
  commands: BotCommandDefinition[],
): Promise<void> {
  await callTelegram(botToken, "setMyCommands", { commands });
}
