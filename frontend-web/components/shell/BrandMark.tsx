/**
 * Il marchio: tre dischi caldi sovrapposti, come più fonti che convergono nel
 * nucleo di un sole, su un quadrato blu. È l'icona dell'app iOS ridotta
 * all'osso, così le due piattaforme si riconoscono come lo stesso prodotto.
 */
export default function BrandMark({ size = 32 }: { size?: number }) {
	return (
		<svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" className="shrink-0">
			<rect width="32" height="32" rx="8" fill="#0A6CDF" />
			<circle cx="13" cy="17" r="6.5" fill="#FF8A3D" fillOpacity="0.95" />
			<circle cx="19" cy="17" r="6.5" fill="#FFB340" fillOpacity="0.9" />
			<circle cx="16" cy="12.5" r="6.5" fill="#FFD37A" fillOpacity="0.85" />
		</svg>
	);
}
