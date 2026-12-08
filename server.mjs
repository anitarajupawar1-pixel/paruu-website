import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, 'public');
const PORT = Number(process.env.PORT || 4173);
const XAI_API_KEY = process.env.XAI_API_KEY || '';
const XAI_MODEL = process.env.XAI_MODEL || 'grok-4.7';
const ELEVENLABS_API_KEY = process.env.ELEVENLABS_API_KEY || '';
const ELEVENLABS_VOICE_ID = process.env.ELEVENLABS_VOICE_ID || '';
const MAX_TOOL_ROUNDS = 4;

function loadDotEnv() {
  const envPath = path.join(__dirname, '.env');
  if (!existsSync(envPath)) return;
  try {
    const lines = readFileSync(envPath, 'utf8').split(/\r?\n/);
    for (const line of lines) {
      const match = line.match(/^\s*([A-Z][A-Z0-9_]*)\s*=\s*(.*)\s*$/);
      if (!match || process.env[match[1]]) continue;
      process.env[match[1]] = match[2].replace(/^['"]|['"]$/g, '');
    }
  } catch (_) {
    // Environment variables can still be supplied by the host.
  }
}

loadDotEnv();

const config = {
  xaiKey: process.env.XAI_API_KEY || XAI_API_KEY,
  xaiModel: process.env.XAI_MODEL || XAI_MODEL,
  elevenLabsKey: process.env.ELEVENLABS_API_KEY || ELEVENLABS_API_KEY,
  elevenLabsVoiceId: process.env.ELEVENLABS_VOICE_ID || ELEVENLABS_VOICE_ID,
  allowedOrigin: process.env.PARUU_ALLOWED_ORIGIN || '',
};

const SYSTEM_PROMPT = `You are PARUU, a calm Hindi-first personal AI agent. Reply naturally in the user's language, usually concise Hindi or Hinglish. You can use safe server tools when they help. Never claim that an action happened unless a tool result confirms it. Do not ask for or reveal API keys, passwords, or private credentials. If a request requires an unavailable integration, explain what is missing and give the next safe step.`;

const tools = [
  {
    type: 'function',
    function: {
      name: 'get_current_time',
      description: 'Get the current time and date for the server timezone.',
      parameters: { type: 'object', properties: {}, additionalProperties: false },
    },
  },
  {
    type: 'function',
    function: {
      name: 'get_app_status',
      description: 'Return PARUU app runtime and configured provider status.',
      parameters: { type: 'object', properties: {}, additionalProperties: false },
    },
  },
];

function json(res, status, payload) {
  const body = JSON.stringify(payload);
  const headers = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Content-Length': Buffer.byteLength(body),
  };
  if (config.allowedOrigin) {
    headers['Access-Control-Allow-Origin'] = config.allowedOrigin;
    headers.Vary = 'Origin';
  }
  res.writeHead(status, headers);
  res.end(body);
}

function sanitizeHistory(history) {
  if (!Array.isArray(history)) return [];
  return history
    .filter(message => message && (message.role === 'user' || message.role === 'assistant') && typeof message.content === 'string')
    .slice(-12)
    .map(message => ({ role: message.role, content: message.content.slice(0, 4000) }));
}

async function executeTool(name) {
  if (name === 'get_current_time') {
    return { iso: new Date().toISOString(), timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC' };
  }
  if (name === 'get_app_status') {
    return {
      app: 'PARUU',
      runtime: 'secure Node agent proxy',
      grokConfigured: Boolean(config.xaiKey),
      elevenLabsConfigured: Boolean(config.elevenLabsKey && config.elevenLabsVoiceId),
      model: config.xaiModel,
    };
  }
  return { error: `Unknown tool: ${name}` };
}

async function callGrok(messages) {
  if (!config.xaiKey) {
    const error = new Error('XAI_API_KEY is not configured on the server.');
    error.status = 503;
    throw error;
  }
  const response = await fetch('https://api.x.ai/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.xaiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: config.xaiModel,
      messages,
      tools,
      tool_choice: 'auto',
      stream: false,
    }),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(payload?.error?.message || `xAI request failed (${response.status})`);
    error.status = response.status >= 500 ? 502 : 400;
    throw error;
  }
  return payload?.choices?.[0]?.message || {};
}

