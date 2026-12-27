'use strict';

const { createHash, timingSafeEqual } = require('node:crypto');
const { send } = require('../lib/menucost');

const digest = value => createHash('sha256').update(value).digest();
const {messageParts,notify}=require('../customer-site/lib/owner-notify');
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
  const c=require('../lib/cloud').config();
  const phone=c&&await require('../customer-site/lib/business-contact').publicPhone(c);
  const r=await notify(record,env,phone);
  return send(res,r.status,r.data);
};
module.exports.messageParts = messageParts;
