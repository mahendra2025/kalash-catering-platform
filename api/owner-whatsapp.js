'use strict';

const { createHash, timingSafeEqual } = require('node:crypto');
const { send } = require('../lib/menucost');

const digest = value => createHash('sha256').update(value).digest();
const clean = value => String(value ?? '').replace(/\s+/g, ' ').trim();

// Keep room for the approved template's fixed text and enquiry reference.
function messageParts(row) {
  const details = [
    ['Customer', row.name], ['Phone', row.mobile], ['Event', row.event_type],
    ['Date', row.event_date], ['Guests', row.pax], ['Venue', row.venue],
    ['Food', row.food], ['Notes', row.notes],
    ['Menu', row.dishes.length ? row.dishes.join(', ') : 'Please suggest a menu']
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

module.exports = async function notifyOwner(req, res) {
  if (req.method !== 'POST') return send(res, 405, { error: 'POST required' });
  const env = process.env;
  const secret = env.WHATSAPP_WEBHOOK_SECRET;
  const supplied = req.headers['x-enquiry-secret'];
  if (!secret || typeof supplied !== 'string' || !timingSafeEqual(digest(secret), digest(supplied))) {
    return send(res, 403, { error: 'Unauthorized' });
  }
  const { type, schema, table, record } = req.body || {};
  if (type !== 'INSERT' || schema !== 'public' || table !== 'kalash_enquiries' ||
      !record?.id || !Array.isArray(record.dishes)) {
    return send(res, 400, { error: 'Expected an enquiry insert' });
  }
  if (!/^\d+$/.test(env.WHATSAPP_PHONE_NUMBER_ID || '') ||
      !/^\d{7,15}$/.test(env.WHATSAPP_OWNER_NUMBER || '') || !env.WHATSAPP_ACCESS_TOKEN) {
    return send(res, 503, { error: 'Configure the WhatsApp sender and recipient' });
  }
  const parts = messageParts(record);
  for (const [index, text] of parts.entries()) {
    const values = [String(record.id), (index + 1) + '/' + parts.length, text];
    try {
      const result = await fetch('https://graph.facebook.com/v23.0/' + env.WHATSAPP_PHONE_NUMBER_ID + '/messages', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + env.WHATSAPP_ACCESS_TOKEN, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messaging_product: 'whatsapp', to: env.WHATSAPP_OWNER_NUMBER, type: 'template',
          template: { name: 'kalash_menu_enquiry', language: { code: 'en_US' },
            components: [{ type: 'body', parameters: values.map(text => ({ type: 'text', text })) }] }
        }),
        signal: AbortSignal.timeout(8000)
      });
      if (!result.ok) throw Error('Provider rejected message');
    } catch {
      return send(res, 502, { error: 'WhatsApp request failed', part: index + 1 });
    }
  }
  return send(res, 200, { accepted: parts.length });
};
module.exports.messageParts = messageParts;
