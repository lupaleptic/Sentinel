# Launch checklist: Sentinel live with paying customers

The code is ready: sign-in, the 7-day Starter trial, Stripe checkout and the
customer portal, the admin panel, pricing and legal pages. What remains are
accounts only you can create. Follow the steps in order. Expect about 1–2 hours
in total, most of it waiting for Stripe verification.

You will need: a Fly.io account (card required), an Auth0 account (free) and a
Stripe account. A custom domain is optional; `https://<app>.fly.dev` works.

---

## 1. Fly.io: create the app and its database volume (10 min)

Install the CLI (`curl -L https://fly.io/install.sh | sh`), then in the project folder:

```bash
fly auth login
```

```bash
fly apps create sentinel-markets
```

If that name is taken, pick another and replace `sentinel-markets` everywhere in `fly.toml`.

```bash
fly volumes create sentinel_data --region fra --size 1
```

Edit `fly.toml`:

- `NEXT_PUBLIC_SENTINEL_CONTACT_EMAIL`: the support email shown on the legal pages (required before launch).
- `NEXT_PUBLIC_SENTINEL_LEGAL_NAME`: your business or legal name.
- `NEXT_PUBLIC_SENTINEL_GOVERNING_LAW`: for example `England and Wales` or `the State of Delaware, USA`.
- If you use a custom domain, put it in `SENTINEL_ORIGIN` and `NEXT_PUBLIC_SENTINEL_SHARE_URL`.

## 2. Auth0: sign-in (15 min)

1. In Auth0, go to **Applications → Create Application → Regular Web Application**.
2. Under **Settings**:
   - **Allowed Callback URLs:** `https://sentinel-markets.fly.dev/auth/callback`
   - **Allowed Logout URLs:** `https://sentinel-markets.fly.dev/login`
   - **Allowed Web Origins:** `https://sentinel-markets.fly.dev`
3. Under **Authentication → Social**, turn on **Google**. Google accounts arrive with a verified email, which Sentinel requires.
4. If you also allow email/password sign-up (**Authentication → Database**), keep email verification on. Sentinel rejects unverified emails, so users must click the verification link before signing in.
5. Copy the **Domain**, **Client ID** and **Client Secret**.

## 3. Secrets and first deploy (10 min)

```bash
fly secrets set SENTINEL_OWNER_EMAIL="you@example.com" SENTINEL_SESSION_SECRET="$(openssl rand -hex 32)" OIDC_ISSUER="https://YOUR_TENANT.auth0.com/" OIDC_CLIENT_ID="..." OIDC_CLIENT_SECRET="..."
```

```bash
fly deploy
```

Open `https://sentinel-markets.fly.dev/login` and sign in with `SENTINEL_OWNER_EMAIL`. You become the
owner and can open `/admin`. Check the dashboard, `/pricing`, `/terms`, `/privacy` and `/refunds`.

## 4. Stripe: take payments

### 4a. Activate the account (do this first; verification can take a while)

In Stripe, go to **Activate payments**. Enter your business details and bank account and verify your identity.
Stripe asks for your website: use your Fly URL. It checks that it shows pricing, terms,
privacy, a refund policy and contact details. All of these exist once step 1 has a contact email.

### 4b. Test mode first (15 min)

1. Turn on **Test mode**.
2. Go to **Product catalog → Add product**. Create three products, each with a **recurring monthly USD** price:
   - Sentinel Starter: **$10.00**
   - Sentinel Plus: **$49.00**
   - Sentinel Pro: **$79.00**

   The amounts must match Admin → Plans exactly, or checkout refuses.
3. Go to **Developers → Webhooks → Add endpoint**:
   - **URL:** `https://sentinel-markets.fly.dev/api/billing/webhook`
   - **Events:** `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`, `invoice.paid`
4. Go to **Settings → Billing → Customer portal** and turn it on (customers cancel and update cards there).
5. Set the keys:

   ```bash
   fly secrets set STRIPE_SECRET_KEY="sk_test_..." STRIPE_WEBHOOK_SECRET="whsec_..."
   ```

6. In Sentinel, go to **/admin → Plans**. Paste each plan's Stripe **price ID** (`price_...`) and save.
7. Test it end to end with a second Google account:
   1. Sign in.
   2. Open `/pricing` and choose Plus.
   3. Pay with card `4242 4242 4242 4242`, any future date and any CVC.
   4. Your account should show **Plus · active**, and 3M should unlock.

### 4c. Go live

Repeat 4b.2–4b.6 with **Test mode off**. Use the live keys (`sk_live_...`) and the live
webhook secret, and paste the live price IDs in Admin → Plans. Live and test have separate products, webhooks and keys.

## 5. Custom domain (optional, 10 min)

```bash
fly certs add sentinel.yourdomain.com
```

Add the DNS records it prints. Then update `SENTINEL_ORIGIN` and `NEXT_PUBLIC_SENTINEL_SHARE_URL` in `fly.toml`,
the three Auth0 URLs and the Stripe webhook URL, and run `fly deploy` again.

## 6. Before you announce

- [ ] Read `/terms`, `/privacy` and `/refunds`. They are a plain-language starting point, not legal advice; have them reviewed for your country.
- [ ] Contact email set and monitored.
- [ ] A test purchase works, then is refunded and cancelled from Stripe.
- [ ] Back up the database: `fly ssh sftp get /data/sentinel.sqlite` (take one weekly at least).
- [ ] Share `https://<your-domain>/pricing` as the sign-up link.

## Day-to-day

- **Give someone free access:** Admin → Users, then grant a plan until a date.
- **Change prices:** create a new Stripe price, then paste its ID and the new amount in Admin → Plans. Existing subscribers keep their price.
- **Logs:** `fly logs`. **Restart:** `fly machine restart`.
