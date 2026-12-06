/* ================= CHECKOUT (maquette Stripe) ================= */

const PLANS = {
  creator: { id: 'creator', name: 'Creator', m: 29, y: 23, credits: 8, quota: 8,
             desc: '8 vidéos / mois · 1080p sans filigrane', best: true },
  studio:  { id: 'studio',  name: 'Studio',  m: 89, y: 71, credits: 25, quota: 25,
             desc: '25 vidéos / mois · 4K · test A/B · équipe', best: false },
};

const state = {
  plan: 'creator',
  cycle: 'month',
  addon: false,
  promo: false,
  method: 'card',
  paid: false,
};

const tr = (fr) => (window.LumeoI18n ? window.LumeoI18n.t(fr) : fr);
const eur = (n) => new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n) + ' €';
const $ = (id) => document.getElementById(id);

/* ---------- init depuis l'URL ---------- */
(function init() {
  const p = new URLSearchParams(location.search);
  if (PLANS[p.get('plan')]) state.plan = p.get('plan');
  if (p.get('cycle') === 'year') state.cycle = 'year';
  if (p.get('promo')) { $('f-promo').value = p.get('promo'); applyPromo(true); }

  // retour de Stripe (ou du mock serveur) → écran de succès
  if (p.get('success') === '1') { handleReturn(p); return; }

  renderPlans();
  render();
})();

/** Retour de paiement : on récupère la vérité côté serveur puis on affiche le reçu */
async function handleReturn(p) {
  const pending = JSON.parse(localStorage.getItem('lumeo_pending') || '{}');
  if (PLANS[pending.plan]) state.plan = pending.plan;
  if (pending.cycle) state.cycle = pending.cycle;
  if (pending.addon) { state.addon = true; $('addon').classList.add('on'); $('addon-box').textContent = '✓'; }
  renderPlans();
  render();

  let added = Number(p.get('credits') || 0);
  let planName = PLANS[state.plan].name;
  let cycle = state.cycle;

  if (window.LumeoApi && (await window.LumeoApi.probe())) {
    const me = await window.LumeoApi.me();
    if (me) {
      added = added || PLANS[state.plan].credits;
      planName = (me.plan ? me.plan[0].toUpperCase() + me.plan.slice(1) : planName);
      cycle = me.cycle === 'year' ? 'year' : 'month';
      try {
        localStorage.setItem('lumeo_credits', String(me.credits));
        localStorage.setItem('lumeo_quota', String(me.quota ?? PLANS[state.plan].credits));
        localStorage.setItem('lumeo_plan', planName);
        localStorage.setItem('lumeo_cycle', me.cycle || cycle);
      } catch {}
    }
  }

  const t = totals();
  const ref = p.get('mock') || p.get('session_id') || 'pi_' + Math.random().toString(36).slice(2, 12);
  $('rc-ref').textContent = ref;
  $('rc-email').textContent = ($('f-email').value || (JSON.parse(localStorage.getItem('lumeo_user') || '{}').email)) || '—';
  $('rc-plan').textContent = `${planName} · ${tr(cycle === 'year' ? 'annuel' : 'mensuel')}`;
  $('rc-credits').textContent = '+' + (added || t.pl.credits);
  $('rc-pay').textContent = methodLabel();
  $('rc-total').textContent = eur(t.totalTTC);

  $('co-shell').style.display = 'none';
  $('success').classList.add('on');
  window.scrollTo(0, 0);
  confetti();
  toast(tr('Paiement confirmé · ') + (added || t.pl.credits) + tr(' crédits ajoutés'), 'ok');
  localStorage.removeItem('lumeo_pending');
}

