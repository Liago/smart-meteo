/** Codice meteo WMO in italiano. */
export function wmoText(code: number | null | undefined): string | null {
	if (typeof code !== 'number') return null;
	if (code === 0) return 'sereno';
	if (code <= 2) return 'poco nuvoloso';
	if (code === 3) return 'coperto';
	if (code === 45 || code === 48) return 'nebbia';
	if (code >= 51 && code <= 57) return 'pioviggine';
	if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return 'pioggia';
	if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'neve';
	if (code >= 95) return 'temporale';
	return null;
}
