/* =========================================================
   Garde d'accès + hydratation de l'utilisateur
   - Redirige vers login.html si aucune session
   - Remplit le nom / initiales / plan dans le studio
   - Expose window.LumeoAuth (user, logout)
   ========================================================= */
(function () {
  function read(key, fallback) {
    try { return localStorage.getItem(key) || fallback; } catch { return fallback; }
  }

  let user = null;
  try { user = JSON.parse(localStorage.getItem('lumeo_user') || 'null'); } catch {}
  const token = read('lumeo_token', null);

  // ── garde ──
  const page = location.pathname.split('/').pop() || 'index.html';
  const guarded = ['app.html', 'app.standalone.html', 'checkout.html', 'checkout.standalone.html'];
  if (guarded.includes(page) && !token) {
    const standalone = page.endsWith('.standalone.html');
    const target = standalone ? 'login.standalone.html' : 'login.html';
    location.replace(target + '?next=' + encodeURIComponent(page) + '&tab=' + (page.startsWith('checkout') ? 'signup' : 'login'));
    return;
  }

  if (!user) {
    user = { email: 'camille@studio9.fr', name: 'Camille Martin' };
    try { localStorage.setItem('lumeo_user', JSON.stringify(user)); } catch {}
  }

  const initials = (user.name || 'Elie Lumeo Creation')
    .split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('');

  function hydrate() {
    const nameEl = document.getElementById('user-name');
    const avEl = document.getElementById('user-av');
    if (nameEl) nameEl.textContent = user.name;
    if (avEl) avEl.textContent = initials || 'LU';

    // pré-remplissage du checkout
    const email = document.getElementById('f-email');
    if (email && !email.dataset.touched) {
      email.value = user.email;
      const [first, ...rest] = (user.name || '').split(' ');
      const f = document.getElementById('f-first');
      const l = document.getElementById('f-last');
      if (f && !f.value.trim()) f.value = first || '';
      if (l && !l.value.trim()) l.value = rest.join(' ') || '';
      if (f && !f.dataset.touched) f.value = first || f.value;
      if (l && !l.dataset.touched) l.value = rest.join(' ') || l.value;
      email.dataset.touched = '1';
    }
  }

  /* ---------- vérification d'e-mail ---------- */
  async function checkVerification() {
    const banner = document.getElementById('verify-banner');
    if (!banner) return;
    let verified = true;
    if (window.LumeoApi && (await window.LumeoApi.probe())) {
      const me = await window.LumeoApi.me();
      if (me) verified = Boolean(me.emailVerified);
    } else {
      try { verified = localStorage.getItem('lumeo_verified') === '1'; } catch {}
    }
    banner.style.display = verified ? 'none' : 'flex';
    const mail = document.getElementById('verify-mail');
    if (mail) mail.textContent = (user.email || '') + ' — clique sur le lien reçu pour confirmer.';
  }

  async function resendVerification() {
    if (window.LumeoApi && (await window.LumeoApi.probe())) {
      try {
        const r = await fetch('/api/auth/resend-verification', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + (localStorage.getItem('lumeo_token') || '') },
          body: '{}',
        });
        const d = await r.json();
        if (r.ok) { toast(d.mock ? 'Lien renvoyé (mode mock : voir la console du serveur)' : 'Lien renvoyé par e-mail', 'ok'); return; }
      } catch {}
    }
    try { localStorage.removeItem('lumeo_verified'); } catch {}
    toast('Lien de vérification renvoyé (démo)', 'ok');
  }
  window.resendVerification = resendVerification;

  function logout() {
    try {
      localStorage.removeItem('lumeo_token');
      localStorage.removeItem('lumeo_user');
      localStorage.removeItem('lumeo_credits');
      localStorage.removeItem('lumeo_quota');
      localStorage.removeItem('lumeo_plan');
      localStorage.removeItem('lumeo_cycle');
    } catch {}
    location.href = location.pathname.includes('.standalone.') ? 'index.standalone.html' : 'index.html';
  }

  window.LumeoAuth = { user, token, logout, hydrate, initials };
  window.logout = logout;                      // utilisé par le menu utilisateur

  document.addEventListener('DOMContentLoaded', () => { hydrate(); checkVerification(); });
  document.addEventListener('lumeo:view', hydrate);
})();