/* ---------- liste des offres ---------- */
function renderPlans() {
  const list = $('plan-list');
  list.innerHTML = Object.values(PLANS).map((pl) => {
    const price = state.cycle === 'year' ? pl.y : pl.m;
    const on = state.plan === pl.id;
    return `
      <div class="plan-opt ${on ? 'on' : ''}" onclick="selectPlan('${pl.id}')">
        <span class="radio"></span>
        <div class="body">
          <div class="name">${pl.name} ${pl.best ? '<span class="best">' + tr('Le plus choisi') + '</span>' : ''}</div>
          <div class="desc">${tr(pl.desc)}</div>
        </div>
        <div class="price-r"><b>${price} €</b><small>${tr('/ mois')}</small></div>
      </div>`;
  }).join('');
}

function selectPlan(id) {
  state.plan = id;
  renderPlans();
  render();
}

/* ---------- bascule mensuel / annuel ---------- */
$('bill-toggle').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-bill]');
  if (!b) return;
  [...$('bill-toggle').children].forEach((x) => x.classList.remove('on'));
  b.classList.add('on');
  state.cycle = b.dataset.bill === 'year' ? 'year' : 'month';
  $('save-badge').style.display = state.cycle === 'year' ? 'inline-block' : 'inline-block';
  $('bill-hint').textContent = state.cycle === 'year'
    ? tr('Facturé une fois par an · 2 mois offerts')
    : tr('Annule quand tu veux');
  renderPlans();
  render();
});

/* ---------- addon / promo ---------- */
function toggleAddon() {
  state.addon = !state.addon;
  $('addon').classList.toggle('on', state.addon);
  $('addon-box').textContent = state.addon ? '✓' : '';
  render();
}

function applyPromo(silent) {
  const code = $('f-promo').value.trim().toUpperCase();
  if (code === 'LUMEO20') {
    state.promo = true;
    $('promo-ok').classList.add('on');
    render();
    if (!silent) toast('Code promo appliqué', 'ok');
  } else if (code) {
    state.promo = false;
    $('promo-ok').classList.remove('on');
    render();
    if (!silent) toast(tr('Ce code promo n\'est pas valide'), 'warn');
  }
}

/* ---------- totaux ---------- */
function totals() {
  const pl = PLANS[state.plan];
  const perMonth = state.cycle === 'year' ? pl.y : pl.m;
  const months = state.cycle === 'year' ? 12 : 1;
  const subTTC = perMonth * months;
  const addonTTC = state.addon ? 15 : 0;
  const grossTTC = subTTC + addonTTC;
  const promoOff = state.promo ? subTTC * 0.20 : 0;
  const totalTTC = grossTTC - promoOff;
  const ht = totalTTC / 1.2;
  return {
    pl, perMonth, months, subTTC, addonTTC, promoOff, totalTTC,
    subHT: (subTTC / 1.2), addonHT: addonTTC / 1.2, promoHT: promoOff / 1.2,
    ht, vat: totalTTC - ht,
  };
}

function render() {
  const t = totals();
  const pl = t.pl;
  const cycleTxt = state.cycle === 'year' ? (window.LumeoI18n && window.LumeoI18n.lang === 'en' ? 'yearly' : 'annuel') : (window.LumeoI18n && window.LumeoI18n.lang === 'en' ? 'monthly' : 'mensuel');
  const perMonthLbl = tr(tr('/ mois')).replace(' ', '');
  const billedNow = state.cycle === 'year'
    ? `${t.perMonth} €` + tr('/ mois') + tr(', facturé ') + eur(t.subTTC) + tr(' par an')
    : `${t.perMonth} €` + tr('/ mois');

  $('sum-name').textContent = 'Elie Lumeo Creation ' + pl.name;
  $('sum-cycle').textContent = tr('Abonnement') + ` ${cycleTxt} · ${pl.credits} ` + tr('vidéos / mois');
  $('sum-plan-label').textContent = tr('Abonnement') + ` ${pl.name} · ${tr(state.cycle === 'year' ? '12 mois' : '1 mois')} ` + tr('HT');
  $('sum-plan-price').textContent = eur(t.subHT);

  $('sum-addon-line').style.display = state.addon ? 'flex' : 'none';
  $('sum-promo-line').style.display = state.promo ? 'flex' : 'none';
  if (state.promo) $('sum-promo-val').textContent = '−' + eur(t.promoHT).replace(' €', ' €');

  $('sum-vat').textContent = eur(t.vat);
  $('sum-total').textContent = eur(t.totalTTC);
  $('pay-btn-label').textContent = tr('Payer ') + eur(t.totalTTC);
  document.querySelectorAll('.mobile-pay .pay-label').forEach(el => el.textContent = tr('Payer ') + eur(t.totalTTC));
  $('sum-recurring').textContent = state.cycle === 'year'
    ? tr('Puis') + ` ${t.perMonth} € ` + tr('/ mois') + tr(', facturé annuellement · TVA incluse')
    : `${billedNow} · ` + tr('TVA incluse · annulable à tout moment');
  $('ds-amount').textContent = eur(t.totalTTC);
  document.querySelectorAll('.plan-opt').forEach((el, i) => {
    el.classList.toggle('on', Object.keys(PLANS)[i] === state.plan);
  });
}

