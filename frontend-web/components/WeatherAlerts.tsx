'use client';

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { AlertTriangle, ChevronDown, ChevronUp, X, Shield } from 'lucide-react';
import type { BriefingAlert, WeatherAlert } from '@/lib/types';

interface WeatherAlertsProps {
	alerts: WeatherAlert[];
	/** Le spiegazioni di Claude, abbinate per id. */
	explanations?: BriefingAlert[];
}

// Stessa gerarchia cromatica delle System Colors iOS per la severity:
// rosso (critico) → arancione → giallo → blu (informativo). I token si
// adattano da soli alla dark mode, quindi qui non ci sono più hex fissi.
function getSeverityStyles(severity: string) {
	switch (severity) {
		case 'extreme':
			return { bg: 'var(--color-duet-red-bg)', border: 'var(--color-duet-red-border)', icon: 'var(--color-duet-red-ink)', text: 'var(--color-duet-ink)', badge: 'var(--color-duet-red)', badgeInk: '#ffffff' };
		case 'severe':
			return { bg: 'var(--color-duet-orange-bg)', border: 'var(--color-duet-orange-border)', icon: 'var(--color-duet-orange-ink)', text: 'var(--color-duet-ink)', badge: 'var(--color-duet-orange)', badgeInk: '#ffffff' };
		case 'moderate':
			// Il badge giallo resta sempre saturo (non segue il tema): il testo
			// bianco perderebbe troppo contrasto sopra un giallo chiaro.
			return { bg: 'var(--color-duet-amber-bg)', border: 'var(--color-duet-amber-border)', icon: 'var(--color-duet-amber-strong)', text: 'var(--color-duet-ink)', badge: 'var(--color-duet-amber-badge)', badgeInk: 'var(--color-duet-amber-badge-ink)' };
		case 'minor':
		default:
			return { bg: 'var(--color-duet-accent-soft)', border: 'var(--color-duet-accent-border)', icon: 'var(--color-duet-accent)', text: 'var(--color-duet-ink)', badge: 'var(--color-duet-accent)', badgeInk: '#ffffff' };
	}
}

function getSeverityLabel(severity: string): string {
	switch (severity) {
		case 'extreme': return 'Estrema';
		case 'severe': return 'Severa';
		case 'moderate': return 'Moderata';
		case 'minor': return 'Lieve';
		default: return severity;
	}
}

function formatAlertTime(isoString: string): string {
	try {
		return new Date(isoString).toLocaleString('it-IT', {
			day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'
		});
	} catch {
		return isoString;
	}
}

