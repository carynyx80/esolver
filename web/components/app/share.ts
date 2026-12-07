import { APP_NAME } from "@called/core";

export interface ShareCard { question: string; side: "YES" | "NO"; multiple: number; payout?: string }

function params(c: ShareCard) {
  const p = new URLSearchParams({ q: c.question.slice(0, 200), side: c.side, m: c.multiple.toFixed(2) });
  if (c.payout) p.set("p", c.payout);
  return p.toString();
}

export const ogImageUrl = (c: ShareCard) => `/api/og?${params(c)}`;
export const sharePageUrl = (origin: string, c: ShareCard) => `${origin}/app/share?${params(c)}`;

/** X web intent — opens a prefilled composer; the user decides whether to post. */
export function xIntentUrl(origin: string, c: ShareCard) {
  const text = `I called it. ${c.side} on "${c.question}" — ${c.multiple.toFixed(2)}× on ${APP_NAME}.`;
  const u = new URLSearchParams({ text, url: sharePageUrl(origin, c) });
  return `https://twitter.com/intent/tweet?${u.toString()}`;
}
