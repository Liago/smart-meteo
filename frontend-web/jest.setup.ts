import '@testing-library/jest-dom';

// Mock Supabase Env Vars
process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://mock.supabase.co';
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'mock-anon-key';

// jsdom non implementa lo scorrimento e lo dice con un console.error a ogni
// cambio di sezione: un no-op basta, i test non hanno un viewport.
window.scrollTo = (() => undefined) as typeof window.scrollTo;
