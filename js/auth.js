/* ================= AUTH — inscription / connexion ================= */
const tr = (fr) => (window.LumeoI18n ? window.LumeoI18n.t(fr) : fr);
const $ = (id) => document.getElementById(id);

const DEMO_EMAIL = 'camille@studio9.fr';
const DEMO_PASS = 'lumeo1234';

const state = { tab: 'signup', method: 'password' };

/* ---------- onglets ---------- */
function switchTab(tab, e) {
  if (e) e.preventDefault();
  if (tab === 'reset') return showResetForm();
  hideResetForm();
  state.tab = tab;
  [...$('auth-tabs').children].forEach((b) => b.classList.toggle('on', b.dataset.tab === tab));
  const signup = tab === 'signup';
  setText('auth-title', signup ? 'Crée ton compte' : 'Content de te revoir');
  setText('auth-sub', signup ? '3 vidéos offertes. Aucune carte bancaire requise.' : 'Connecte-toi pour retrouver ton studio.');
  $('f-name-wrap').style.display = signup ? 'grid' : 'none';
  $('f-confirm-wrap').style.display = signup ? 'grid' : 'none';
  $('terms-row').style.display = signup ? 'flex' : 'none';
  $('forgot-row').style.display = signup ? 'none' : 'flex';
  $('pw-meter').style.display = signup ? 'flex' : 'none';
  $('pw-hint').style.display = signup ? 'block' : 'none';
  setText('submit-btn', signup ? 'Créer mon compte →' : 'Se connecter →');
  $('auth-switch').innerHTML = signup
    ? tr('Déjà un compte ?') + ' <a href="#" onclick="switchTab(\'login\',event)">' + tr('Se connecter') + '</a>'
    : tr('Pas encore de compte ?') + ' <a href="#" onclick="switchTab(\'signup\',event)">' + tr('Créer un compte') + '</a>';
  $('a-password').setAttribute('autocomplete', signup ? 'new-password' : 'current-password');
  hideMsg();
}

function setText(id, txt) {
  const el = $(id);
  if (el) el.textContent = tr(txt);
}

/* ---------- messages ---------- */
function showMsg(txt, type) {
  const m = $('msg');
  m.className = 'message show ' + (type === 'ok' ? 'ok' : 'err');
  $('msg-ic').textContent = type === 'ok' ? '✓' : '!';
  $('msg-txt').textContent = tr(txt);
}
function hideMsg() { $('msg').className = 'message'; }

/* ---------- mot de passe ---------- */
function togglePw() { togglePwId('a-password'); }
function togglePwId(id) {
  const i = $(id);
  if (!i) return;
  i.type = i.type === 'password' ? 'text' : 'password';
}

function pwScore(v) {
  let s = 0;
  if (v.length >= 8) s++;
  if (/[A-Z]/.test(v)) s++;
  if (/\d/.test(v)) s++;
  if (/[^A-Za-z0-9]/.test(v) && v.length >= 12) s++;
  return s;
}
function paintPw(v) {
  const score = pwScore(v);
  const colors = ['#ff5d7d', '#ffc457', '#2fe3c9', '#7c5cff'];
  [...$('pw-meter').children].forEach((bar, i) => {
    bar.style.background = i < score ? colors[Math.max(0, score - 1)] : 'rgba(255,255,255,.12)';
  });
}
$('a-password').addEventListener('input', (e) => paintPw(e.target.value));

/* ---------- validation ---------- */
const isEmail = (v) => /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(v);
function mark(input, ok) {
  const field = input.closest('.field');
  field.classList.toggle('invalid', !ok);
  input.classList.toggle('err', !ok);
  return ok;
}

function validate() {
  const signup = state.tab === 'signup';
  let ok = true;
  ok = mark($('a-email'), isEmail($('a-email').value.trim())) && ok;
  const pw = $('a-password').value;
  ok = mark($('a-password'), signup ? pwScore(pw) >= 2 && pw.length >= 8 : pw.length >= 1) && ok;
  if (signup) {
    ok = mark($('a-confirm'), $('a-confirm').value === pw && pw.length > 0) && ok;
    if (!$('a-terms').checked) { showMsg('Tu dois accepter les CGV et la politique de confidentialité pour continuer.', 'err'); ok = false; }
  }
  return ok;
}