async function runAgent({ text, history }) {
  let messages = [
    { role: 'system', content: SYSTEM_PROMPT },
    ...sanitizeHistory(history),
    { role: 'user', content: text },
  ];
  let toolRounds = 0;
  while (toolRounds < MAX_TOOL_ROUNDS) {
    const assistant = await callGrok(messages);
    if (!Array.isArray(assistant.tool_calls) || assistant.tool_calls.length === 0) {
      return { reply: assistant.content || 'Mujhe abhi jawab generate nahi ho paaya.', messages, toolRounds };
    }
    messages.push({
      role: 'assistant',
      content: assistant.content || null,
      tool_calls: assistant.tool_calls,
    });
    for (const call of assistant.tool_calls) {
      let result;
      try {
        result = await executeTool(call.function?.name, JSON.parse(call.function?.arguments || '{}'));
      } catch (error) {
        result = { error: error.message };
      }
      messages.push({ role: 'tool', tool_call_id: call.id, content: JSON.stringify(result) });
    }
    toolRounds += 1;
  }
  return { reply: 'Main tools ke result process kar rahi hoon, lekin is request ki limit poori ho gayi.', messages, toolRounds };
}

async function createElevenLabsAudio(text) {
  if (!config.elevenLabsKey || !config.elevenLabsVoiceId) return null;
  const response = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(config.elevenLabsVoiceId)}?output_format=mp3_44100_128`, {
    method: 'POST',
    headers: { 'xi-api-key': config.elevenLabsKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: text.slice(0, 1800), model_id: 'eleven_multilingual_v2' }),
  });
  if (!response.ok) return null;
  const buffer = Buffer.from(await response.arrayBuffer());
  return { mimeType: 'audio/mpeg', base64: buffer.toString('base64') };
}

async function handleAgent(req, res, body) {
  const text = typeof body?.text === 'string' ? body.text.trim() : '';
  if (!text || text.length > 4000) return json(res, 400, { error: 'text is required and must be under 4000 characters.' });
  try {
    const result = await runAgent({ text, history: body.history });
    const audio = body.speak === true ? await createElevenLabsAudio(result.reply) : null;
    return json(res, 200, { reply: result.reply, audio, toolRounds: result.toolRounds, model: config.xaiModel });
  } catch (error) {
    return json(res, error.status || 500, { error: error.message || 'Agent request failed.' });
  }
}

function contentType(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  return ({ '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.json': 'application/json; charset=utf-8' })[ext] || 'application/octet-stream';
}

async function serveStatic(req, res) {
  const requested = decodeURIComponent(new URL(req.url, `http://${req.headers.host || 'localhost'}`).pathname);
  const relative = requested === '/' ? 'index.html' : requested.replace(/^\/+/, '');
  const filePath = path.resolve(PUBLIC_DIR, relative);
  if (!filePath.startsWith(PUBLIC_DIR)) return json(res, 403, { error: 'Forbidden' });
  try {
    const file = await readFile(filePath);
    res.writeHead(200, { 'Content-Type': contentType(filePath), 'Cache-Control': 'no-cache' });
    res.end(file);
  } catch (_) {
    json(res, 404, { error: 'Not found' });
  }
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    if (req.method === 'OPTIONS') {
      if (config.allowedOrigin) {
        res.writeHead(204, {
          'Access-Control-Allow-Origin': config.allowedOrigin,
          'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type',
          Vary: 'Origin',
        });
        return res.end();
      }
      res.writeHead(204);
      return res.end();
    }
    if (config.allowedOrigin && req.headers.origin && req.headers.origin !== config.allowedOrigin) {
      return json(res, 403, { error: 'Origin not allowed.' });
    }
    if (req.method === 'GET' && url.pathname === '/api/health') {
      return json(res, 200, { ok: true, grokConfigured: Boolean(config.xaiKey), elevenLabsConfigured: Boolean(config.elevenLabsKey && config.elevenLabsVoiceId), model: config.xaiModel });
    }
    if (req.method === 'POST' && url.pathname === '/api/agent') {
      let raw = '';
      for await (const chunk of req) {
        raw += chunk;
        if (raw.length > 100_000) return json(res, 413, { error: 'Request too large.' });
      }
      let body;
      try { body = JSON.parse(raw || '{}'); } catch (_) { return json(res, 400, { error: 'Invalid JSON.' }); }
      return handleAgent(req, res, body);
    }
    if (req.method === 'GET') return serveStatic(req, res);
    return json(res, 405, { error: 'Method not allowed.' });
  } catch (error) {
    return json(res, 500, { error: error.message || 'Server error.' });
  }
});

server.listen(PORT, () => {
  console.log(`PARUU server listening on http://localhost:${PORT}`);
  console.log(`Grok: ${config.xaiKey ? 'configured' : 'not configured'} · ElevenLabs: ${config.elevenLabsKey && config.elevenLabsVoiceId ? 'configured' : 'not configured'}`);
});
