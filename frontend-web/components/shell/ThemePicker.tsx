'use client';

import { THEME_OPTIONS, useTheme } from '@/lib/theme';

/**
 * «Aspetto»: Sistema, Chiaro, Scuro.
 *
 * Il default segue iOS e macOS; la scelta esplicita serve a chi tiene il
 * sistema scuro ma vuole leggere il meteo in chiaro, o viceversa.
 */
export default function ThemePicker() {
	const [choice, setChoice] = useTheme();

	return (
		<fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
			<legend className="card-label mb-2 px-0 text-[12px]">Aspetto</legend>
			<div
				className="grid grid-cols-3 gap-0.5 rounded-[10px] p-[3px]"
				style={{ background: 'var(--color-duet-border)' }}
			>
				{THEME_OPTIONS.map((option) => {
					const active = option.id === choice;
					return (
						<button
							key={option.id}
							type="button"
							aria-pressed={active}
							onClick={() => setChoice(option.id)}
							className="min-h-8 rounded-lg text-[13px] transition-colors"
							style={{
								fontWeight: active ? 600 : 500,
								color: 'var(--color-duet-ink)',
								background: active ? 'var(--color-duet-surface)' : 'transparent',
								boxShadow: active ? 'var(--shadow-card)' : 'none',
							}}
						>
							{option.label}
						</button>
					);
				})}
			</div>
		</fieldset>
	);
}