/* ---------- soumission ---------- */
$('auth-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  hideMsg();
  if (!validate()) {
    if (!$('msg').classList.contains('show')) showMsg('Vérifie les champs en rouge.', 'err');
    return;
  }

  const email = $('a-email').value.trim().toLowerCase();
  const password = $('a-password').value;
  const name = ($('a-name').value || '').trim() || nameFromEmail(email);
  const btn = $('submit-btn');
  const label = btn.textContent;
  btn.disabled = true;
  btn.textContent = state.tab === 'signup' ? tr('Création du compte…') : tr('Connexion…');

  // 1) backend réel si dispo
  if (window.LumeoApi && (await window.LumeoApi.probe())) {
    try {
      const call = state.tab === 'signup' ? 'register' : 'login';
      const data = await window.LumeoApi[call]({ email, password, name });
      persist(data.user || { email, name }, data.token);
      if (data.user && typeof data.user.credits === 'number') {
        try {
          localStorage.setItem('lumeo_credits', String(data.user.credits));
          localStorage.setItem('lumeo_quota', String(data.user.quota ?? 3));
          localStorage.setItem('lumeo_plan', cap(data.user.plan || 'Starter'));
          localStorage.setItem('lumeo_cycle', data.user.cycle || 'gratuit');
        } catch {}
      }
      return finish();
    } catch (err) {
      btn.disabled = false;
      btn.textContent = label;
      const map = {
        invalid_credentials: 'E-mail ou mot de passe incorrect.',
        email_taken: 'Un compte existe déjà avec cet e-mail.',
        weak_password: 'Mot de passe trop faible (8 caractères minimum).',
        invalid_email: 'Adresse e-mail invalide.',
      };
      showMsg(map[err.message] || 'Erreur serveur, réessaie dans un instant.', 'err');
      return;
    }
  }

  // 2) sinon : simulation locale
  await new Promise((r) => setTimeout(r, 850));
  if (email === DEMO_EMAIL && password !== DEMO_PASS && state.tab === 'login') {
    btn.disabled = false;
    btn.textContent = label;
    showMsg('E-mail ou mot de passe incorrect. En démo : camille@studio9.fr / lumeo1234.', 'err');
    return;
  }
  persist({ email, name }, 'demo-token');
  finish();
});

function finish() {
  showMsg(state.tab === 'signup'
    ? 'Compte créé ! Vérifie ta boîte mail pour confirmer ton adresse.'
    : 'Connexion réussie. Ouverture du studio…', 'ok');
  const next = new URLSearchParams(location.search).get('next');
  const standalone = location.pathname.includes('.standalone.');
  let dest = standalone ? 'app.standalone.html' : 'app.html';
  if (next) dest = standalone ? next.replace(/\.html$/, '.standalone.html') : next;
  setTimeout(() => { location.href = dest; }, 750);
}

/* ---------- persistance ---------- */
function persist(user, token) {
  try {
    localStorage.setItem('lumeo_user', JSON.stringify({ email: user.email, name: user.name || nameFromEmail(user.email) }));
    localStorage.setItem('lumeo_token', token || 'demo-token');
    if (!localStorage.getItem('lumeo_credits')) {
      localStorage.setItem('lumeo_credits', '3');   // 3 vidéos offertes
      localStorage.setItem('lumeo_quota', '3');
      localStorage.setItem('lumeo_plan', 'Starter');
      localStorage.setItem('lumeo_cycle', 'gratuit');
    }
  } catch (e) {}
}

const cap = (s) => s ? s[0].toUpperCase() + s.slice(1) : s;

function nameFromEmail(email) {
  const base = email.split('@')[0].replace(/[._-]+/g, ' ').trim();
  return base.replace(/\b\w/g, (c) => c.toUpperCase()) || 'Créateur Elie Lumeo Creation';
}

/* ---------- OAuth (simulé) ---------- */
function oauth(provider) {
  toast(tr(provider + ' — connexion simulée en démo'), 'warn');
  setTimeout(() => {
    persist({ email: 'camille@studio9.fr', name: 'Camille Martin' }, provider.toLowerCase() + '-token');
    finish();
  }, 900);
}

