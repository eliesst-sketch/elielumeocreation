#!/usr/bin/env node
/**
 * Test hors ligne du webhook Stripe : reconstruit des événements signés (HMAC
 * avec STRIPE_WEBHOOK_SECRET) et vérifie bout en bout que les crédits, le plan
 * et les renouvellements se comportent correctement — sans compte Stripe.
 *
 *   1. dans un terminal : STRIPE_SECRET_KEY=sk_test_dummy \
 *        STRIPE_WEBHOOK_SECRET=whsec_testsecret npm start
 *   2. dans un autre    : STRIPE_WEBHOOK_SECRET=whsec_testsecret npm run stripe:test
 */
import Stripe from 'stripe';
const S = new Stripe('sk_test_dummy');
const SECRET = process.env.STRIPE_WEBHOOK_SECRET || 'whsec_testsecret';
const B = 'http://localhost:8787';

const send = async (evt) => {
  const payload = JSON.stringify(evt);
  const sig = S.webhooks.generateTestHeaderString({ payload, secret: SECRET });
  const r = await fetch(B + '/api/stripe/webhook', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'stripe-signature': sig },
    body: payload,
  });
  return [r.status, await r.text()];
};
const me = async () => {
  const l = await (await fetch(B + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'camille@studio9.fr', password: 'lumeo1234' }) })).json();
  return l.user;
};
const uid = (await me()).id;
console.log('user', uid, 'crédits initiaux', (await me()).credits);

const checkout = {
  id: 'evt_chk_1', type: 'checkout.session.completed',
  data: { object: {
    id: 'cs_test_1', client_reference_id: uid, amount_total: 2320,
    metadata: { plan: 'creator_month' }, customer: 'cus_A', subscription: 'sub_A',
  } },
};
console.log('1. checkout (montant promo 23,20 €, plan en metadata) →', await send(checkout));
let u = await me();
console.log('   →', { credits: u.credits, plan: u.plan, cycle: u.cycle, quota: u.quota });

console.log('2. rejeu du même événement →', await send(checkout));
u = await me();
console.log('   → crédits (doit être identique) :', u.credits);

console.log('3. invoice.paid billing_reason=subscription_create (1re facture, déjà créditée) →', await send({
  id: 'evt_inv_0', type: 'invoice.paid',
  data: { object: { id: 'in_0', customer: 'cus_A', billing_reason: 'subscription_create' } },
}));
console.log('   → crédits :', (await me()).credits);

console.log('4. invoice.paid renouvellement →', await send({
  id: 'evt_inv_1', type: 'invoice.paid',
  data: { object: { id: 'in_1', customer: 'cus_A', billing_reason: 'subscription_cycle' } },
}));
console.log('   → crédits :', (await me()).credits);

console.log('5. invoice.paid customer inconnu →', await send({
  id: 'evt_inv_2', type: 'invoice.paid',
  data: { object: { id: 'in_2', customer: 'cus_INCONNU', billing_reason: 'subscription_cycle' } },
}));

console.log('6. abonnement résilié →', await send({
  id: 'evt_del_1', type: 'customer.subscription.deleted',
  data: { object: { id: 'sub_A', customer: 'cus_A' } },
}));
u = await me();
console.log('   →', { plan: u.plan, quota: u.quota, credits: u.credits });

console.log('7. prélèvement refusé →', await send({
  id: 'evt_fail_1', type: 'invoice.payment_failed',
  data: { object: { id: 'in_fail', customer: 'cus_A', attempt_count: 2, amount_due: 2900 } },
}));
console.log('   → statut :', await (async () => {
  const l = await (await fetch(B + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'camille@studio9.fr', password: 'lumeo1234' }) })).json();
  return l.user && l.user.email ? 'utilisateur joignable' : '?';
})());
console.log('   (vérifier dans le back-office : subscriptions_status = past_due)');

console.log('8. paiement rétabli →', await send({
  id: 'evt_ok_1', type: 'invoice.payment_succeeded',
  data: { object: { id: 'in_ok', customer: 'cus_A' } },
}));

console.log('9. remboursement →', await send({
  id: 'evt_ref_1', type: 'charge.refunded',
  data: { object: { id: 'ch_1', customer: 'cus_A', amount_refunded: 2900, currency: 'eur' } },
}));

console.log('10. signature invalide →', await (async () => {
  const payload = JSON.stringify({ id: 'evt_bad', type: 'checkout.session.completed', data: { object: {} } });
  const r = await fetch(B + '/api/stripe/webhook', { method: 'POST', headers: { 'Content-Type': 'application/json', 'stripe-signature': 't=1,v1=deadbeef' }, body: payload });
  return [r.status, (await r.text()).slice(0, 60)];
})());
