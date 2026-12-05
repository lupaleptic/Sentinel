export async function verifyStripeSignature(body: string, header: string | null, secret: string, now = Date.now()) {
    if (!header)
        return false;
    const fields = header.split(',').map(v => v.split('='));
    const timestamp = fields.find(([k]) => k === 't')?.[1];
    if (!timestamp || !/^\d+$/.test(timestamp) || Math.abs(now / 1000 - Number(timestamp)) > 300)
        return false;
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    const digest = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${timestamp}.${body}`));
    const expected = Array.from(new Uint8Array(digest), x => x.toString(16).padStart(2, '0')).join('');
    return fields.filter(([k, v]) => k === 'v1' && /^[a-f0-9]{64}$/.test(v ?? '')).some(([, value]) => { let diff = 0; for (let i = 0; i < 64; i++)
        diff |= expected.charCodeAt(i) ^ value.charCodeAt(i); return diff === 0; });
}
