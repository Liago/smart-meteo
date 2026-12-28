-- Migration 025: Claude — cache dei testi e contatori di consumo
--
-- Ogni testo generato costa. La cache lo condivide fra tutti gli utenti della
-- stessa località; i contatori mettono un tetto giornaliero, che è l'unica
-- cosa fra un endpoint pubblico e la fattura.

CREATE TABLE IF NOT EXISTS ai_cache (
    key TEXT PRIMARY KEY,
    payload JSONB NOT NULL,
    -- NULL = non scade: le medie climatiche 1991-2020 non cambiano più.
    expires_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ai_cache_expires
ON ai_cache(expires_at) WHERE expires_at IS NOT NULL;

CREATE TABLE IF NOT EXISTS ai_usage (
    -- 'briefing', 'chat' oppure 'chat:<user id>'.
    bucket TEXT NOT NULL,
    day DATE NOT NULL,
    count INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (bucket, day)
);

ALTER TABLE ai_cache ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_usage ENABLE ROW LEVEL SECURITY;

-- Solo il backend: con una scrittura pubblica sulla cache chiunque potrebbe
-- pubblicare un testo falso a nome dell'app.
DROP POLICY IF EXISTS "Service role manages everything ai_cache" ON ai_cache;
CREATE POLICY "Service role manages everything ai_cache"
ON ai_cache FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Service role manages everything ai_usage" ON ai_usage;
CREATE POLICY "Service role manages everything ai_usage"
ON ai_usage FOR ALL TO service_role USING (true) WITH CHECK (true);

-- Espliciti: i privilegi predefiniti sulle tabelle nuove dipendono dal progetto,
-- e senza questi il contatore fallirebbe spegnendo le funzioni.
REVOKE ALL ON ai_cache, ai_usage FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON ai_cache, ai_usage TO service_role;

-- Prenota una richiesta e restituisce il nuovo conteggio, o -1 se il limite è
-- raggiunto. In un'istruzione sola: leggere e poi scrivere lascerebbe passare
-- tutte le richieste concorrenti arrivate fra le due.
CREATE OR REPLACE FUNCTION consume_ai_quota(p_bucket TEXT, p_limit INTEGER)
RETURNS INTEGER
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
    v_count INTEGER;
BEGIN
    IF p_limit <= 0 THEN
        RETURN -1;
    END IF;

    INSERT INTO ai_usage AS u (bucket, day, count)
    VALUES (p_bucket, (now() AT TIME ZONE 'UTC')::date, 1)
    ON CONFLICT (bucket, day) DO UPDATE
        SET count = u.count + 1
        WHERE u.count < p_limit
    RETURNING u.count INTO v_count;

    RETURN COALESCE(v_count, -1);
END;
$$;

REVOKE ALL ON FUNCTION consume_ai_quota(TEXT, INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION consume_ai_quota(TEXT, INTEGER) TO service_role;
