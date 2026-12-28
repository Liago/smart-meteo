import { expect, test, type Page } from '@playwright/test';
import { BRIEFING, dashboardReady, mockApi, openSection, seedHomeLocation } from './fixtures/api';

/**
 * Le funzioni di Claude viste da ospite. La chat con l'accesso è nei test
 * Jest: la sessione Supabase non si può fingere negli E2E (vedi `auth.spec`).
 */

const SCHEDA = 'La giornata raccontata da Claude';

const ALLERTA = {
	id: 'allerta-1',
	severity: 'moderate',
	event: 'Vento forte',
	headline: 'Allerta gialla per vento',
	description: 'Bollettino ufficiale: raffiche fino a 70 km/h.',
	effectiveTime: new Date(Date.now() - 3_600_000).toISOString(),
	expireTime: new Date(Date.now() + 36_000_000).toISOString(),
};

async function apri(page: Page, options: Parameters<typeof mockApi>[1]) {
	await seedHomeLocation(page);
	await mockApi(page, options);
	await page.goto('/');
	await dashboardReady(page);
}

test('senza chiave sul backend non compare nulla di Claude', async ({ page }) => {
	await apri(page, {});

	await expect(page.getByRole('region', { name: 'Racconto della giornata' })).toBeVisible();
	await expect(page.getByText(/Claude/)).toHaveCount(0);
});

test('il racconto della giornata apre le prossime 48 ore', async ({ page }) => {
	await apri(page, { briefing: BRIEFING });

	const scheda = page.getByRole('region', { name: SCHEDA });
	await expect(scheda.getByText('Pioggia nel pomeriggio')).toBeVisible();
	// Una giornata sola, non due raccontate in modi diversi.
	await expect(page.getByRole('region', { name: 'Racconto della giornata' })).toHaveCount(0);

	await scheda.getByRole('button', { name: 'Prossime 48 ore' }).click();
	const foglio = page.getByRole('dialog', { name: 'Prossime 48 ore' });
	await expect(foglio.getByText('Fiducia media')).toBeVisible();
	await expect(foglio.getByText('La pioggia è in bilico.')).toBeVisible();
	await expect(foglio.getByText('17° / 21° · pioggia 80% · raffiche 55 km/h')).toBeVisible();
	await expect(foglio.getByText(/Media 1991-2020/)).toBeVisible();
});

test('se il racconto non arriva restano le domande e il racconto a fasce', async ({ page }) => {
	await apri(page, { briefing: null });

	await expect(page.getByRole('region', { name: SCHEDA }).getByRole('button', { name: 'Chiedi a Claude' })).toBeVisible();
	await expect(page.getByRole('region', { name: 'Racconto della giornata' })).toBeVisible();
});

test('la spiegazione dell’allerta sta sopra il bollettino, che resta', async ({ page }) => {
	await apri(page, { briefing: BRIEFING, alerts: [ALLERTA] });

	await page.getByRole('button', { name: 'Espandi' }).click();
	await expect(page.getByText('Evita i moli.')).toBeVisible();
	await expect(page.getByText('Bollettino ufficiale: raffiche fino a 70 km/h.')).toBeVisible();
});

test('la sezione Fonti spiega dove le fonti divergono', async ({ page }) => {
	await apri(page, { briefing: BRIEFING });

	await openSection(page, 'Fonti');
	await expect(page.getByText(/divergono sull’ora della pioggia/)).toBeVisible();
});

test('da ospite le domande chiedono l’accesso', async ({ page }) => {
	await apri(page, { briefing: BRIEFING });

	await page.getByRole('button', { name: 'Chiedi a Claude' }).click();
	const foglio = page.getByRole('dialog', { name: 'Chiedi a Claude' });
	await expect(foglio.getByRole('link', { name: 'Accedi' })).toHaveAttribute('href', '/login');
	await expect(foglio.getByRole('textbox')).toHaveCount(0);
});
