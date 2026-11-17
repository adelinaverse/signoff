import 'server-only';
import { Resend } from 'resend';
import { createServiceClient } from './supabase/server';

export const APP_NAME = process.env.NEXT_PUBLIC_APP_NAME || 'Sign Off';
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000').replace(/\/$/, '');

/**
 * Where replies go. The sending address can't receive mail, so replies go to REPLY_TO_EMAIL
 * if it's set, otherwise to the agency admins.
 */
async function replyTo(): Promise<string[] | undefined> {
  const set = (process.env.REPLY_TO_EMAIL || '').split(',').map((e) => e.trim()).filter(Boolean);
  if (set.length) return set;
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return undefined;
  try {
    const { data } = await createServiceClient().from('agency_admins').select('email');
    const admins = (data ?? []).map((a) => a.email as string).filter(Boolean);
    return admins.length ? admins : undefined;
  } catch {
    return undefined;
  }
}

export async function sendEmail(to: string[], subject: string, html: string) {
  if (!process.env.RESEND_API_KEY || to.length === 0) return { sent: false as const, reason: 'Email is not set up yet' };
  const resend = new Resend(process.env.RESEND_API_KEY);
  const { error } = await resend.emails.send({
    from: process.env.EMAIL_FROM || `${APP_NAME} <onboarding@resend.dev>`,
    to,
    replyTo: await replyTo(),
    subject,
    html,
  });
  if (error) return { sent: false as const, reason: error.message };
  return { sent: true as const };
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));

/** Plain, readable email: a line of intro, a list of posts, one button. */
export function digestHtml(opts: { intro: string; items: string[]; buttonLabel: string; buttonUrl: string }) {
  const items = opts.items.map((i) => `<li style="margin:0 0 6px">${esc(i)}</li>`).join('');
  return `<div style="font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;color:#1C2733;font-size:15px;line-height:1.5;max-width:520px">
<p>${esc(opts.intro)}</p>
<ul style="padding-left:18px">${items}</ul>
<p style="margin:24px 0"><a href="${opts.buttonUrl}" style="background:#1C2733;color:#fff;text-decoration:none;padding:12px 20px;border-radius:6px;display:inline-block">${esc(opts.buttonLabel)}</a></p>
<p style="color:#5F6B78;font-size:13px">Sent by ${esc(APP_NAME)}. Questions? Just reply to this email.</p>
</div>`;
}
