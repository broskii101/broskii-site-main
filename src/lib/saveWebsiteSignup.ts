type WebsiteSignup =
  | { source: 'newsletter'; email: string; name?: string }
  | { source: 'waitlist'; email: string; name: string; tripId: string; phone?: string }
  | { source: 'familyInterest'; email: string; name: string; tripKey: string };

export async function saveWebsiteSignup(signup: WebsiteSignup) {
  const response = await fetch('/.netlify/functions/saveWebsiteSignup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(signup),
  });
  if (response.ok) return { error: null };
  const result = await response.json().catch(() => ({}));
  return { error: { code: result.code, message: result.message || 'Something went wrong. Please try again.' } };
}
