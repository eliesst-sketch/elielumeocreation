/* =========================================================
   Elie Lumeo Creation ↔ API — connexion optionnelle au backend (server/)
   Si l'API n'est pas joignable (site statique), toutes les
   fonctions retombent silencieusement sur la simulation locale.
   ========================================================= */
(function () {
  const base = location.protocol.startsWith('http') ? '' : null;
  let online = null; // null = pas encore testé
  const listeners = new Set();

  function onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }
  function emit(state) { listeners.forEach((f) => f(state)); }

  async function probe() {
    if (online !== null) return online;
    if (base === null) { online = false; emit(online); return online; }
    try {
      const r = await fetch('/api/health', { signal: AbortSignal.timeout(1200) });
      const j = await r.json();
      online = Boolean(j && j.ok);
      window.LumeoApi.modes = j.mock || {};
    } catch {
      online = false;
    }
    emit(online);
    updateBadge();
    return online;
  }

  function updateBadge() {
    document.querySelectorAll('[data-api-badge]').forEach((el) => {
      el.textContent = online ? 'API connectée' : 'Mode démo local';
      el.style.color = online ? '#7ff0e0' : '';
      el.style.borderColor = online ? 'rgba(47,227,201,.4)' : '';
    });
  }

  const authHeaders = () => {
    let token = null;
    try { token = localStorage.getItem('lumeo_token'); } catch {}
    return token ? { Authorization: 'Bearer ' + token } : {};
  };

  const post = async (url, body) => {
    const r = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders() },
      body: JSON.stringify(body || {}),
    });
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'request_failed');
    return r.json();
  };

  window.LumeoApi = {
    modes: {},
    onChange,
    probe,
    get online() { return online; },

    /**
     * Démarre un paiement.
     * `/api/stripe/pay` accepte un visiteur non connecté : le compte est créé
     * automatiquement par le webhook après le paiement (l'acheteur n'a pas à
     * s'inscrire avant d'acheter).
     */
    async pay(plan) {
      if (!(await probe())) return null;
      try { return await post('/api/stripe/pay', { plan }); }
      catch (e) {
        if (String(e.message) === 'login_required') {
          // le checkout décide quoi faire (le visiteur peut souvent payer sans compte)
          return { loginRequired: true };
        }
        console.warn('[api] pay', e);
        return null;
      }
    },

    /** Ancien nom conservé pour le reste du site */
    async checkout(plan) { return this.pay(plan); },

    /**
     * Portail client Stripe : le client y change sa carte, télécharge ses
     * factures, résilie. On préfère le portail hébergé à un formulaire maison :
     * aucune donnée de carte ne transite par le site.
     */
    async portal() {
      if (!(await probe())) return null;
      try {
        const r = await post('/api/stripe/portal', {});
        if (r && r.url) location.href = r.url;
        return r;
      } catch (e) {
        console.warn('[api] portal', e);
        return { error: String(e.message || 'portal_unavailable') };
      }
    },

    /** État d'une session de paiement (confirmation au retour de Stripe) */
    async session(id) {
      if (!(await probe())) return null;
      try {
        const r = await fetch('/api/stripe/session/' + encodeURIComponent(id), { headers: authHeaders() });
        if (!r.ok) return null;
        return await r.json();
      } catch { return null; }
    },

    /** Lance un rendu vidéo réel (poll l'avancement) */
    async generate(payload, onProgress) {
      if (!(await probe())) return null;
      try {
        const start = await post('/api/video/generate', payload);
        /* Un rendu réel (images IA + FFmpeg) prend 1 à 3 min : 60 s de polling
           ne suffisaient pas et le front perdait le résultat. On adapte le rythme
           et on plafonne à 8 min. */
        const real = start && start.mock === false;
        const maxMs = real ? 8 * 60 * 1000 : 30 * 1000;
        const interval = real ? 3000 : 1000;
        let job = null;
        const t0 = Date.now();
        while (Date.now() - t0 < maxMs) {
          await new Promise((r) => setTimeout(r, interval));
          try {
            const res = await fetch(start.poll, { headers: authHeaders() });
            job = await res.json();
          } catch { continue; }
          if (onProgress) onProgress(job, start);
          if (job.status === 'done' || job.status === 'failed') return job;
        }
        return job || { status: 'failed', error: 'timeout' };
      } catch (e) {
        console.warn('[api] generate', e);
        return null;
      }
    },

    /** Solde de crédits côté serveur */
    async me() {
      if (!(await probe())) return null;
      let hasToken = false;
      try { hasToken = Boolean(localStorage.getItem('lumeo_token')); } catch {}
      if (!hasToken) return null;
      try {
        const r = await fetch('/api/me', { headers: authHeaders() });
        if (!r.ok) return null;
        return await r.json();
      } catch { return null; }
    },

    /* -------- auth -------- */
    async register({ email, password, name }) {
      const r = await fetch('/api/auth/register', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, name }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || 'register_failed');
      return data;
    },
    async login({ email, password }) {
      const r = await fetch('/api/auth/login', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || 'login_failed');
      return data;
    },
    async logout() {
      try {
        await fetch('/api/auth/logout', { method: 'POST', headers: { ...authHeaders(), 'Content-Type': 'application/json' }, body: '{}' });
      } catch {}
    },
  };

  document.addEventListener('DOMContentLoaded', () => {
    probe().then(() => { updateBadge(); });
  });
})();
