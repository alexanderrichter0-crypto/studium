// Lehrer: nimmt eine Frage vom Planer an, fragt zuerst Claude und gibt bei Bedarf an Gemini weiter.
// Beide bekommen dieselbe Anweisung, dasselbe Skript und das ganze bisherige Gespräch.
// Geheimnisse (Supabase, Edge Functions, Secrets): COACH_EMAIL, ANTHROPIC_API_KEY und/oder GEMINI_API_KEY.
import Anthropic from 'npm:@anthropic-ai/sdk@1.25.0';
import { GoogleGenAI } from 'npm:@google/genai@3.12.0';
import { encodeBase64 } from 'jsr:@std/encoding@1/base64';

const env = (name: string) => Deno.env.get(name) ?? '';
const CLAUDE_MODEL = env('CLAUDE_MODEL') || 'claude-opus-5-6';
const GEMINI_MODEL = env('GEMINI_MODEL') || 'gemini-3.8-flash';
const MAX_PDF = 15 * 1024 * 1024;

type Turn = { role: 'user' | 'model'; text: string };
type Task = { system: string; turns: Turn[]; note: string; pdf: string };

const MODES: Record<string, string> = {
  impuls: 'Gewünscht ist gerade: nur Tipps, keine fertige Lösung.',
  einfach: 'Gewünscht ist gerade: direkt und ganz einfach erklären.',
  fragen: 'Gewünscht ist gerade: abfragen. Stell immer nur eine kurze Frage auf einmal.',
};
const HANDOVER = 'Du übernimmst dieses Gespräch mittendrin von einem anderen Lehrer. Sag zuerst in einem kurzen Satz, wo ihr gerade steht, und mach dann genau dort weiter. Begrüße nicht neu und wiederhole nichts, was schon verstanden ist.';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

async function askClaude(t: Task): Promise<string> {
  const client = new Anthropic({ apiKey: env('ANTHROPIC_API_KEY'), maxRetries: 1 });
  const messages: Anthropic.Beta.BetaMessageParam[] = t.turns.map((m, i) => {
    const content: Anthropic.Beta.BetaContentBlockParam[] = [];
    if (i === 0 && t.pdf) content.push({ type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: t.pdf }, cache_control: { type: 'ephemeral' } });
    content.push({ type: 'text', text: i === t.turns.length - 1 ? `${m.text}\n\n<hinweis>${t.note}</hinweis>` : m.text });
    return { role: m.role === 'user' ? 'user' : 'assistant', content };
  });
  const message = await client.beta.messages.stream({
    model: CLAUDE_MODEL,
    max_tokens: 16000,
    thinking: { type: 'adaptive' },
    output_config: { effort: 'medium' },
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    system: t.system,
    messages,
  }).finalMessage();
  if (message.stop_reason === 'refusal') return 'Dabei kann ich dir nicht helfen. Lass uns mit deinem Stoff weitermachen.';
  return message.content.map((b) => (b.type === 'text' ? b.text : '')).join('').trim();
}

async function askGemini(t: Task): Promise<string> {
  const ai = new GoogleGenAI({ apiKey: env('GEMINI_API_KEY') });
  const input = t.turns.map((m, i) => {
    const text = { type: 'text' as const, text: i === t.turns.length - 1 ? `${m.text}\n\n<hinweis>${t.note}</hinweis>` : m.text };
    if (m.role === 'model') return { type: 'model_output' as const, content: [text] };
    return { type: 'user_input' as const, content: i === 0 && t.pdf ? [{ type: 'document' as const, data: t.pdf, mime_type: 'application/pdf' as const }, text] : [text] };
  });
  const answer = await ai.interactions.create({ model: GEMINI_MODEL, system_instruction: t.system, input, store: false });
  return (answer.output_text ?? '').trim();
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return reply(405, { error: 'Nur POST' });

  // Nur das eigene Konto darf fragen, sonst könnten Fremde auf deine Kosten chatten
  const headers = { apikey: env('SUPABASE_ANON_KEY'), Authorization: req.headers.get('Authorization') ?? '' };
  const who = await fetch(`${env('SUPABASE_URL')}/auth/v1/user`, { headers });
  if (!who.ok) return reply(401, { error: 'Nicht angemeldet' });
  const user = await who.json();
  const owner = env('COACH_EMAIL').trim().toLowerCase();
  if (!owner || String(user.email ?? '').toLowerCase() !== owner) return reply(403, { error: 'Dieses Konto ist nicht freigeschaltet (COACH_EMAIL)' });

  const body = await req.json().catch(() => null);
  const turns: Turn[] = (Array.isArray(body?.messages) ? body.messages : [])
    .filter((m: Turn) => m && typeof m.text === 'string' && m.text.trim())
    .map((m: Turn) => ({ role: m.role === 'model' ? 'model' : 'user', text: m.text.slice(0, 8000) }));
  if (!turns.length || turns.at(-1)!.role !== 'user') return reply(400, { error: 'Keine Frage' });

  let pdf = '';
  if (typeof body.fileId === 'string' && body.fileId) {
    const file = await fetch(`${env('SUPABASE_URL')}/storage/v1/object/files/${user.id}/${encodeURIComponent(body.fileId)}`, { headers });
    if (file.ok) {
      const bytes = new Uint8Array(await file.arrayBuffer());
      if (bytes.length <= MAX_PDF) pdf = encodeBase64(bytes);
    }
  }

  const system = `${String(body.prompt ?? '').slice(0, 12000)}\n\nFach: ${String(body.course ?? '').slice(0, 200)}`;
  const task = (by: string): Task => ({
    system, turns, pdf,
    note: [
      MODES[body.mode] ?? MODES.impuls,
      body.card ? `Es geht um diese Lernkarte. Frage: ${String(body.card.front).slice(0, 2000)} Richtige Antwort (nicht verraten, solange nur Tipps gewünscht sind): ${String(body.card.back).slice(0, 2000)}` : '',
      pdf ? '' : 'Es liegt gerade kein Skript vor. Sag das offen, wenn es für die Antwort wichtig ist.',
      body.by && body.by !== by ? HANDOVER : '',
    ].filter(Boolean).join(' '),
  });

  // Erst Claude. Ist das Guthaben oder Limit aufgebraucht oder Claude nicht erreichbar, macht Gemini weiter.
  const chain: [string, string, (t: Task) => Promise<string>][] = [['claude', 'ANTHROPIC_API_KEY', askClaude], ['gemini', 'GEMINI_API_KEY', askGemini]];
  for (const [by, key, ask] of chain) {
    if (!env(key)) continue;
    try {
      const text = await ask(task(by));
      if (text) return reply(200, { text, by, script: !!pdf });
      console.error(by, 'leere Antwort');
    } catch (e) {
      console.error(by, (e as { status?: number }).status ?? '', (e as Error).message);
    }
  }
  return reply(503, { error: 'Gerade ist kein Lehrer erreichbar' });
});