/* ---------- formatage des champs ---------- */
const card = $('f-card');
card.addEventListener('input', () => {
  let v = card.value.replace(/\D/g, '').slice(0, 16);
  card.value = v.replace(/(.{4})/g, '$1 ').trim();
  const brand = v.startsWith('4') ? 'visa' : /^5[1-5]|^2[2-7]/.test(v) ? 'mc' : /^3[47]/.test(v) ? 'amex' : '';
  ['visa', 'mc', 'amex'].forEach((b) => $('cb-' + b).classList.toggle('on', b === brand));
});

const exp = $('f-exp');
exp.addEventListener('input', () => {
  let v = exp.value.replace(/\D/g, '').slice(0, 4);
  exp.value = v.length > 2 ? v.slice(0, 2) + ' / ' + v.slice(2) : v;
});
$('f-cvc').addEventListener('input', (e) => {
  e.target.value = e.target.value.replace(/\D/g, '').slice(0, 4);
});

/* ---------- validation ---------- */
function luhn(num) {
  let sum = 0, alt = false;
  for (let i = num.length - 1; i >= 0; i--) {
    let d = +num[i];
    if (alt) { d *= 2; if (d > 9) d -= 9; }
    sum += d; alt = !alt;
  }
  return sum % 10 === 0 && num.length >= 13;
}

function markValid(input, ok) {
  const field = input.closest('.field');
  field.classList.toggle('invalid', !ok);
  input.classList.toggle('err', !ok);
  return ok;
}

function validate() {
  let ok = true;
  ok = markValid($('f-email'), /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test($('f-email').value)) && ok;
  if ($('f-country').value === 'France') ok = markValid($('f-zip'), /^\d{5}$/.test($('f-zip').value)) && ok;

  if (state.method === 'card') {
    const num = card.value.replace(/\s/g, '');
    ok = markValid(card, luhn(num)) && ok;
    const [mm, yy] = exp.value.split('/').map((s) => s.trim());
    const now = new Date();
    const validExp = mm && yy && +mm >= 1 && +mm <= 12 &&
      (+('20' + yy) > now.getFullYear() || (+('20' + yy) === now.getFullYear() && +mm >= now.getMonth() + 1));
    ok = markValid(exp, !!validExp) && ok;
    ok = markValid($('f-cvc'), /^\d{3,4}$/.test($('f-cvc').value)) && ok;
  } else if (state.method === 'sepa') {
    ok = markValid($('f-iban'), $('f-iban').value.replace(/\s/g, '').length >= 14) && ok;
  }
  if (!ok) toast(tr('Vérifie les champs en rouge'), 'warn');
  return ok;
}

