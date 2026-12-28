import Anthropic from '@anthropic-ai/sdk';
import { Router, type Request, type Response } from 'express';
import * as z from 'zod';
import { requireAuth } from '../middleware/auth';
import { QuotaUnavailableError, consumeQuota } from '../services/aiStore';
import { DailyLimitError, getBriefing } from '../services/briefing';
import { UnusableAnswerError, envLimit, isClaudeConfigured } from '../services/claude';
import { answerQuestion } from '../services/weatherChat';

/**
 * Claude: testi sulla previsione (pubblici, in cache) e domande aperte (solo
 * con accesso). Gli errori portano un `code` che l'app traduce, e mai il
 * messaggio originale, che può contenere dettagli dell'account.
 */
const router = Router();

export const MAX_QUESTION_CHARS = 500;
const MAX_TURNS = 11;

const latitude = z.number().min(-90).max(90);
const longitude = z.number().min(-180).max(180);
/** Una stringa vuota diventerebbe 0, che è un punto valido nel Golfo di Guinea. */
const queryNumber = z.string().trim().min(1).transform(Number);

const BriefingQuery = z.object({
	lat: queryNumber.pipe(latitude),
	lon: queryNumber.pipe(longitude),
});

const ChatBody = z.object({
	lat: latitude,
	lon: longitude,
	utcOffsetSeconds: z.number().int().min(-50_400).max(50_400).default(0),
	place: z.string().trim().max(80).nullish(),
	messages: z
		.array(z.object({ role: z.enum(['user', 'assistant']), text: z.string().trim().min(1).max(4000) }))
		.min(1)
		.max(MAX_TURNS)
		.refine(m => m[0]?.role === 'user' && m.at(-1)?.role === 'user', 'Serve una domanda')
		.refine(
			m => m.every(t => t.role === 'assistant' || t.text.length <= MAX_QUESTION_CHARS),
			'Domanda troppo lunga'
		),
});

function sendError(res: Response, err: unknown): void {
	const fail = (status: number, code: string, error: string) => {
		res.status(status).json({ code, error });
	};
	console.error('[AI]', err instanceof Error ? `${err.name}: ${err.message}` : err);

	if (err instanceof DailyLimitError) {
		return fail(429, 'daily_limit', 'Limite giornaliero raggiunto');
	}
	if (err instanceof QuotaUnavailableError) {
		return fail(503, 'unavailable', 'Servizio momentaneamente non disponibile');
	}
	if (err instanceof UnusableAnswerError) {
		return fail(502, 'no_answer', 'Nessuna risposta utilizzabile');
	}
	if (err instanceof Anthropic.AuthenticationError || err instanceof Anthropic.PermissionDeniedError) {
		return fail(503, 'not_configured', 'Claude non è configurato sul server');
	}
	if (err instanceof Anthropic.RateLimitError) {
		return fail(503, 'busy', 'Troppe richieste, riprova fra poco');
	}
	if (err instanceof Anthropic.APIUserAbortError || err instanceof Anthropic.APIConnectionTimeoutError) {
		return fail(504, 'timeout', 'La risposta ha richiesto troppo tempo');
	}
	fail(502, 'unavailable', 'Servizio momentaneamente non disponibile');
}

/** GET /api/ai/status — l'app nasconde ciò che non può funzionare. */
router.get('/status', (_req: Request, res: Response) => {
	res.json({ enabled: isClaudeConfigured() });
});

/** GET /api/ai/briefing?lat=&lon= */
router.get('/briefing', async (req: Request, res: Response) => {
	const query = BriefingQuery.safeParse(req.query);
	if (!query.success) {
		res.status(400).json({ code: 'bad_request', error: 'Parametri lat/lon mancanti o non validi' });
		return;
	}
	if (!isClaudeConfigured()) {
		res.status(503).json({ code: 'not_configured', error: 'Claude non è configurato sul server' });
		return;
	}
	try {
		// La cache vera è sul database e cambia con le allerte: una copia nel
		// telefono o nella CDN mostrerebbe un testo che le ignora.
		res.setHeader('Cache-Control', 'no-store');
		res.json(await getBriefing(query.data.lat, query.data.lon));
	} catch (err) {
		sendError(res, err);
	}
});

/** POST /api/ai/chat — { lat, lon, place, utcOffsetSeconds, messages: [{ role, text }] } */
router.post('/chat', requireAuth, async (req: Request, res: Response) => {
	const body = ChatBody.safeParse(req.body);
	if (!body.success) {
		res.status(400).json({ code: 'bad_request', error: body.error.issues[0]?.message ?? 'Richiesta non valida' });
		return;
	}
	if (!isClaudeConfigured()) {
		res.status(503).json({ code: 'not_configured', error: 'Claude non è configurato sul server' });
		return;
	}
	try {
		const userId = (req as any).user.id as string;
		const remaining = await consumeQuota(`chat:${userId}`, envLimit('AI_CHAT_USER_DAILY_LIMIT', 20));
		if (remaining === null) throw new DailyLimitError('limite personale delle domande raggiunto');
		// Il tetto complessivo regge anche se qualcuno crea molti account.
		const overall = await consumeQuota('chat', envLimit('AI_CHAT_DAILY_LIMIT', 100));
		if (overall === null) throw new DailyLimitError('limite complessivo delle domande raggiunto');

		const { lat, lon, place, utcOffsetSeconds, messages } = body.data;
		const answer = await answerQuestion(messages, {
			lat,
			lon,
			place: place || null,
			utcOffsetSeconds,
		});
		res.json({ answer, remaining });
	} catch (err) {
		sendError(res, err);
	}
});

export default router;
