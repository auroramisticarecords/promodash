import { env } from "./env.ts";
import type { Release, Track } from "./db/schema.ts";
import { day, duration, firstName } from "./format.ts";

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Fills {first_name}, {name}, {release_title} and {expiry_date} in the label's message. */
export function fillFields(text: string, contactName: string, release: Release) {
  return text
    .replaceAll("{first_name}", firstName(contactName))
    .replaceAll("{name}", contactName)
    .replaceAll("{release_title}", release.title)
    .replaceAll("{expiry_date}", release.promoExpiresOn ? day(release.promoExpiresOn) : "the release date");
}

export const promoUrl = (token: string) => `${env.APP_URL}/p/${token}`;
export const unsubscribeUrl = (token: string) => `${env.APP_URL}/u/${token}`;
/** RFC 8058 one-click unsubscribe: mail apps POST here without showing a page. */
export const oneClickUnsubscribeUrl = (token: string) => `${env.APP_URL}/api/unsubscribe/${token}`;

/** The promo email, in the Gallery look of the promo page. Table layout and inline styles for mail apps. */
export function campaignEmail(o: { release: Release; tracks: Track[]; contactName: string; message: string; previewText: string; token: string }) {
  const { release: r, tracks } = o;
  const url = promoUrl(o.token);
  const unsub = unsubscribeUrl(o.token);
  const body = fillFields(o.message, o.contactName, r);
  const paragraphs = body.split(/\n{2,}/).map((p) => `<p style="margin:0 0 14px">${esc(p).replace(/\n/g, "<br>")}</p>`).join("");
  const font = "'Jost',Futura,'Century Gothic',Helvetica,Arial,sans-serif";
  const sans = "Inter,-apple-system,'Segoe UI',Helvetica,Arial,sans-serif";
  const meta = ["NEW RELEASE", r.catalogNumber, r.releaseDate && day(r.releaseDate).toUpperCase()].filter(Boolean).join(" · ");
  const expiry = r.promoExpiresOn ? ` and works until ${day(r.promoExpiresOn)}` : "";
  const rows = tracks
    .map(
      (t) => `<tr><td style="padding:14px 0;border-bottom:1px solid #e3e3e8;font-family:${font};font-size:20px;font-weight:300;width:40px;vertical-align:top">${String(t.position).padStart(2, "0")}</td>
<td style="padding:14px 0;border-bottom:1px solid #e3e3e8;font-family:${font};font-size:16px;color:#17171c">${esc(t.title)} (${esc(t.version)})<br><span style="font-size:13px;color:#5c5e70;letter-spacing:1px">${esc(t.artist)}</span></td>
<td style="padding:14px 0;border-bottom:1px solid #e3e3e8;font-family:${sans};font-size:12px;color:#5c5e70;text-align:right;vertical-align:top">${duration(t.durationSec)}</td></tr>`,
    )
    .join("");
  const html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(r.title)}</title></head>
<body style="margin:0;background:#f4f4f6">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(o.previewText)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f6"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border:1px solid #e3e3e8">
<tr><td align="center" style="padding:44px 44px 0;font-family:${font};font-weight:300;color:#17171c">
<div style="font-size:15px;letter-spacing:6px">AURORA MÍSTICA</div>
<div style="font-size:11px;letter-spacing:5px;color:#5c5e70;margin-top:6px">PROMO POOL</div></td></tr>
<tr><td style="padding:36px 44px 8px;font-family:${sans};font-size:15px;line-height:1.7;color:#2e2f38">${paragraphs}</td></tr>
${r.coverPath ? `<tr><td style="padding:12px 44px 0"><img src="${env.APP_URL}/api/files/cover/${r.id}" width="512" alt="${esc(r.title)} cover art" style="display:block;width:100%;max-width:512px;height:auto;border:0"></td></tr>` : ""}
<tr><td align="center" style="padding:30px 44px 0;font-family:${font};font-weight:300;color:#17171c">
<div style="font-size:12px;font-weight:400;letter-spacing:4px">${esc(meta)}</div>
${r.artist ? `<div style="font-size:22px;letter-spacing:8px;margin-top:18px">${esc(r.artist.toUpperCase())}</div>` : ""}
<div style="font-size:44px;line-height:1.1;letter-spacing:5px">${esc(r.title.toUpperCase())}</div>
${r.description ? `<p style="font-size:18px;font-style:italic;line-height:1.6;margin:16px 0 0">${esc(r.description)}</p>` : ""}</td></tr>
<tr><td style="padding:30px 44px 0"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid #17171c">${rows}</table></td></tr>
<tr><td align="center" style="padding:36px 44px 8px"><a href="${url}" style="display:inline-block;background:#17171c;color:#ffffff;text-decoration:none;font-family:${font};font-size:13px;letter-spacing:4px;padding:18px 36px">LISTEN &amp; DOWNLOAD</a></td></tr>
<tr><td align="center" style="padding:8px 44px 40px;font-family:${sans};font-size:12px;color:#5c5e70">This link is yours alone${expiry}. Please don't forward it.</td></tr>
</table>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px"><tr><td align="center" style="padding:20px 44px;font-family:${sans};font-size:12px;line-height:1.7;color:#5c5e70">
${esc(env.LABEL_ADDRESS)}<br>You get this because you're on the Aurora Mística promo list. <a href="${unsub}" style="color:#5c5e70">Unsubscribe</a></td></tr></table>
</td></tr></table></body></html>`;
  const text = `${body}

${[r.artist, r.title].filter(Boolean).join(" — ")}${r.catalogNumber ? ` [${r.catalogNumber}]` : ""}
${tracks.map((t) => `${String(t.position).padStart(2, "0")}  ${t.title} (${t.version}) — ${t.artist}`).join("\n")}

Listen & download: ${url}
This link is yours alone${expiry}. Please don't forward it.

${env.LABEL_ADDRESS}
Unsubscribe: ${unsub}`;
  return { html, text, url, unsubscribe: unsub, oneClick: oneClickUnsubscribeUrl(o.token) };
}

export const DEFAULT_MESSAGE = `Hi {first_name},

This is your private promo copy of {release_title}.

Listen, tell us what you think, and the WAVs are yours. Your link works until {expiry_date}.

Thank you for the support,
Aurora Mística`;