/* ---------- moyen de paiement ---------- */
$('pay-tabs').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-pay]');
  if (!b) return;
  [...$('pay-tabs').children].forEach((x) => x.classList.remove('on'));
  b.classList.add('on');
  state.method = b.dataset.pay;
  $('pay-card').style.display = state.method === 'card' ? 'block' : 'none';
  $('pay-sepa').style.display = state.method === 'sepa' ? 'block' : 'none';
  $('pay-paypal').style.display = state.method === 'paypal' ? 'block' : 'none';
  const lbl = tr('Payer ') + eur(totals().totalTTC);
  $('pay-btn-label').textContent = lbl;
  document.querySelectorAll('.mobile-pay .pay-label').forEach(el => el.textContent = lbl);
});

/* ---------- paiement ---------- */
let pendingTotals = null;

async function pay() {
  if (state.paid) return;
  if (!validate()) return;

  // Backend disponible ? On délègue la création de session à Stripe (ou au mock serveur)
  if (window.LumeoApi) {
    const planKey = `${state.plan}_${state.cycle === 'year' ? 'year' : 'month'}`;
    const session = await window.LumeoApi.checkout(planKey);
    if (session && session.url) {
      try {
        localStorage.setItem('lumeo_pending', JSON.stringify({ plan: state.plan, cycle: state.cycle, addon: state.addon }));
        localStorage.setItem('lumeo_lastmethod', methodLabel());
      } catch {}
      $('processing').classList.add('open');
      setTimeout(() => { location.href = session.url; }, 600);
      return;
    }
  }

  const t = totals();
  pendingTotals = t;

  $('pay-btn').disabled = true;
  $('sc1').classList.add('done');
  $('sc2').classList.add('on');
  $('processing').classList.add('open');
  $('proc-title').textContent = tr('Autorisation du paiement…');
  $('proc-sub').textContent = tr('Communication chiffrée avec Stripe · ') + eur(t.totalTTC);

  setTimeout(() => {
    if (state.method === 'card') {
      $('processing').classList.remove('open');
      $('ds3').classList.add('open');
      setTimeout(() => $('otp').focus(), 250);
    } else {
      $('proc-title').textContent = tr('Confirmation auprès de la banque…');
      $('proc-sub').textContent = tr(state.method === 'sepa' ? 'Mandat SEPA en cours de création' : 'Redirection PayPal simulée');
      setTimeout(() => finishPayment(methodLabel()), 1600);
    }
  }, 1700);
}

$('otp').addEventListener('input', (e) => {
  e.target.value = e.target.value.replace(/\D/g, '').slice(0, 6);
});
$('otp').addEventListener('keydown', (e) => { if (e.key === 'Enter') confirm3ds(); });

function confirm3ds() {
  if ($('otp').value !== '123456') {
    toast(tr('Code incorrect — utilise 123456'), 'warn');
    $('otp').classList.add('err');
    return;
  }
  $('ds3').classList.remove('open');
  $('processing').classList.add('open');
  $('proc-title').textContent = tr('Paiement accepté, création de l\'abonnement…');
  $('proc-sub').textContent = tr('Provisionnement de tes crédits');
  setTimeout(() => finishPayment(methodLabel()), 1500);
}

function cancel3ds() {
  $('ds3').classList.remove('open');
  $('pay-btn').disabled = false;
  $('sc2').classList.remove('on');
  toast(tr('Paiement annulé — aucun débit'), 'warn');
}

function methodLabel() {
  let saved = null;
  try { saved = localStorage.getItem('lumeo_lastmethod'); } catch {}
  if (saved) return saved;
  if (state.method === 'card') {
    const n = card.value.replace(/\s/g, '');
    const brand = n.startsWith('4') ? 'Visa' : /^5[1-5]|^2[2-7]/.test(n) ? 'Mastercard' : 'American Express';
    return brand + ' •• ' + n.slice(-4);
  }
  if (state.method === 'sepa') return 'SEPA · ' + $('f-iban').value.replace(/\s/g, '').slice(0, 4) + '••••';
  return 'PayPal · camille@studio9.fr';
}