export default function WeatherAlerts({ alerts, explanations }: WeatherAlertsProps) {
	const [dismissed, setDismissed] = useState<Set<string>>(new Set());
	const [expandedId, setExpandedId] = useState<string | null>(null);

	const visibleAlerts = alerts.filter(a => !dismissed.has(a.id));
	if (visibleAlerts.length === 0) return null;

	// Ordina per severity (extreme prima)
	const severityOrder: Record<string, number> = { extreme: 0, severe: 1, moderate: 2, minor: 3 };
	const sorted = [...visibleAlerts].sort(
		(a, b) => (severityOrder[a.severity] ?? 4) - (severityOrder[b.severity] ?? 4)
	);

	return (
		<div className="space-y-2">
			<AnimatePresence>
				{sorted.map(alert => {
					const styles = getSeverityStyles(alert.severity);
					const isExpanded = expandedId === alert.id;
					const explained = explanations?.find(e => e.id === alert.id);

					return (
						<motion.div
							key={alert.id}
							initial={{ opacity: 0, y: -10 }}
							animate={{ opacity: 1, y: 0 }}
							exit={{ opacity: 0, height: 0, marginBottom: 0 }}
							className="border rounded-[18px] overflow-hidden"
							style={{ background: styles.bg, borderColor: styles.border }}
						>
							<div className="flex items-start gap-3 p-4">
								<AlertTriangle className="w-5 h-5 mt-0.5 flex-shrink-0" style={{ color: styles.icon }} />

								<div className="flex-1 min-w-0">
									<div className="flex items-center gap-2 flex-wrap">
										<span
											className="text-[11px] px-2.5 py-0.5 rounded-full font-bold uppercase tracking-wide"
											style={{ background: styles.badge, color: styles.badgeInk }}
										>
											{getSeverityLabel(alert.severity)}
										</span>
										{alert.event && (
											<span className="text-sm font-bold" style={{ color: styles.text }}>{alert.event}</span>
										)}
										{alert.providerSource && (
											<span className="text-xs" style={{ color: styles.icon }}>{alert.providerSource}</span>
										)}
									</div>

									<p className="text-sm mt-1 line-clamp-2" style={{ color: styles.text }}>
										{alert.headline || alert.description.slice(0, 150)}
									</p>

									<div className="flex items-center gap-3 mt-1 text-xs" style={{ color: styles.icon }}>
										{alert.areaName && <span>{alert.areaName}</span>}
										<span>{formatAlertTime(alert.effectiveTime)} — {formatAlertTime(alert.expireTime)}</span>
									</div>

									{/* Expanded details */}
									<AnimatePresence>
										{isExpanded && (
											<motion.div
												initial={{ opacity: 0, height: 0 }}
												animate={{ opacity: 1, height: 'auto' }}
												exit={{ opacity: 0, height: 0 }}
												className="mt-2 text-sm leading-relaxed"
												style={{ color: styles.text }}
											>
												{/* Sopra il bollettino, mai al suo posto */}
												{explained && (
													<div className="mb-3 flex flex-col gap-1">
														<p className="m-0">{explained.explanation}</p>
														<p className="m-0 font-semibold">{explained.advice}</p>
														<p className="m-0 text-xs" style={{ color: 'var(--color-duet-muted)' }}>
															In parole semplici, da Claude. Vale il bollettino ufficiale qui sotto.
														</p>
													</div>
												)}
												{alert.description}
											</motion.div>
										)}
									</AnimatePresence>
								</div>

								<div className="flex items-center gap-1 flex-shrink-0">
									<button
										onClick={() => setExpandedId(isExpanded ? null : alert.id)}
										className="dt-icon-btn flex h-9 w-9 items-center justify-center rounded-lg transition-colors"
										style={{ color: styles.icon }}
										aria-label={isExpanded ? 'Comprimi' : 'Espandi'}
									>
										{isExpanded ? (
											<ChevronUp className="w-4 h-4" />
										) : (
											<ChevronDown className="w-4 h-4" />
										)}
									</button>
									<button
										onClick={() => setDismissed(prev => new Set([...prev, alert.id]))}
										className="dt-icon-btn flex h-9 w-9 items-center justify-center rounded-lg transition-colors"
										style={{ color: styles.icon }}
										aria-label="Nascondi allerta"
									>
										<X className="w-4 h-4" />
									</button>
								</div>
							</div>
						</motion.div>
					);
				})}
			</AnimatePresence>
		</div>
	);
}

/**
 * Badge compatto per l'header che mostra il conteggio allerte attive.
 *
 * Con `onClick` diventa l'interruttore dell'elenco completo: `expanded` ne
 * dichiara lo stato agli screen reader, che altrimenti sentirebbero solo un
 * numero.
 */
export function AlertBadge({ count, onClick, expanded }: { count: number; onClick?: () => void; expanded?: boolean }) {
	if (count === 0) return null;

	return (
		<button
			type="button"
			onClick={onClick}
			aria-expanded={onClick ? !!expanded : undefined}
			aria-controls={onClick ? 'dashboard-alerts' : undefined}
			aria-label={`${count} ${count === 1 ? 'allerta attiva' : 'allerte attive'}`}
			title={expanded ? 'Nascondi le allerte' : 'Mostra le allerte'}
			className="relative inline-flex h-[30px] items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold transition-all hover:brightness-125 active:scale-95"
			style={{
				background: expanded ? 'rgba(250, 204, 21, 0.22)' : 'var(--color-duet-amber-bg)',
				color: 'var(--color-duet-amber-strong)',
				border: '1px solid var(--color-duet-amber-border)',
			}}
		>
			<Shield className="w-3.5 h-3.5" />
			{count}
		</button>
	);
}
