# Website enquiry cloud connection
Staging landing form POST /api/enquiry writes to the dedicated Kalash Supabase project via publishable key and anonymous insert-only RLS. No client localStorage success fallback. Input validation, request size limit, honeypot, same-origin checks, daily database quota (200) and UUID retries. Owner login or Refresh Enquiries calls /api/cloud action sync with the owner's JWT; the kalash_sync_enquiries security-invoker RPC atomically merges pending rows into the existing owner workspace with UUID dedup and customer phone dedup, revision increment, and import marker. Existing drafts must be saved before refresh. Up to 100 enquiries per sync; if workspace limit reached, remaining rows stay pending. Existing browser-local queue can be exported on its original origin and imported through Enquiries JSON, then Save to cloud. Protected staging only; no paid resources. Direct anon Data API insert is intentional, quota enforced in private trigger; real public launch requires bot protection and privacy review. SQL migration applied on Kalash only; MenuCost untouched. Owner account authorization unchanged.
## Automatic WhatsApp notification for the catering owner

Use a WhatsApp Business Platform sender and the owner's opted-in WhatsApp recipient number. In WhatsApp Manager, submit an English (US) utility template named `kalash_menu_enquiry` with the following body and positional text parameters.

    New catering enquiry {{1}} (part {{2}}). Details: {{3}}. Please review the enquiry.

Set WHATSAPP_PHONE_NUMBER_ID, WHATSAPP_ACCESS_TOKEN (with whatsapp_business_messaging permission), and a random WHATSAPP_WEBHOOK_SECRET in the target Vercel environment. Redeploy after setting these values.

After template approval, create a Supabase Database Webhook on public.kalash_enquiries for INSERT only. POST the default JSON payload to /api/owner-whatsapp on the stable HTTPS deployment domain. Include x-enquiry-secret matching WHATSAPP_WEBHOOK_SECRET and configure a 30-second timeout. If Vercel Deployment Protection is enabled, configure a Vercel automation bypass header for the webhook. Use separate test credentials and a test recipient when validating preview deployments.

The database insert fires after customer submission, including enquiries requesting menu suggestions. Resubmitting the same enquiry ID triggers no new insert. Long details are sent in numbered messages. The handler reports provider acceptance. Inspect webhook failures in Supabase and message delivery in WhatsApp Manager. Replaying an insert webhook can repeat previously accepted parts.

## Business WhatsApp Number

Apply supabase/business-contact.sql once after provisioning the single Kalash owner. The public contact is separate from the private workspace. The owner can change it in Settings → Business WhatsApp Number. Confirm the recipient has agreed to receive customer details. Both enquiry pages and enabled owner notifications read this number. The old WHATSAPP_OWNER_NUMBER variable is no longer used. If the lookup fails, enquiries remain saved and no message is routed to a fallback number. Keep only one delivery path enabled to avoid duplicates.
