// SPDX-License-Identifier: AGPL-3.0-or-later
/**
 * Anonymous form delivery.
 *
 * Submits Support / Contact forms to a free email-forwarding service so the
 * site owner receives messages WITHOUT exposing their real address in the
 * client bundle:
 *
 *   - Web3Forms  — opaque `access_key` (a UUID, not an email). Free 250/mo.
 *   - FormSubmit — `/el/<alias>` endpoint hides the real address behind an
 *                  opaque alias string.
 *
 * If neither is configured the caller can fall back to a `mailto:` link.
 */

const WEB3FORMS_KEY = import.meta.env.VITE_WEB3FORMS_KEY as string | undefined
const FORMSUBMIT_ID = import.meta.env.VITE_FORMSUBMIT_ID as string | undefined

export interface FormPayload {
  subject: string
  message: string
  name?: string
  email?: string
  /** arbitrary extra fields (area, severity, steps, …) */
  meta?: Record<string, string>
}

export interface FormResult {
  ok: boolean
  /** no service configured — caller should use a mailto fallback */
  fallback?: boolean
  error?: string
}

export function isFormServiceConfigured(): boolean {
  return Boolean(WEB3FORMS_KEY || FORMSUBMIT_ID)
}

export async function submitForm(payload: FormPayload): Promise<FormResult> {
  if (WEB3FORMS_KEY) return submitWeb3Forms(payload)
  if (FORMSUBMIT_ID) return submitFormSubmit(payload)
  return { ok: false, fallback: true }
}

async function submitWeb3Forms(payload: FormPayload): Promise<FormResult> {
  try {
    const body: Record<string, string> = {
      access_key: WEB3FORMS_KEY as string,
      subject: payload.subject,
      message: payload.message,
      from_name: payload.name || 'Skirnir visitor',
      // honeypot — empty for humans; bots that auto-fill every field trip it.
      // Enable "Botcheck" in the Web3Forms dashboard to enforce.
      botcheck: '',
      ...(payload.email ? { email: payload.email, replyto: payload.email } : {}),
      ...(payload.meta ?? {}),
    }
    const res = await fetch('https://api.web3forms.com/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(body),
    })
    const json = (await res.json()) as { success?: boolean; message?: string }
    return json.success
      ? { ok: true }
      : { ok: false, error: json.message || 'Submission failed' }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'Network error' }
  }
}

async function submitFormSubmit(payload: FormPayload): Promise<FormResult> {
  try {
    const body: Record<string, string> = {
      _subject: payload.subject,
      message: payload.message,
      name: payload.name || 'Skirnir visitor',
      ...(payload.email ? { email: payload.email } : {}),
      ...(payload.meta ?? {}),
    }
    const res = await fetch(`https://formsubmit.co/ajax/el/${FORMSUBMIT_ID}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(body),
    })
    const json = (await res.json()) as { success?: string | boolean }
    const ok = json.success === true || json.success === 'true'
    return ok ? { ok: true } : { ok: false, error: 'Submission failed' }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'Network error' }
  }
}
