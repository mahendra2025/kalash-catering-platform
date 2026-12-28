'use strict';
const clean = value => String(value ?? '').replace(/\s+/g, ' ').trim();

// Keep room for the approved template's fixed text and enquiry reference.
function messageParts(row) {
  const details = [
    ['Customer', row.name], ['Phone', row.mobile], ['Event', row.event_type],
    ['Date', row.event_date], ['Guests', row.functions?null:row.pax], ['Venue', row.venue],
    ['Food', row.functions?null:row.food], ['Notes', row.notes],
    ...(row.functions?row.functions.map(f=>[[f.date,f.name,f.name===f.meal?'':f.meal,f.timing,f.pax+' guests',f.food].filter(Boolean).join(' / '),f.dishes.join(', ')||'Please suggest a menu']):[['Menu', row.dishes.length ? row.dishes.join(', ') : 'Please suggest a menu']])
  ].filter(([, value]) => clean(value)).map(([label, value]) => label + ': ' + clean(value));
  const parts = [];
  let part = '';
  for (const word of details.join(' | ').split(' ')) {
    if (part && part.length + word.length + 1 > 800) {
      parts.push(part);
      part = '';
    }
    for (const char of word) {
      if (part.length + char.length > 800) {
        parts.push(part);
        part = '';
      }
      part += char;
    }
    part += ' ';
  }
  if (part.trim()) parts.push(part.trim());
  return parts.map(text => text.trim());
}

async function notify(record,env=process.env,phone){
  if (!/^\d+$/.test(env.WHATSAPP_PHONE_NUMBER_ID || '') ||
      typeof phone!=='string'||!/^91[6-9]\d{9}$/.test(phone) || !env.WHATSAPP_ACCESS_TOKEN) {
    return result(503, { error: 'Configure the WhatsApp sender and recipient' });
  }
  const deadline=AbortSignal.timeout(12000);
  const parts = messageParts(record);
  for (const [index, text] of parts.entries()) {
    const values = [String(record.id), (index + 1) + '/' + parts.length, text];
    try {
      const result = await fetch('https://graph.facebook.com/v23.0/' + env.WHATSAPP_PHONE_NUMBER_ID + '/messages', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + env.WHATSAPP_ACCESS_TOKEN, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messaging_product: 'whatsapp', to: phone, type: 'template',
          template: { name: 'kalash_menu_enquiry', language: { code: 'en_US' },
            components: [{ type: 'body', parameters: values.map(text => ({ type: 'text', text })) }] }
        }),
        redirect: 'error', signal: deadline
      });
      if (!result.ok) throw Error('Provider rejected message');
    } catch {
      return result(502, { error: 'WhatsApp request failed', part: index + 1 });
    }
  }
  return result(200, { accepted: parts.length });
};
function result(status,data){return {status,data}}
module.exports={messageParts,notify};
