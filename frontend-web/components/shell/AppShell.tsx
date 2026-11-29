'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import { PRIMARY_TABS, type TabDescriptor, type TabId } from '@/lib/dashboard';
import AuthButton from '@/components/AuthButton';
import AppVersion from '@/components/AppVersion';
import BrandMark from './BrandMark';
import ThemePicker from './ThemePicker';
import { TAB_ICONS, tabHref } from './navigation';

interface AppShellProps {
	tabs: TabDescriptor[];
	/** Sezione aperta; null quando la pagina non è una sezione (nessuna voce accesa). */
	active: TabId | null;
	/**
	 * Presente sulla dashboard: cambiare sezione è un cambio di ancora, non una
	 * navigazione. Assente sulle altre pagine, dove le voci tornano a `/`.
	 */
	onSelect?: (id: TabId) => void;
	children: ReactNode;
}

/**
 * Il guscio dell'app, uguale su tutte le pagine.
 *
 * Su desktop una barra laterale con le quattro sezioni principali e, sotto,
 * Fonti, account e «Aspetto»; su telefono le quattro sezioni scendono in una
 * barra dei tab in basso, a portata di pollice, come nell'app iOS. È la stessa
 * struttura dell'app — Oggi, Settimana, Per te, Località — così chi usa
 * entrambe non deve imparare due mappe.
 *
 * Le voci sono link, non linguette: portano a un posto (e si aprono in una
 * nuova scheda col tasto centrale), e la voce accesa lo dichiara con
 * `aria-current="page"`.
 */
export default function AppShell({ tabs, active, onSelect, children }: AppShellProps) {
	const onDashboard = onSelect != null;
	const primary = PRIMARY_TABS.map((id) => tabs.find((t) => t.id === id)).filter(
		(t): t is TabDescriptor => t != null
	);
	const secondary = tabs.filter((t) => !PRIMARY_TABS.includes(t.id));

	const go = (id: TabId) => (event: React.MouseEvent<HTMLAnchorElement>) => {
		if (!onSelect) return;
		event.preventDefault();
		onSelect(id);
		window.scrollTo({ top: 0 });
	};

	const item = (tab: TabDescriptor) => {
		const Icon = TAB_ICONS[tab.id];
		const current = tab.id === active;
		return (
			<li key={tab.id}>
				<a
					href={tabHref(tab.id, onDashboard)}
					onClick={go(tab.id)}
					aria-current={current ? 'page' : undefined}
					className="nav-item flex min-h-11 items-center gap-3 rounded-xl px-3 text-[15px] no-underline"
					style={{ color: current ? undefined : 'var(--color-duet-ink)', fontWeight: current ? 600 : 500 }}
				>
					<Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
					<span className="flex-1">{tab.label}</span>
					{tab.count != null && (
						<span
							className="min-w-[22px] rounded-full px-[7px] py-0.5 text-center text-xs font-semibold"
							style={{ background: 'var(--color-duet-border)', color: 'var(--color-duet-muted)' }}
						>
							<span className="sr-only">: </span>
							{tab.count}
						</span>
					)}
				</a>
			</li>
		);
	};

	return (
		<div className="min-h-screen lg:flex">
			<aside
				className="hidden lg:block lg:w-[264px] lg:shrink-0"
				style={{ background: 'var(--color-duet-sidebar)', borderRight: '1px solid var(--color-duet-border)' }}
			>
				<nav
					aria-label="Navigazione principale"
					className="sticky top-0 flex max-h-screen min-h-screen flex-col gap-7 overflow-y-auto px-4 py-6"
				>
					<Link href={onDashboard ? '#oggi' : '/'} onClick={onDashboard ? go('oggi') : undefined} className="flex items-center gap-2.5 px-2 no-underline" style={{ color: 'var(--color-duet-ink)' }}>
						<BrandMark />
						<span className="text-[17px] font-bold tracking-tight">Smart Meteo</span>
					</Link>

					<ul className="m-0 flex list-none flex-col gap-0.5 p-0">{primary.map(item)}</ul>

					<div className="mx-2 h-px" style={{ background: 'var(--color-duet-border)' }} />

					<div className="flex flex-col gap-0.5">
						{secondary.length > 0 && <ul className="m-0 flex list-none flex-col gap-0.5 p-0">{secondary.map(item)}</ul>}
						<AuthButton variant="sidebar" />
					</div>

					<div className="mt-auto flex flex-col gap-5 px-2">
						<ThemePicker />
						<span className="text-xs" style={{ color: 'var(--color-duet-muted)' }}>
							<AppVersion />
						</span>
					</div>
				</nav>
			</aside>

			<div className="min-w-0 flex-1 pb-[calc(84px+env(safe-area-inset-bottom))] lg:pb-0">{children}</div>

			<nav
				aria-label="Sezioni"
				className="fixed inset-x-0 bottom-0 z-20 lg:hidden"
				style={{
					background: 'var(--color-material-regular)',
					backdropFilter: 'blur(20px) saturate(160%)',
					WebkitBackdropFilter: 'blur(20px) saturate(160%)',
					borderTop: '0.5px solid var(--color-duet-border-strong)',
					paddingBottom: 'env(safe-area-inset-bottom)',
				}}
			>
				<ul className="m-0 mx-auto grid max-w-lg list-none gap-1 px-3 pb-1 pt-1.5" style={{ gridTemplateColumns: `repeat(${primary.length}, minmax(0, 1fr))` }}>
					{primary.map((tab) => {
						const Icon = TAB_ICONS[tab.id];
						const current = tab.id === active;
						return (
							<li key={tab.id}>
								<a
									href={tabHref(tab.id, onDashboard)}
									onClick={go(tab.id)}
									aria-current={current ? 'page' : undefined}
									className="flex min-h-[50px] flex-col items-center justify-center gap-[3px] text-[11px] no-underline"
									style={{
										color: current ? 'var(--color-duet-accent-ink)' : 'var(--color-duet-muted)',
										fontWeight: current ? 600 : 500,
									}}
								>
									<Icon className="h-6 w-6" aria-hidden="true" />
									{tab.label}
								</a>
							</li>
						);
					})}
				</ul>
			</nav>
		</div>
	);
}
