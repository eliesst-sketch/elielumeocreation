/**
 * Envoi d'e-mails — Resend si RESEND_API_KEY, sinon mode mock :
 * le contenu est affiché dans la console ET écrit dans data/mail.log
 * (pratique pour tester les liens de vérification en local).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA = path.join(__dirname, 'data');
fs.mkdirSync(DATA, { recursive: true });

const KEY = process.env.RESEND_API_KEY || '';
const FROM = process.env.MAIL_FROM || 'Elie Lumeo Creation <hello@elielumeocreation.com>';
export const MOCK = !KEY;

export async function sendMail({ to, subject, html, text }) {
  const entry = { at: new Date().toISOString(), to, subject, text, html };
  fs.appendFileSync(path.join(DATA, 'mail.log'), JSON.stringify(entry) + '\n');

  if (MOCK) {
    console.log('\n──── MAIL (mock) ────');
    console.log('À      :', to);
    console.log('Objet  :', subject);
    console.log(text.replace(/<[^>]+>/g, ''));
    console.log('─────────────────────\n');
    return { mock: true };
  }

  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${KEY}` },
    body: JSON.stringify({ from: FROM, to: [to], subject, html, text }),
  });
  if (!r.ok) throw new Error('mail_failed ' + r.status + ' ' + (await r.text()).slice(0, 160));
  return r.json();
}

/* ---------- gabarits ---------- */
const shell = (title, body, cta) => `
<div style="background:#07060d;padding:32px 16px;font-family:Inter,Arial,sans-serif;color:#e9e5ff">
  <div style="max-width:520px;margin:0 auto;background:#100d1a;border:1px solid rgba(255,255,255,.09);border-radius:18px;overflow:hidden">
    <div style="padding:22px 26px;border-bottom:1px solid rgba(255,255,255,.09);font-weight:700;font-size:16px;letter-spacing:-.02em">
      Elie Lumeo Creation
    </div>
    <div style="padding:28px 26px">
      <h1 style="margin:0 0 14px;font-size:22px;line-height:1.25;letter-spacing:-.03em">${title}</h1>
      <div style="font-size:14px;line-height:1.65;color:#a8a2c0">${body}</div>
      <div style="margin:26px 0 8px">
        <a href="${cta.url}" style="display:inline-block;background:#7c5cff;color:#fff;text-decoration:none;padding:13px 22px;border-radius:11px;font-weight:650;font-size:14px">${cta.label}</a>
      </div>
      <p style="font-size:11.5px;color:#6f6a86;margin:18px 0 0;line-height:1.6">
        Lien valable 24 h. Si tu n'es pas à l'origine de cette demande, ignore simplement cet e-mail.
      </p>
    </div>
  </div>
  <p style="max-width:520px;margin:16px auto 0;font-size:10.5px;color:#5c5772;text-align:center">
    © 2026 Elie Lumeo Creation SAS — démonstration, aucun paiement réel.
  </p>
</div>`;

export const templates = {
  verify: (name, url) => ({
    subject: 'Confirme ton adresse e-mail — Elie Lumeo Creation',
    html: shell(
      `Bienvenue ${name || ''} 👋`,
      `Confirme ton adresse pour activer tes <b style="color:#e9e5ff">3 vidéos offertes</b> et sécuriser ton compte.`,
      { url, label: 'Confirmer mon e-mail' }
    ),
    text: `Bienvenue ! Confirme ton adresse : ${url}`,
  }),

  reset: (name, url) => ({
    subject: 'Réinitialise ton mot de passe — Elie Lumeo Creation',
    html: shell(
      'Mot de passe oublié ?',
      `Bonjour ${name || ''},<br>Clique sur le bouton pour choisir un nouveau mot de passe.`,
      { url, label: 'Choisir un nouveau mot de passe' }
    ),
    text: `Réinitialise ton mot de passe : ${url}`,
  }),

  /* Prélèvement refusé : c'est l'e-mail qui sauve l'abonnement. Sans lui, le
     client perd l'accès sans comprendre pourquoi et ne revient pas. */
  paymentFailed: (name, attempt) => ({
    subject: 'Ton paiement n\'a pas abouti — action requise',
    html: shell(
      'Paiement refusé par ta banque',
      `Bonjour ${name || ''},<br><br>
       Le prélèvement de ton abonnement Elie Lumeo Creation vient d'échouer
       (tentative ${attempt || 1}). Ta banque a refusé la carte : le plus souvent
       une carte expirée, un plafond atteint ou une opposition.<br><br>
       Tes crédits restent disponibles. Pour éviter l'interruption de ton accès,
       mets à jour ta carte depuis ton espace — cela prend une minute.`,
      { url: `${process.env.PUBLIC_URL || 'https://elielumeocreation.com'}/app.html#abonnement`, label: 'Mettre à jour ma carte' }
    ),
    text: `Le prélèvement de ton abonnement a échoué (tentative ${attempt || 1}). Mets à jour ta carte : ${process.env.PUBLIC_URL || 'https://elielumeocreation.com'}/app.html#abonnement`,
  }),
};