async function forgot(e) {
  e.preventDefault();
  const email = $('a-email').value.trim();
  if (!isEmail(email)) { showMsg('Saisis ton e-mail pour recevoir le lien de réinitialisation.', 'err'); return; }
  if (window.LumeoApi && (await window.LumeoApi.probe())) {
    try {
      const r = await fetch('/api/auth/forgot', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      await r.json();
    } catch { /* on répond pareil dans tous les cas (anti-énumération) */ }
  }
  showMsg('Si un compte existe pour ' + email + ', un lien vient de partir. Pense à vérifier tes spams.', 'ok');
}

/* ---------- réinitialisation ---------- */
let resetToken = null;

function showResetForm() {
  $('auth-tabs').style.display = 'none';
  $('auth-tabs-reset').style.display = 'flex';
  $('auth-form').style.display = 'none';
  $('reset-form').style.display = 'block';
  setText('auth-title', 'Choisis un nouveau mot de passe');
  setText('auth-sub', 'Il remplacera l\'ancien et déconnectera toutes tes sessions.');
  $('auth-switch').style.display = 'none';
  ['.oauth', '.or', '.demo-box'].forEach((sel) => {
    const el = document.querySelector(sel);
    if (el) el.style.display = 'none';
  });
  hideMsg();
}

function hideResetForm() {
  $('auth-tabs').style.display = 'flex';
  $('auth-tabs-reset').style.display = 'none';
  $('auth-form').style.display = 'block';
  $('reset-form').style.display = 'none';
  $('auth-switch').style.display = 'block';
  const oauth = document.querySelector('.oauth'); if (oauth) oauth.style.display = 'grid';
  const or = document.querySelector('.or'); if (or) or.style.display = 'flex';
  const demo = document.querySelector('.demo-box'); if (demo) demo.style.display = 'block';
}

$('reset-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const pw = $('r-password').value;
  const okPw = mark($('r-password'), pw.length >= 8 && pwScore(pw) >= 2);
  const okCf = mark($('r-confirm'), $('r-confirm').value === pw && pw.length > 0);
  if (!okPw || !okCf) return;

  const btn = $('reset-btn');
  btn.disabled = true;
  btn.textContent = tr('Enregistrement…');

  const done = (msg) => {
    $('reset-msg').className = 'message show ok';
    $('reset-msg').querySelector('span') && ($('reset-msg').firstElementChild.textContent = '✓');
    $('reset-msg-txt').textContent = tr(msg);
    setTimeout(() => switchTab('login'), 1800);
  };

  if (resetToken && window.LumeoApi && (await window.LumeoApi.probe())) {
    try {
      const r = await fetch('/api/auth/reset', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: resetToken, password: pw }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error);
      done('Mot de passe modifié. Tu peux te connecter.');
      return;
    } catch (err) {
      btn.disabled = false;
      btn.textContent = tr('Enregistrer le mot de passe →');
      $('reset-msg').className = 'message show err';
      $('reset-msg-txt').textContent = tr(err.message === 'invalid_token'
        ? 'Ce lien a expiré. Demande-en un nouveau.'
        : 'Erreur serveur, réessaie.');
      return;
    }
  }
  done('Mot de passe modifié (démo). Tu peux te connecter.');
});

$('r-password').addEventListener('input', (e) => {
  const score = pwScore(e.target.value);
  const colors = ['#ff5d7d', '#ffc457', '#2fe3c9', '#7c5cff'];
  [...$('r-meter').children].forEach((bar, i) => {
    bar.style.background = i < score ? colors[Math.max(0, score - 1)] : 'rgba(255,255,255,.12)';
  });
});

/* ---------- jetons dans l'URL (?verify= / ?reset=) ---------- */
async function handleTokens() {
  const p = new URLSearchParams(location.search);

  if (p.get('verify')) {
    const token = p.get('verify');
    let ok = true;
    if (window.LumeoApi && (await window.LumeoApi.probe())) {
      try {
        const r = await fetch('/api/auth/verify?token=' + encodeURIComponent(token));
        ok = r.ok;
      } catch { ok = false; }
    }
    showMsg(ok ? 'Adresse e-mail confirmée. Tu peux te connecter.' : 'Lien invalide ou expiré. Demande un nouveau lien.', ok ? 'ok' : 'err');
    history.replaceState({}, '', location.pathname + '?tab=login');
    return;
  }

  if (p.get('reset')) {
    resetToken = p.get('reset');
    let valid = true;
    if (window.LumeoApi && (await window.LumeoApi.probe())) {
      try {
        const r = await fetch('/api/auth/reset/' + encodeURIComponent(resetToken));
        valid = r.ok;
      } catch { valid = false; }
    }
    if (!valid) {
      showMsg('Ce lien a expiré. Demande-en un nouveau.', 'err');
      history.replaceState({}, '', location.pathname + '?tab=login');
      return;
    }
    showResetForm();
  }
}

/* ---------- init ---------- */
document.addEventListener('DOMContentLoaded', () => {
  $('auth-tabs').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-tab]');
    if (b) switchTab(b.dataset.tab);
  });
  switchTab('signup');
  if (new URLSearchParams(location.search).get('tab') === 'login') switchTab('login');
  handleTokens();
});
document.addEventListener('lumeo:lang', () => switchTab(state.tab));
