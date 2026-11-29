'use client';

import { useEffect, useId, useState } from 'react';
import type { AstronomyData } from '@/lib/types';
import { dayLength, formatMoonTime, isWaxing, litPath, sunProgress } from '@/lib/astro';

interface SunMoonCardProps {
	astronomy?: AstronomyData;
}

const formatTime = (iso?: string) =>
	iso ? new Date(iso).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }) : '--:--';

/**
 * Sole e luna nella stessa scheda, come su iOS.
 *
 * Il sole è un arco con la posizione di adesso: dice a colpo d'occhio quanta
 * luce resta, cosa che due orari affiancati costringono a calcolare. La luna
 * è disegnata dalla sua illuminazione, non da un'icona fissa: una falce al 12%
 * e una gibbosa al 68% sono due notti diverse per chi esce a guardare il cielo.
 *
 * Vento e pressione, che stavano nella vecchia scheda «Sole & Vento», ora
 * hanno i loro riquadri fra le condizioni attuali: due posti per lo stesso
 * numero fanno dubitare di entrambi.
 */
export default function SunMoonCard({ astronomy }: SunMoonCardProps) {
	const gradientId = `moonlit-${useId().replace(/:/g, '')}`;
	// L'ora è stato e non una lettura nel render: avanza ogni minuto, così il
	// sole si muove sull'arco anche a pagina aperta.
	const [now, setNow] = useState(() => Date.now());
	useEffect(() => {
		const id = setInterval(() => setNow(Date.now()), 60_000);
		return () => clearInterval(id);
	}, []);

	if (!astronomy) return null;

	const progress = sunProgress(astronomy.sunrise, astronomy.sunset, now);
	const length = dayLength(astronomy.sunrise, astronomy.sunset);

	// Semiellisse da (20,90) a (300,90): x = 160 - 140·cos(πp), y = 90 - 70·sin(πp)
	const p = progress ?? 0;
	const sunX = 160 - 140 * Math.cos(Math.PI * p);
	const sunY = 90 - 70 * Math.sin(Math.PI * p);
	const minutesLeft = progress != null && progress > 0 && progress < 1
		? Math.round((new Date(astronomy.sunset).getTime() - now) / 60_000)
		: null;
	const sunLabel =
		progress == null
			? 'Orari del sole'
			: progress <= 0
				? 'Il sole non è ancora sorto'
				: progress >= 1
					? 'Il sole è già tramontato'
					: `Il sole è al ${Math.round(progress * 100)}% del suo percorso, tramonta fra ${minutesLeft} minuti`;

	const moonrise = formatMoonTime(astronomy.moonrise);
	const moonset = formatMoonTime(astronomy.moonset);
	const illumination = astronomy.moon_illumination ?? null;
	const hasMoon = moonrise != null || moonset != null || illumination != null;
	const waxing = isWaxing(astronomy.moon_phase);

	return (
		<section className="glass flex flex-col gap-4 p-5" aria-labelledby="h-sole-luna">
			<h2 id="h-sole-luna" className="card-label m-0">Sole e luna</h2>
			<div className={`grid grid-cols-1 gap-6 ${hasMoon ? 'sm:grid-cols-2' : ''}`}>
				<div className="flex min-w-0 flex-col gap-2">
					<svg width="100%" height="96" viewBox="0 0 320 96" role="img" aria-label={sunLabel}>
						<path d="M20 90 A140 70 0 0 1 300 90" fill="none" stroke="var(--color-duet-dry)" strokeWidth="2" strokeDasharray="3 5" strokeLinecap="round" />
						{p > 0 && (
							<path
								d={`M20 90 A140 70 0 0 1 ${sunX.toFixed(1)} ${sunY.toFixed(1)}`}
								fill="none"
								stroke="var(--color-duet-sun)"
								strokeWidth="3"
								strokeLinecap="round"
							/>
						)}
						<path d="M8 90h304" stroke="var(--color-duet-border-strong)" strokeWidth="1" />
						<circle cx={sunX} cy={sunY} r="8" fill="var(--color-duet-sun)" />
					</svg>
					<div className="flex justify-between text-sm" style={{ color: 'var(--color-duet-muted)' }}>
						<span>
							Alba <strong className="text-lg font-semibold" style={{ color: 'var(--color-duet-ink)' }}>{formatTime(astronomy.sunrise)}</strong>
						</span>
						<span>
							Tramonto <strong className="text-lg font-semibold" style={{ color: 'var(--color-duet-ink)' }}>{formatTime(astronomy.sunset)}</strong>
						</span>
					</div>
					{length && <span className="text-[13px]" style={{ color: 'var(--color-duet-muted)' }}>{length} di luce</span>}
				</div>

				{hasMoon && (
					<>
						<div className="flex min-w-0 flex-col gap-2.5 sm:border-l sm:pl-6" style={{ borderColor: 'var(--color-duet-border)' }}>
							<span className="flex items-center gap-2.5 text-[17px] font-semibold">
								<svg width="36" height="36" viewBox="0 0 24 24" aria-hidden="true">
									<defs>
										<radialGradient id={gradientId} cx="40%" cy="35%" r="75%">
											<stop offset="0%" stopColor="#f8fafc" />
											<stop offset="100%" stopColor="#b8bccb" />
										</radialGradient>
									</defs>
									<circle cx="12" cy="12" r="9" fill="var(--color-duet-dry)" />
									{illumination != null && illumination > 0 && (
										<path
											d={litPath(illumination / 100, 12, 12, 9)}
											fill={`url(#${gradientId})`}
											stroke="rgba(60,60,67,0.18)"
											strokeWidth="0.5"
											transform={waxing ? undefined : 'translate(24 0) scale(-1 1)'}
										/>
									)}
								</svg>
								{astronomy.moon_phase || 'Luna'}
							</span>
							<div className="flex justify-between text-[15px]">
								<span style={{ color: 'var(--color-duet-muted)' }}>Sorge</span>
								<strong className="font-semibold">{moonrise ?? '--:--'}</strong>
							</div>
							<div className="flex justify-between text-[15px]">
								<span style={{ color: 'var(--color-duet-muted)' }}>Tramonta</span>
								<strong className="font-semibold">{moonset ?? '--:--'}</strong>
							</div>
							{illumination != null && (
								<span className="text-[13px]" style={{ color: 'var(--color-duet-muted)' }}>
									Illuminata al {Math.round(illumination)}%
								</span>
							)}
						</div>
					</>
				)}
			</div>
		</section>
	);
}
