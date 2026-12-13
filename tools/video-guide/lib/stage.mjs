// Gestes lisibles à l'écran : frappe lente, halo avant chaque clic, légendes traduites.
// Tout passe par cette classe pour que les trois scénarios aient le même rythme.
const BASE = process.env['EVG_APP'] ?? 'http://localhost:4200';

export class Stage {
  /** @param {import('playwright-core').Page} page */
  constructor(page, { lang, captions, badge }) {
    this.page = page;
    this.lang = lang;
    this.captions = captions ?? {};
    this.badgeText = badge ?? '';
  }

  /** Texte d'une légende déclarée par l'étape, dans la langue courante. */
  text(key) {
    const entry = this.captions[key];
    if (!entry) throw new Error(`Légende inconnue : ${key}`);
    const value = entry[this.lang];
    if (!value) throw new Error(`Légende ${key} absente en ${this.lang}`);
    return value;
  }

  /** Affiche une légende et laisse le temps de la lire (≈ la longueur du texte). */
  async say(key, { hold = null } = {}) {
    const value = this.text(key);
    await this.page.evaluate((text) => window.__evgSay(text), value);
    await this.beat(hold ?? Math.min(3900, 780 + value.length * 31));
  }

  /** Légende ponctuelle, écrite sur place plutôt que déclarée par l'étape. */
  async note(fr, en, { hold = null } = {}) {
    const value = this.lang === 'fr' ? fr : en;
    await this.page.evaluate((text) => window.__evgSay(text), value);
    await this.beat(hold ?? Math.min(3900, 780 + value.length * 31));
  }

  async hush() {
    await this.page.evaluate(() => window.__evgSay(''));
  }

  async beat(ms = 600) {
    await this.page.waitForTimeout(ms);
  }

  /** Ouvre une adresse de l'application et attend qu'elle soit peinte. */
  async go(route, { settle = 1100 } = {}) {
    await this.page.goto(`${BASE}${route}`, { waitUntil: 'domcontentloaded' });
    await this.page.waitForLoadState('networkidle').catch(() => undefined);
    await this.page.evaluate((text) => window.__evgBadge(text), this.badgeText);
    await this.beat(settle);
  }

  locator(target) {
    return typeof target === 'string' ? this.page.locator(target) : target;
  }

  /** Entoure l'élément visé, puis clique : on voit où la souris va avant qu'elle n'agisse. */
  async click(target, { hold = 320, after = 500, halo = true } = {}) {
    const locator = this.locator(target).first();
    await locator.scrollIntoViewIfNeeded();
    await this.beat(170);
    if (halo) {
      const box = await locator.boundingBox();
      if (box) {
        await this.page.evaluate((rect) => window.__evgHalo(rect), box);
        await this.beat(hold);
      }
    }
    await locator.click();
    await this.page.evaluate(() => window.__evgHalo(null));
    await this.beat(after);
  }

  /** Frappe caractère par caractère : le remplissage se lit à l'écran. */
  async type(target, value, { delay = 45, after = 320 } = {}) {
    const locator = this.locator(target).first();
    await locator.scrollIntoViewIfNeeded();
    const box = await locator.boundingBox();
    if (box) await this.page.evaluate((rect) => window.__evgHalo(rect), box);
    await locator.click();
    await locator.pressSequentially(String(value), { delay });
    await this.page.evaluate(() => window.__evgHalo(null));
    await this.beat(after);
  }

  /**
   * Pastille de suggestion, désignée par le libellé du groupe et le nom exact.
   * Le nom doit être exact : « Ouest » ne doit pas attraper « Nord-Ouest ».
   */
  chip(groupLabel, name) {
    return this.page.locator(`div[aria-label="${groupLabel}"]`).getByRole('button', { name, exact: true });
  }

  /** Champ Ionic : l'`input` natif vit dans le shadow DOM, que Playwright traverse. */
  field(name) {
    return this.page.locator(`ion-input[formControlName="${name}"] input, input[formControlName="${name}"]`);
  }

  area(name) {
    return this.page.locator(`ion-textarea[formControlName="${name}"] textarea, textarea[formControlName="${name}"]`);
  }

  /** Choisit une option dans un `ion-select` : ouvre l'alerte, coche, valide. */
  async select(name, optionLabel) {
    const host = this.page.locator(`ion-select[formControlName="${name}"]`).first();
    await this.click(host);
    const alert = this.page.locator('ion-alert, ion-popover').first();
    await alert.waitFor({ state: 'visible', timeout: 5000 });
    await this.beat(380);
    const option = await exactFirst(alert, optionLabel);
    await option.scrollIntoViewIfNeeded();
    await option.click();
    await this.beat(320);
    const confirm = alert.locator('button', { hasText: /^(OK|Valider|Confirmer)$/i }).first();
    if (await confirm.count()) await confirm.click();
    await alert.waitFor({ state: 'hidden', timeout: 5000 }).catch(() => undefined);
    await this.beat(520);
  }

  /** Amène un titre de section au centre de l'écran, sans clic. */
  async reveal(target, { after = 700 } = {}) {
    const locator = this.locator(target).first();
    await locator.scrollIntoViewIfNeeded();
    await this.beat(after);
  }

  async highlight(target, { hold = 1200 } = {}) {
    const locator = this.locator(target).first();
    await locator.scrollIntoViewIfNeeded();
    const box = await locator.boundingBox();
    if (!box) return;
    await this.page.evaluate((rect) => window.__evgHalo(rect), box);
    await this.beat(hold);
    await this.page.evaluate(() => window.__evgHalo(null));
  }
}

/**
 * Option d'une liste Ionic, par son libellé exact de préférence.
 * Sans cette exigence, « Ouest » choisit « Nord-Ouest » : le premier nom qui contient l'autre gagne.
 */
export async function exactFirst(container, label) {
  const exact = container.getByText(label, { exact: true });
  if (await exact.count()) return exact.first();
  return container.getByText(label, { exact: false }).first();
}