function finishPayment(label) {
  state.paid = true;
  const t = pendingTotals || totals();
  const added = t.pl.credits + (state.addon ? 100 : 0);

  // persistance pour le studio
  try {
    const prevCredits = Number(localStorage.getItem('lumeo_credits') || 120);
    const prevQuota = Number(localStorage.getItem('lumeo_quota') || 150);
    localStorage.setItem('lumeo_credits', String(prevCredits + added));
    localStorage.setItem('lumeo_quota', String(prevQuota + t.pl.credits));
    localStorage.setItem('lumeo_plan', t.pl.name);
    localStorage.setItem('lumeo_cycle', state.cycle === 'year' ? 'annuel' : 'mensuel');
  } catch (e) {}

  const ref = 'pi_' + Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 6);
  $('rc-ref').textContent = ref;
  $('rc-email').textContent = $('f-email').value;
  $('rc-plan').textContent = `${t.pl.name} · ` + tr(state.cycle === 'year' ? (window.LumeoI18n && window.LumeoI18n.lang === 'en' ? 'yearly' : 'annuel') : (window.LumeoI18n && window.LumeoI18n.lang === 'en' ? 'monthly' : 'mensuel'));
  $('rc-credits').textContent = '+' + added;
  $('rc-pay').textContent = label;
  $('rc-total').textContent = eur(t.totalTTC);

  $('processing').classList.remove('open');
  $('co-shell').style.display = 'none';
  $('success').classList.add('on');
  $('sc2').classList.add('done');
  $('sc3').classList.add('on');
  window.scrollTo(0, 0);
  confetti();
  toast(tr('Paiement confirmé · ') + added + tr(' crédits ajoutés'), 'ok');
}

function grantCredits() { /* les crédits sont déjà persistés */ }

function backToPlans() {
  location.href = 'index.html#tarifs';
}

/* ---------- confettis ---------- */
function confetti() {
  const c = $('confetti');
  const ctx = c.getContext('2d');
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  c.width = innerWidth * dpr; c.height = innerHeight * dpr;
  c.style.width = innerWidth + 'px'; c.style.height = innerHeight + 'px';
  ctx.scale(dpr, dpr);
  const colors = ['#7c5cff', '#ff4d9d', '#2fe3c9', '#ffc457', '#ffffff'];
  const parts = Array.from({ length: 90 }, () => ({
    x: innerWidth / 2 + (Math.random() - 0.5) * 160,
    y: innerHeight * 0.32,
    vx: (Math.random() - 0.5) * 11,
    vy: -6 - Math.random() * 9,
    r: 2 + Math.random() * 4,
    rot: Math.random() * 6,
    vr: (Math.random() - 0.5) * 0.3,
    col: colors[(Math.random() * colors.length) | 0],
    life: 1,
  }));
  let raf;
  const start = performance.now();
  function frame(now) {
    const el = now - start;
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    parts.forEach((p) => {
      p.vy += 0.28;
      p.vx *= 0.995;
      p.x += p.vx; p.y += p.vy; p.rot += p.vr;
      p.life = Math.max(0, 1 - el / 3600);
      ctx.save();
      ctx.globalAlpha = p.life;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.col;
      ctx.fillRect(-p.r / 2, -p.r / 2, p.r, p.r * 1.8);
      ctx.restore();
    });
    if (el < 3600) raf = requestAnimationFrame(frame);
    else ctx.clearRect(0, 0, innerWidth, innerHeight);
  }
  raf = requestAnimationFrame(frame);
}

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { $('ds3').classList.remove('open'); $('pay-btn').disabled = false; }
});


/* re-rendu au changement de langue */
document.addEventListener('lumeo:lang', () => {
  renderPlans();
  render();
  if (state.method === 'card') $('pay-btn-label').textContent = tr('Payer ') + eur(totals().totalTTC);
});
