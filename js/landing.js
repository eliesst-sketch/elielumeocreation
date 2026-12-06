/* ---------- LANDING ---------- */
(function () {
  /* hero scene rotation */
  const scenes = [...document.querySelectorAll('.mock-video .scene')];
  let si = 0;
  if (scenes.length) {
    setInterval(() => {
      scenes[si].classList.remove('active');
      si = (si + 1) % scenes.length;
      scenes[si].classList.add('active');
    }, 3200);
  }

  /* timeline shimmer */
  const bars = [...document.querySelectorAll('.mock-timeline b')];
  let bi = 3;
  setInterval(() => {
    bars.forEach((b, i) => b.classList.toggle('on', i < bi));
    bi = bi >= bars.length ? 3 : bi + 1;
  }, 620);

  /* billing toggle */
  const toggle = document.querySelector('[data-billing]');
  if (toggle) {
    toggle.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-bill]');
      if (!b) return;
      toggle.querySelectorAll('button').forEach(x => x.classList.remove('on'));
      b.classList.add('on');
      const yearly = b.dataset.bill === 'year';
      document.querySelectorAll('.plan').forEach(plan => {
        const n = plan.querySelector('.price b');
        const m = plan.querySelector('.price s');
        if (!n || !n.dataset.m) return;
        const val = Number(yearly ? n.dataset.y : n.dataset.m);
        const EN = window.LumeoI18n && window.LumeoI18n.lang === 'en';
        n.textContent = val === 0 ? '0 €' : val + ' €';
        if (m) m.textContent = val === 0 ? (EN ? '/ forever' : '/ pour toujours') : (EN ? '/ month' : '/ mois');
      });
      document.querySelectorAll('[data-checkout]').forEach(a => {
        const url = new URL(a.getAttribute('href'), location.href);
        url.searchParams.set('cycle', yearly ? 'year' : 'month');
        a.setAttribute('href', url.pathname.split('/').pop() + url.search);
      });
    });
  }

  /* revenue calculator */
  const fmt = n => new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(Math.round(n)) + ' €';
  const rS = document.getElementById('r-subs');
  const rA = document.getElementById('r-arpu');
  const rR = document.getElementById('r-ref');

  function calc() {
    if (!rS) return;
    const subs = +rS.value, arpu = +rA.value, ref = +rR.value;
    const ab = subs * arpu;
    const aff = ref * arpu * 0.30;
    const gross = ab + aff;
    const infra = gross * 0.12;
    const net = gross - infra;

    document.getElementById('c-subs').textContent = new Intl.NumberFormat('fr-FR').format(subs);
    document.getElementById('c-arpu').textContent = arpu + ' €';
    document.getElementById('c-ref').textContent = new Intl.NumberFormat('fr-FR').format(ref);
    document.getElementById('c-mrr').textContent = fmt(gross);
    document.getElementById('c-ab').textContent = fmt(ab);
    document.getElementById('c-aff').textContent = fmt(aff);
    document.getElementById('c-inf').textContent = '− ' + fmt(infra);
    document.getElementById('c-net').textContent = fmt(net);
  }
  [rS, rA, rR].forEach(r => r && r.addEventListener('input', calc));
  calc();

  /* smooth anchor offset */
  document.querySelectorAll('a[href^="#"]').forEach(a => {
    a.addEventListener('click', (e) => {
      const id = a.getAttribute('href');
      if (id.length < 2) return;
      const t = document.querySelector(id);
      if (!t) return;
      e.preventDefault();
      window.scrollTo({ top: t.getBoundingClientRect().top + window.scrollY - 76, behavior: 'smooth' });
    });
  });
})();
