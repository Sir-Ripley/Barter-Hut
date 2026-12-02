import { createHmac, timingSafeEqual } from 'crypto';

/** Twilio webhook helpers: signature validation + TwiML replies. */

export function twilioConfigured(): boolean {
  return Boolean(process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_FROM);
}

function publicUrl(): string {
  return (process.env.BARTER_HUT_PUBLIC_URL || process.env.NEXT_PUBLIC_SITE_URL || 'https://barter-hut.quantumaffinitygravity.com').replace(/\/$/, '');
}

function expectedSignature(url: string, params: Record<string, string>, token: string): string {
  const data = url + Object.keys(params).sort().map((k) => `${k}${params[k]}`).join('');
  return createHmac('sha1', token).update(data).digest('base64');
}

/** Validate X-Twilio-Signature against the public URL Twilio was given
 *  (and the raw request URL as a fallback for proxy differences). */
export function validTwilioSignature(req: Request, params: Record<string, string>, path: string): boolean {
  const token = process.env.TWILIO_AUTH_TOKEN;
  const signature = req.headers.get('x-twilio-signature');
  if (!token || !signature) return false;
  const candidates = [`${publicUrl()}${path}`, req.url];
  return candidates.some((url) => {
    const expected = expectedSignature(url, params, token);
    const a = Buffer.from(expected);
    const b = Buffer.from(signature);
    return a.length === b.length && timingSafeEqual(a, b);
  });
}

export async function readTwilioParams(req: Request): Promise<Record<string, string>> {
  const params: Record<string, string> = {};
  try {
    const body = await req.text();
    new URLSearchParams(body).forEach((value, key) => {
      params[key] = value;
    });
  } catch {
    /* empty params -> signature validation will fail closed */
  }
  return params;
}

function xmlEscape(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export function twiml(message?: string): Response {
  const body = message
    ? `<?xml version="1.0" encoding="UTF-8"?><Response><Message>${xmlEscape(message)}</Message></Response>`
    : `<?xml version="1.0" encoding="UTF-8"?><Response></Response>`;
  return new Response(body, { headers: { 'Content-Type': 'text/xml; charset=utf-8' } });
}
