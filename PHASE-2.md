# Customer quotation and booking tracking

In the cloud owner workspace, approve a quotation and choose **Create private PDF & tracking link**. Share the link only with the intended customer. Anyone holding it can read the quote and current saved status for 30 days and see the balance on confirmed bookings. Customer refresh reads the latest cloud save. Revoke from the quotation screen. Changing the customer number or invalidating the approval removes the link on the next save. A downloaded copy cannot be revoked. Keep workspace exports private as they contain active links.

Apply supabase/customer-tracking.sql once in the dedicated Kalash project. The public project uses the existing publishable key. Links contain an independent random fragment sent only in the tracking POST body. The PDF is generated on request. The Noto Sans subsets were converted from Fontsource 6.0.0 to TTF with fontTools. Licenses accompany each file.

## Optional WhatsApp Business activation

Use sensitive Vercel settings for WHATSAPP_ACCESS_TOKEN. Set WHATSAPP_PHONE_NUMBER_ID for the sending number, separate from the owner's receiving number. Redeploy after changing settings.

* Customer production project — set both sender settings, WHATSAPP_OWNER_NUMBER (country code and digits) and KALASH_AUTO_OWNER=true. Use approved en_US kalash_menu_enquiry with three body parameters for reference, part count and details. Disable any duplicate insert webhook. Enable only with owner consent and appropriate public form abuse protection. Only fresh inserts attempt delivery. Failures do not undo enquiries. Check function logs and use the existing manual option if needed.
* Protected owner preview — set both sender settings. Approve en_US kalash_booking_confirmation (event date, private URL) and kalash_payment_reminder (INR amount, private URL). Enable automatic confirmation on the shared quotation only after customer consent and before confirming. A successful cloud transition attempts the notification. Confirm bookings individually. Reminders require an owner click and positive confirmed balance. No recurring collection schedule is enabled.
* Provider acceptance does not establish receipt. Check WhatsApp before retrying. Test with controlled numbers before enabling real traffic.
