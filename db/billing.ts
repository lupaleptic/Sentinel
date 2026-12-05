import { adminDb, listPlans, type Row } from './admin-store';
import { currentAccount } from './accounts';
import { AccessError, SITE_ORIGIN } from '../lib/access-policy';
export async function stripe(path: string, form?: Record<string, string>, key?: string) {
    const secret = process.env.STRIPE_SECRET_KEY;
    if (!secret || !process.env.STRIPE_WEBHOOK_SECRET)
        throw new AccessError('Payments are not connected yet.', 503);
    const response = await fetch('https://api.stripe.com/v1/' + path, { method: form ? 'POST' : 'GET', headers: { Authorization: `Bearer ${secret}`, ...(form ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}), ...(key ? { 'Idempotency-Key': key } : {}) }, body: form ? new URLSearchParams(form) : undefined, signal: AbortSignal.timeout(15000), cache: 'no-store' });
    const body = await response.json() as Row;
    if (!response.ok)
        throw new AccessError('The payment provider could not complete this request. Please try again.', 502);
    return body;
}
export async function billingAction(action: string, planId?: string) {
    const user = await currentAccount();
    if (!user)
        throw new AccessError('Sign in before choosing a plan.', 401);
    const db = await adminDb();
    if (action === 'portal') {
        if (!user.customer_id)
            throw new AccessError('This account does not have a billing profile yet.', 400);
        const session = await stripe('billing_portal/sessions', { customer: user.customer_id, return_url: SITE_ORIGIN + '/account' });
        return { url: session.url };
    }
    if (user.status !== 'active')
        throw new AccessError('This account is suspended.');
    if (action !== 'checkout')
        throw new AccessError('Unknown billing action.', 400);
    if (user.role !== 'user')
        throw new AccessError('Staff already have full access. Paid checkout is for subscriber accounts.', 400);
    if (user.subscription_id && ['active', 'trialing', 'past_due', 'unpaid', 'incomplete'].includes(user.billing_status))
        throw new AccessError('Manage your existing subscription from your account.', 409);
    const plan = (await listPlans()).find(p => p.id === planId && p.enabled);
    if (!plan || !plan.stripePriceId)
        throw new AccessError('This plan is not available for checkout yet.', 503);
    const price = await stripe('prices/' + encodeURIComponent(plan.stripePriceId));
    if (!price.active || price.currency !== 'usd' || price.unit_amount !== plan.priceCents || price.recurring?.interval !== 'month' || price.recurring?.interval_count !== 1)
        throw new AccessError('This plan’s billing price needs to be updated before checkout.', 503);
    let customer = user.customer_id;
    if (!customer) {
        const created = await stripe('customers', { email: user.email, name: user.name, 'metadata[sentinel_user_id]': user.id }, 'sentinel-customer-' + user.id);
        await db.prepare('UPDATE sentinel_users SET customer_id=? WHERE id=? AND customer_id IS NULL').bind(created.id, user.id).run();
        customer = (await db.prepare('SELECT customer_id FROM sentinel_users WHERE id=?').bind(user.id).first<Row>())!.customer_id;
    }
    const session = await stripe('checkout/sessions', { mode: 'subscription', customer, 'line_items[0][price]': plan.stripePriceId, 'line_items[0][quantity]': '1', client_reference_id: user.id, 'subscription_data[metadata][sentinel_user_id]': user.id, success_url: SITE_ORIGIN + '/account?checkout=success', cancel_url: SITE_ORIGIN + '/account?checkout=cancelled' }, `sentinel-checkout-${user.id}-${plan.id}-${Math.floor(Date.now() / 1800000)}`);
    return { url: session.url };
}
export async function applyBillingEvent(event: Row) {
    const db = await adminDb();
    if (await db.prepare('SELECT id FROM sentinel_billing_events WHERE id=?').bind(event.id).first())
        return;
    const object = event.data?.object;
    if (!object || !['customer.subscription.created', 'customer.subscription.updated', 'customer.subscription.deleted', 'invoice.paid'].includes(event.type))
        return;
    const invoice = event.type === 'invoice.paid';
    const subscriptionId = invoice ? (object.subscription ?? object.parent?.subscription_details?.subscription) : object.id;
    if (typeof subscriptionId !== 'string' || !/^sub_[a-zA-Z0-9]+$/.test(subscriptionId))
        return;
    const customer = typeof object.customer === 'string' ? object.customer : object.customer?.id;
    if (typeof customer !== 'string')
        throw new Error('Billing customer is missing');
    const user = await db.prepare('SELECT * FROM sentinel_users WHERE customer_id=?').bind(customer).first<Row>();
    if (!user)
        throw new Error('Billing account is not linked yet.');
    // Read after the account checkpoint; a concurrent change makes the transaction retry.
    const subscription = await stripe('subscriptions/' + subscriptionId);
    if ((typeof subscription.customer === 'string' ? subscription.customer : subscription.customer?.id) !== customer)
        throw new Error('Billing customer mismatch');
    if (subscription.metadata?.sentinel_user_id !== user.id)
        throw new Error('Subscription account mismatch');
    if (user.subscription_id && user.subscription_id !== subscriptionId && ['active', 'trialing', 'past_due'].includes(user.billing_status))
        throw new Error('Account already has another active subscription');
    const items = subscription.items?.data ?? [];
    const priceId = items[0]?.price?.id;
    const plan = (await listPlans()).find(p => p.stripePriceId === priceId);
    // Retain the mapped plan on old subscriptions after a new checkout price is configured.
    const mapped = plan?.id ?? (user.subscription_id === subscriptionId ? user.billing_plan : null);
    if (!mapped || items.length !== 1)
        throw new Error('Subscription price is not mapped to a Sentinel plan');
    const end = Number(subscription.current_period_end ?? items[0]?.current_period_end ?? 0) * 1000;
    const created = Number(event.created) * 1000;
    if (!Number.isFinite(created) || !Number.isFinite(end))
        throw new Error('Invalid billing timestamps');
    const amount = invoice ? Number(object.amount_paid) : 0;
    if (!Number.isSafeInteger(amount) || amount < 0)
        throw new Error('Invalid payment amount');
    const stamp = Date.now();
    const id = crypto.randomUUID();
    // Event insertion, account change and audit commit together. The unique event ID rejects concurrent duplicates.
    const results = await db.batch([
        db.prepare('INSERT INTO sentinel_billing_events (id,type,user_id,created_at,amount_cents,currency,processed_at) SELECT ?,?,?,?,?,?,? WHERE EXISTS (SELECT 1 FROM sentinel_users WHERE id=? AND revision=?)').bind(event.id, event.type, user.id, created, amount, invoice ? object.currency : null, stamp, user.id, user.revision),
        db.prepare('UPDATE sentinel_users SET billing_plan=?,billing_status=?,period_end=?,cancel_at_end=?,subscription_id=?,billing_event_at=?,revision=revision+1 WHERE id=? AND billing_event_at<=? AND revision=? AND EXISTS (SELECT 1 FROM sentinel_billing_events WHERE id=?)').bind(mapped, subscription.status, end, +!!subscription.cancel_at_period_end, subscriptionId, created, user.id, created, user.revision, event.id),
        db.prepare('INSERT INTO sentinel_audit (id,actor_id,actor_email,action,target,after_json,created_at) SELECT ?,?,?,?,?,?,? WHERE EXISTS (SELECT 1 FROM sentinel_billing_events WHERE id=?)').bind(id, 'stripe', 'Stripe webhook', 'billing.verified', user.id, JSON.stringify({ event: event.id, type: event.type, plan: mapped, status: subscription.status, periodEnd: end }), stamp, event.id),
    ]);
    if (!results[0].meta.changes)
        throw new Error('Billing account changed; retry the event.');
}
