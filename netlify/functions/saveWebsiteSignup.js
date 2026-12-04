import { saveResendContact } from '../lib/saveResendContact.js';

const signupTables = {
  newsletter: 'subscribers',
  waitlist: 'waitlist',
  familyInterest: 'trip_priority_list',
};
const text = (value) => typeof value === 'string' ? value.trim() : '';
const reply = (statusCode, body) => ({
  statusCode,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});

export const handler = async (event) => {
  if (event.httpMethod !== 'POST') return reply(405, { message: 'Method not allowed.' });

  try {
    const { source, email: rawEmail, name: rawName, tripId, tripKey, phone } = JSON.parse(event.body);
    const email = text(rawEmail).toLowerCase();
    const name = text(rawName);
    const table = Object.hasOwn(signupTables, source) ? signupTables[source] : null;
    if (!table || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
        (source === 'waitlist' && (!text(tripId) || !name)) ||
        (source === 'familyInterest' && (!text(tripKey) || !name))) {
      return reply(400, { message: 'Check your details and try again.' });
    }

    const row = { email };
    if (source === 'waitlist') Object.assign(row, { trip_id: tripId, full_name: name, phone: text(phone) || null });
    if (source === 'familyInterest') Object.assign(row, { trip_key: tripKey, full_name: name });

    const key = process.env.VITE_SUPABASE_ANON_KEY;
    const url = new URL(`/rest/v1/${table}`, process.env.VITE_SUPABASE_URL);
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        apikey: key,
        ...(key?.startsWith('eyJ') ? { Authorization: `Bearer ${key}` } : {}),
        'Content-Type': 'application/json',
        Prefer: 'return=minimal',
      },
      body: JSON.stringify(row),
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) {
      const { code, message } = await response.json().catch(() => ({}));
      if (code !== '23505') return reply(response.status, { code, message });
      return reply(409, { code, message: 'This email is already on the list.' });
    }
    await saveResendContact({ email, name, newsletter: source === 'newsletter' });
    return reply(200, {});
  } catch {
    return reply(500, { message: 'Something went wrong. Please try again.' });
  }
};
