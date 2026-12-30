# Kalash Caterers customer site

Deploy this directory as the Vercel project root. The public menu is at / and the signed-in enquiry workspace is at /owner.html. The parent project is separate.

## Build and test

Use Node.js 22. Run these commands from this directory.

```sh
npm ci
node build-pdf.js
node test-pdf.js
node tests.cjs
node dish-tests.cjs
node alert.cjs
```

The generated lib/pdf-engine.cjs bundles PDFKit and the licensed fonts. Vercel builds it during deployment.

For optional integration tests, install jsdom with `npm install --no-save --ignore-scripts jsdom@26.1.0` and run `node integration-tests.cjs`. These tests request sample dish estimates from the configured MenuCost service. They simulate enquiry storage, owner login and WhatsApp drafts.

## Runtime

Keep configuration in the deployment environment. The site uses the existing Kalash Supabase project, its access policies and the MenuCost API. Configure KALASH_SUPABASE_URL and KALASH_SUPABASE_PUBLISHABLE_KEY for that project. Database contents and credentials are excluded from this repository.

The customer WhatsApp draft uses the business contact stored in Supabase. It contains a link to the specific enquiry. The owner must sign in to view costing. The customer must press Send.

Separate private notifications require an eligible Meta sender, the approved kalash_owner_enquiry_v1 template and WHATSAPP_PHONE_NUMBER_ID, WHATSAPP_ACCESS_TOKEN and WHATSAPP_OWNER_NUMBER in the server environment. Keep KALASH_AUTO_OWNER disabled until provisioning and verification are complete. Confirming a booking changes the internal saved status only.

## Central costing preview

Run `node --test central-test.cjs` without credentials. To opt in on a trusted preview deployment of this directory, set server-only MENUCOST_SERVICE_ORIGIN to the approved MenuCost Supabase origin (HTTPS, no trailing slash), MENUCOST_ANON_KEY and MENUCOST_MASTER_API_KEY to its service gateway public key and Kalash client key respectively. Confirm the active client identity in MenuCost Admin first. Never send credentials to the frontend. Leaving the origin unset retains the original calculator.

Only authenticated owner estimates invoke central costing. Each estimate sends dish names, categories, meal type, guest count and Silvassa. Unmatched dishes may create or increment central requests. Custom categories stored only in free-text notes are sent as Other to avoid transmitting private notes. The owner must review manual rows and provisional rates. Central rates are applied to ingredients only when the existing calculator's allocation details match. Otherwise the workspace shows per-guest rates. If the central service fails the workspace asks for manual inputs.
