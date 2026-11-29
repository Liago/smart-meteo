'use client';

interface SwitchProps {
	checked: boolean;
	onChange: () => void;
	/** Nome accessibile: dice cosa si accende, non solo «interruttore». */
	label: string;
	disabled?: boolean;
}

/**
 * Interruttore con la semantica vera (`role="switch"` + `aria-checked`): uno
 * screen reader dice «attivo» o «disattivo», non solo «pulsante».
 */
export default function Switch({ checked, onChange, label, disabled }: SwitchProps) {
	return (
		<button
			type="button"
			role="switch"
			aria-checked={checked}
			aria-label={label}
			onClick={onChange}
			disabled={disabled}
			className="relative inline-flex h-[31px] w-[51px] shrink-0 items-center rounded-full transition-colors duration-200 disabled:opacity-50"
			style={{ background: checked ? 'var(--color-duet-green)' : 'var(--color-duet-dry)' }}
		>
			<span
				className="inline-block h-[27px] w-[27px] rounded-full bg-white transition-transform duration-200"
				style={{ transform: `translateX(${checked ? 22 : 2}px)`, boxShadow: '0 2px 4px rgba(0,0,0,0.2)' }}
			/>
		</button>
	);
}
