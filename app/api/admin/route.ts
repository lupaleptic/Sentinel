import { adminAction, adminSnapshot } from '../../../db/admin-actions';
import { AccessError, requireMutationOrigin } from '../../../lib/access-policy';
const headers = { 'Cache-Control': 'private, no-store' };
function failure(error: unknown) { if (error instanceof AccessError)
    return Response.json({ error: error.message }, { status: error.status, headers }); console.error('Admin request failed', error instanceof Error ? error.message : 'Unknown error'); return Response.json({ error: 'This action could not be completed. Your changes have not been discarded; try again.' }, { status: 503, headers }); }
export async function GET(request: Request) { try {
    return Response.json(await adminSnapshot(new URL(request.url).searchParams), { headers });
}
catch (e) {
    return failure(e);
} }
export async function POST(request: Request) { try {
    requireMutationOrigin(request);
    const text = await request.text();
    if (text.length > 40000)
        throw new AccessError('Request is too large.', 413);
    let body;
    try {
        body = JSON.parse(text);
    }
    catch {
        throw new AccessError('Invalid request.', 400);
    }
    if (!body || typeof body !== 'object' || Array.isArray(body))
        throw new AccessError('Invalid request.', 400);
    return Response.json(await adminAction(body), { headers });
}
catch (e) {
    return failure(e);
} }
