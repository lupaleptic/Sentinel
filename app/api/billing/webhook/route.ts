import { verifyStripeSignature } from '../../../../lib/billing-signature';
import { applyBillingEvent } from '../../../../db/billing';
export async function POST(request: Request) {
    const secret = process.env.STRIPE_WEBHOOK_SECRET;
    if (!secret)
        return Response.json({ error: 'Billing is not connected.' }, { status: 503 });
    const body = await request.text();
    if (body.length > 1000000)
        return new Response(null, { status: 413 });
    if (!await verifyStripeSignature(body, request.headers.get('stripe-signature'), secret))
        return Response.json({ error: 'Invalid signature.' }, { status: 400 });
    let event;
    try {
        event = JSON.parse(body);
        if (typeof event.id !== 'string' || !/^evt_[a-zA-Z0-9]+$/.test(event.id) || !Number.isFinite(event.created))
            throw new Error();
    }
    catch {
        return Response.json({ error: 'Invalid event.' }, { status: 400 });
    }
    try {
        await applyBillingEvent(event);
        return Response.json({ received: true });
    }
    catch {
        return Response.json({ error: 'The event could not be processed yet.' }, { status: 503 });
    }
}
