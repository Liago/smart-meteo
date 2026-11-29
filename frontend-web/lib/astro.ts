/**
 * Calcoli astronomici per la scheda «Sole e luna». Funzioni pure, con i loro
 * test in `__tests__/astro.test.ts`.
 */

/**
 * Orario di un evento lunare.
 *
 * Il backend passa i valori delle fonti senza riscriverli: WWO li manda in ISO
 * con offset, WeatherKit in UTC con `Z`, WeatherAPI come "07:42 PM" convertito a
 * 24h. Si prova quindi il parsing come data e si ricade sui caratteri della
 * stringa quando non è una data valida, invece di mostrare "Invalid Date".
 */
export function formatMoonTime(iso?: string): string | null {
	if (!iso) return null;
	const d = new Date(iso);
	if (!isNaN(d.getTime())) {
		return d.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
	}
	const match = iso.match(/(\d{1,2}):(\d{2})/);
	return match ? `${match[1]!.padStart(2, '0')}:${match[2]}` : null;
}

/**
 * Luna crescente o calante, dal nome della fase.
 *
 * Le fonti lo scrivono in italiano («Gibbosa Crescente») o in inglese
 * («Waxing Crescent»): basta riconoscere la metà del ciclo. Senza nome si
 * assume crescente — sbagliare il lato illuminato è un difetto estetico, non
 * un dato falso, perché la percentuale resta giusta.
 */
export function isWaxing(phase?: string): boolean {
	if (!phase) return true;
	const p = phase.toLowerCase();
	return !/calante|ultimo|waning|last|third/.test(p);
}

/**
 * Tracciato della parte illuminata di un disco di raggio `r` centrato in
 * (`cx`, `cy`), illuminato a destra (luna crescente nell'emisfero nord).
 *
 * Mezzo cerchio sul lato acceso più il terminatore, un'ellisse con semiasse
 * orizzontale |1 - 2k|·r: sotto il 50% il terminatore piega verso il lato
 * acceso (falce), sopra verso quello in ombra (gibbosa).
 */
export function litPath(fraction: number, cx: number, cy: number, r: number): string {
	const k = Math.max(0, Math.min(1, fraction));
	const rx = Math.abs(1 - 2 * k) * r;
	const sweep = k < 0.5 ? 0 : 1;
	return `M ${cx} ${cy - r} A ${r} ${r} 0 0 1 ${cx} ${cy + r} A ${rx} ${r} 0 0 ${sweep} ${cx} ${cy - r} Z`;
}

/**
 * Quanto del suo percorso ha fatto il sole, da 0 (alba) a 1 (tramonto).
 *
 * Prima dell'alba il sole aspetta all'inizio, dopo il tramonto sta alla fine:
 * a mezzanotte non è «all'alba». Null se gli orari mancano o non tornano.
 */
export function sunProgress(sunrise: string | undefined, sunset: string | undefined, now: number): number | null {
	if (!sunrise || !sunset) return null;
	const rise = new Date(sunrise).getTime();
	const set = new Date(sunset).getTime();
	if (isNaN(rise) || isNaN(set) || set <= rise) return null;
	if (now <= rise) return 0;
	if (now >= set) return 1;
	return (now - rise) / (set - rise);
}

/** Durata del giorno, «9 h 2 min». */
export function dayLength(sunrise: string | undefined, sunset: string | undefined): string | null {
	if (!sunrise || !sunset) return null;
	const ms = new Date(sunset).getTime() - new Date(sunrise).getTime();
	if (!(ms > 0)) return null;
	const minutes = Math.round(ms / 60_000);
	return `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}
