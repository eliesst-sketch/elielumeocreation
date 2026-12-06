/**
 * ============================================================
 *  Elie Lumeo Creation — unit economics : la seule feuille de calcul qui dit
 *  si le produit peut être rentable.
 * ============================================================
 *  Coûts pris à la source (ordres de grandeur 2026, à ajuster dès
 *  que tu as tes factures réelles) :
 *
 *   · fal.ai / Kling : ~0,10 $ la seconde de vidéo générée
 *     → un plan de 4 s coûte ~0,40 $, un rendu de 15 s (4 plans) ~1,60 $
 *   · OpenAI gpt-4o-mini : < 0,01 $ par script
 *   · ElevenLabs : ~0,02 $ par rendu de 15 s (quota Creator)
 *   · Postgres managé + hébergement : ~25 €/mois fixes
 *   · Stripe : 1,5 % + 0,25 € par transaction (zone euro)
 *   · Pollinations (mode free) : 0 € mais quotas → pas de production
 *
 *  Le résultat est volontairement pessimiste : il suppose que
 *  l'abonné consomme 100 % de son quota chaque mois.
 * ============================================================
 */

const USD_EUR = 0.92;

export const COSTS = {
  /* Vérifié sur https://fal.ai/models/fal-ai/kling-video/v1/standard/text-to-video
     « $0.045 per seconds » — l'ancienne hypothèse à 0,10 $ était trop pessimiste. */
  videoPerSecondUsd: 0.045,     // fal.ai Kling 1.0 standard
  llmPerRenderUsd: 0.01,        // script
  ttsPerRenderUsd: 0.02,        // voix off
  fixedMonthlyEur: 35,          // hébergement + base + outils (cohérent avec le simulateur)
  stripePct: 0.015,             // 1,5 %
  stripeFixedEur: 0.25,
  usdEur: USD_EUR,
};

/** Coût variable d'un rendu de `seconds` secondes (en euros). */
export function renderCostEur(seconds = 15) {
  return ((seconds * COSTS.videoPerSecondUsd + COSTS.llmPerRenderUsd + COSTS.ttsPerRenderUsd) * COSTS.usdEur);
}

/**
 * Marge par plan en supposant la consommation maximale du quota.
 * @returns {{plans: Array, breakevenEur: number, fixedMonthlyEur: number}}
 */
export function computeUnitEconomics({ planQuota, prices, mode = 'paid' }) {
  const plans = [
    { key: 'starter', name: 'Starter', priceEur: 0, quota: planQuota.starter, secondsPerRender: 8 },
    { key: 'creator', name: 'Creator', priceEur: prices.creator_month.amount / 100, quota: planQuota.creator, secondsPerRender: 8 },
    { key: 'studio', name: 'Studio', priceEur: prices.studio_month.amount / 100, quota: planQuota.studio, secondsPerRender: 10 },
  ].map((p) => {
    const perRender = mode === 'free' ? 0 : renderCostEur(p.secondsPerRender);
    const variable = perRender * p.quota;
    const stripe = p.priceEur > 0 ? p.priceEur * COSTS.stripePct + COSTS.stripeFixedEur : 0;
    const margin = p.priceEur - variable - stripe;
    return {
      ...p,
      costPerRenderEur: +perRender.toFixed(3),
      maxVariableCostEur: +variable.toFixed(2),
      stripeFeeEur: +stripe.toFixed(2),
      grossMarginEur: +margin.toFixed(2),
      grossMarginPct: p.priceEur > 0 ? +((margin / p.priceEur) * 100).toFixed(1) : null,
      viable: p.priceEur === 0 ? null : margin > 0,
    };
  });

  /* Seuil de rentabilité : combien d'abonnés Creator pour couvrir les frais fixes,
     en supposant qu'ils consomment tout leur quota (hypothèse la plus défavorable). */
  const creator = plans.find((p) => p.key === 'creator');
  const breakeven = creator.grossMarginEur > 0
    ? Math.ceil(COSTS.fixedMonthlyEur / creator.grossMarginEur)
    : null;

  /* Avec un mix réaliste (60 % Creator / 40 % Studio) */
  const studio = plans.find((p) => p.key === 'studio');
  const blended = creator.grossMarginEur * 0.6 + studio.grossMarginEur * 0.4;
  const breakevenBlended = blended > 0 ? Math.ceil(COSTS.fixedMonthlyEur / blended) : null;

  /* Projection en mode payant, même quand on tourne en gratuit : c'est la
     seule façon de savoir ce que le plan rapportera une fois en production. */
  const paidPlans = plans.map((p) => {
    const perRender = renderCostEur(p.secondsPerRender);
    const variable = perRender * p.quota;
    const stripe = p.priceEur > 0 ? p.priceEur * COSTS.stripePct + COSTS.stripeFixedEur : 0;
    const margin = p.priceEur - variable - stripe;
    return { plan: p.key, priceEur: p.priceEur, costPerRenderEur: +perRender.toFixed(3),
      maxVariableCostEur: +variable.toFixed(2), grossMarginEur: +margin.toFixed(2),
      grossMarginPct: p.priceEur > 0 ? +((margin / p.priceEur) * 100).toFixed(1) : null };
  });
  const paidCreator = paidPlans.find((p) => p.plan === 'creator');
  const paidStudio = paidPlans.find((p) => p.plan === 'studio');
  const paidBlended = paidCreator.grossMarginEur * 0.6 + paidStudio.grossMarginEur * 0.4;

  return {
    mode,
    paidProjection: {
      plans: paidPlans,
      breakevenSubscribers: paidCreator.grossMarginEur > 0 ? Math.ceil(COSTS.fixedMonthlyEur / paidCreator.grossMarginEur) : null,
      breakevenWithMix: paidBlended > 0 ? Math.ceil(COSTS.fixedMonthlyEur / paidBlended) : null,
    },
    assumptions: {
      usdToEur: COSTS.usdEur,
      videoPerSecondUsd: COSTS.videoPerSecondUsd,
      fixedMonthlyEur: COSTS.fixedMonthlyEur,
      consumption: '100 % du quota consommé chaque mois (hypothèse pessimiste)',
      note: mode === 'free'
        ? 'Mode gratuit : coût variable nul mais quotas anonymes → non commercialisable.'
        : 'Coûts fournisseurs estimés. Remplace-les par tes factures réelles.',
    },
    plans,
    fixedMonthlyEur: COSTS.fixedMonthlyEur,
    breakevenSubscribers: breakeven,
    breakevenWithMix: breakevenBlended,
    verdict: plans.filter((p) => p.viable === false).map((p) => `Le plan ${p.name} perd de l'argent à quota plein.`),
  };
}
