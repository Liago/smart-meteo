import type { Metadata, Viewport } from 'next';
import './globals.css';
import { THEME_BOOT_SCRIPT } from '@/lib/theme-boot';

export const metadata: Metadata = {
	title: 'Smart Meteo - Previsioni Aggregate Intelligenti',
	description:
		'Previsioni meteo aggregate da più fonti e modelli, pesate sulla loro accuratezza verificata.',
	keywords: ['meteo', 'previsioni', 'weather', 'forecast', 'aggregato', 'smart'],
	openGraph: {
		title: 'Smart Meteo',
		description: 'Previsioni meteo aggregate da più fonti per la massima precisione',
		type: 'website',
		locale: 'it_IT',
	},
	twitter: {
		card: 'summary_large_image',
		title: 'Smart Meteo',
		description: 'Previsioni meteo aggregate da più fonti per la massima precisione',
	},
};

export const viewport: Viewport = {
	width: 'device-width',
	initialScale: 1,
	// La barra di stato continua il fondo pagina, chiaro o scuro.
	themeColor: [
		{ media: '(prefers-color-scheme: light)', color: '#f2f2f7' },
		{ media: '(prefers-color-scheme: dark)', color: '#0e0f12' },
	],
	colorScheme: 'light dark',
};

export default function RootLayout({
	children,
}: Readonly<{
	children: React.ReactNode;
}>) {
	return (
		// `suppressHydrationWarning`: lo script qui sotto scrive `data-theme`
		// prima che React arrivi, e quell'attributo non c'è nel render del server.
		<html lang="it" suppressHydrationWarning>
			<head>
				<link rel="manifest" href="/manifest.json" />
				<script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
			</head>
			{/*
			  Nessun font Google: lo stack di sistema definito in globals.css
			  risolve a San Francisco sui dispositivi Apple, come l'app iOS,
			  senza il costo di un web font scaricato.
			*/}
			<body className="antialiased font-sans">
				{children}
			</body>
		</html>
	);
}
