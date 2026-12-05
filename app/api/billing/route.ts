import { billingAction } from '../../../db/billing';
import { AccessError, requireMutationOrigin } from '../../../lib/access-policy';
export async function POST(request: Request) { const headers = { 'Cache-Control': 'private, no-store' }; try {
    requireMutationOrigin(request);
    const raw = await request.text();
    if (raw.length > 1000)
        throw new AccessError('Request is too large.', 413);
    const body = JSON.parse(raw);
    return Response.json(await billingAction(body.action, body.plan), { headers });
}
catch (e) {
    return Response.json({ error: e instanceof AccessError ? e.message : 'Billing is temporarily unavailable.' }, { status: e instanceof AccessError ? e.status : 503, headers });
} }
