import {
  createInvitationOperationId,
  invitationOperationIdSchema,
  invitationOperationTimestamp,
} from '@amcore/shared'

import 'client-only'

export async function invitationOperation(
  binding: string,
  path: string,
  input: unknown,
  previous?: { key: string; id: string }
) {
  // Keep the operation across remounts in this tab without storing the email.
  const bytes = new TextEncoder().encode(JSON.stringify([binding, path, input]))
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  const key = `amspace:invitation:v1:${btoa(String.fromCharCode(...new Uint8Array(digest)))}`
  const recent = (candidate: string | null | undefined) => {
    const parsed = invitationOperationIdSchema.safeParse(candidate)
    return parsed.success && Date.now() - invitationOperationTimestamp(parsed.data) < 86_400_000
      ? parsed.data
      : undefined
  }
  let id = (previous?.key === key && recent(previous.id)) || createInvitationOperationId()
  try {
    id = recent(sessionStorage.getItem(key)) ?? id
    sessionStorage.setItem(key, id)
  } catch {
    // The mounted form can still retry when browser storage is unavailable.
  }
  return {
    id,
    key,
    clear() {
      try {
        if (sessionStorage.getItem(key) === id) sessionStorage.removeItem(key)
      } catch {
        // A storage failure cannot undo a confirmed invitation.
      }
    },
  }
}
