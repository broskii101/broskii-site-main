const generalSegment = 'a2f68f11-5337-4e01-8fd6-5ca1d1c6b4e8';
const aprilSegment = '81236386-50f5-4c01-b615-3f08756a8e0d';
const aprilTrip = '750245a7-4d5d-40ac-b0d5-a91673335728';

async function resend(path, method = 'GET', data) {
  const response = await fetch(`https://api.resend.com${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${process.env.RESEND_CONTACTS_API_KEY || process.env.RESEND_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: data === undefined ? undefined : JSON.stringify(data),
    signal: AbortSignal.timeout(3500),
  });
  return { ok: response.ok, status: response.status, data: await response.json().catch(() => ({})) };
}

function requireSuccess(result, operation) {
  if (!result.ok) throw new Error(`${operation} failed (HTTP ${result.status})`);
  return result.data;
}

export async function saveResendContact({ email, name, tripId, newsletter = false }) {
  if (process.env.CONTEXT && process.env.CONTEXT !== 'production') return;
  if (typeof email !== 'string') return;
  email = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || /@example\.(com|net|org)$/.test(email)) return;

  const matchingSegments = tripId === aprilTrip ? [generalSegment, aprilSegment] : [generalSegment];
  const [firstName, ...remainingNames] = typeof name === 'string' ? name.trim().split(/\s+/) : [];
  const lastName = remainingNames.join(' ');
  const contactPath = `/contacts/${encodeURIComponent(email)}`;

  try {
    let contact = await resend(contactPath);
    if (contact.status === 404) {
      const created = await resend('/contacts', 'POST', {
        email,
        first_name: firstName || undefined,
        last_name: lastName || undefined,
        unsubscribed: !newsletter,
        segments: matchingSegments.map((id) => ({ id })),
      });
      if (created.ok) return;
      // A concurrent submission may already have created this email.
      contact = await resend(contactPath);
      if (!contact.ok) requireSuccess(created, 'Create Resend contact');
    }

    const existing = requireSuccess(contact, 'Find Resend contact');
    const updates = {};
    if (firstName && !existing.first_name) updates.first_name = firstName;
    if (lastName && !existing.last_name) updates.last_name = lastName;
    const memberships = requireSuccess(await resend(`${contactPath}/segments`), 'Read Resend segments');
    const missingSegments = matchingSegments.filter(
      (id) => !memberships.data?.some((segment) => segment.id === id),
    );
    for (const id of missingSegments) {
      const added = await resend(`${contactPath}/segments/${id}`, 'POST');
      if (added.status !== 409) requireSuccess(added, 'Add Resend segment');
    }
    if (Object.keys(updates).length) {
      requireSuccess(await resend(contactPath, 'PATCH', updates), 'Update Resend contact');
    }
  } catch (error) {
    console.warn('Website contact sync failed:', error instanceof Error ? error.message : 'Unknown error');
  }
}
