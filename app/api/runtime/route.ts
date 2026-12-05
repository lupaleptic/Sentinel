import { runtimeCatalog } from '../../../db/accounts';
export async function GET() { try {
    return Response.json(await runtimeCatalog(), { headers: { 'Cache-Control': 'private, no-store' } });
}
catch {
    return Response.json({ error: 'Account and market settings are temporarily unavailable.' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
} }
