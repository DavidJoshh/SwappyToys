# Swappy Toys

A Philippine-peso toy swapping storefront built with HTML, CSS, JavaScript, Node.js, Express, and a JSON data file.

## Run locally

```bash
npm install
npm start
```

Open `http://localhost:3000`.

## Velo Wallets (Testnet)

The swap page uses the generated Velo Wallets Web Component snippet and its public project key. The published project is configured for Stellar Testnet and allows `http://localhost:3000`. Add and publish each deployed site origin in the Velo Wallets dashboard before using it there.

The header connect control opens Stellar Wallets Kit's wallet chooser through the Velo element's public `connect()` method. The app handles address display/copy and disconnect from Velo state events. The swap panel offers an explicit, optional Testnet message-signing check; the prompt is shown before approval, and its signature is discarded in the browser. This check is not a transaction and does not authorize or submit a payment. Swap payments continue through the existing server-side Velo Checkout Sessions flow.

The `vw_pk_...` project key is public configuration. Never put `VELO_API_KEY`, wallet secrets, or signing credentials in browser code or public environment variables. The server CSP allows the hosted Velo runtime from `https://www.velo-build.dev` and its configuration request to that origin.

## Velo Testnet PaymentIntents

1. Copy `.env.example` to `.env` and run the server through an environment loader of your choice.
2. Configure a Velo project for Stellar Testnet and activate payment access.
3. Set `VELO_API_KEY` to a key scoped for PaymentIntents and Checkout Sessions.
4. Set `VELO_BASE_URL` to the deployed Velo API HTTPS origin, with no path, query, or fragment.
5. Set `VELO_ASSET` to the exact supported Testnet asset code, such as `XLM` or the project's approved issued asset. Confirm issuer and trustline requirements separately.
6. Set `VELO_WEBHOOK_SECRET` to the secret for `POST /api/velo/webhook`.
7. Set `VELO_PROJECT_ID` if project identity filtering is available for the selected project.
8. Set `PUBLIC_ORIGIN` to the deployed HTTPS application origin. For local development use `http://localhost:3000`.
9. Set `PAYMENT_SESSION_SECRET` to a long random server-only secret.

The app uses SDK 1.0.0 from `@carts1024/velo-sdk`, requires Node.js 22.6 or newer, and calls `velo.checkout.sessions.create()` through the in-house Stellar route. The SDK's `paymentIntents` API is used for retrieval. A browser redirect or transaction hash never fulfills an order.

All swap difference prices are submitted to Velo as native Stellar Testnet XLM. The app calls `velo.checkout.sessions.create()` and redirects only when Velo returns a non-null `checkoutUrl`; Velo hosts wallet review and signing. Live browser wallet connection is not required to create hosted checkout, and a redirect is never proof of payment.

## Webhook

Configure Velo to send payment events to:

`https://your-public-host/api/velo/webhook`

The route:

- accepts at most 1 MiB
- reads the untouched raw JSON body
- verifies `x-velo-signature` with `VELO_WEBHOOK_SECRET`
- deduplicates `x-velo-delivery` deliveries
- matches the stored PaymentIntent, amount, asset, and project
- fulfills only on a trusted `payment.succeeded` event

## Product and operator requirements

- The buyer wallet needs sufficient Testnet funds and the network fee.
- Issued assets require the applicable Testnet trustline; native XLM does not.
- Localhost is not publicly reachable for live webhooks. Production requires HTTPS and a reachable deployment URL.
- This JSON-file demo has no real authentication. The signed session cookie prevents cross-session attempt access for this demo, but production should use an authenticated account and database transaction/locking model.
- Live payment setup cannot be claimed without valid project activation, credentials, asset configuration, and a reachable signing-secret webhook.

## Tests

```bash
npm test
```
