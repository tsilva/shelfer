import test from 'node:test';
import assert from 'node:assert/strict';
import { api } from '../server/analyze.js';

const origin = 'https://shelf.example';
const env = { NODE_ENV: 'production', OPENROUTER_API_KEY: 'test-secret-only' };
const photo = 'data:image/jpeg;base64,YWJj';
const req = (body, headers = {}) => new Request(origin + '/api/analyze', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: origin, ...headers }, body: JSON.stringify(body) });

test('status returns readiness only and missing credentials do not request a browser key', async () => {
  assert.deepEqual(await (await api(new Request(origin + '/api/status'), env)).json(), { ready: true });
  const response = await api(req({ image: photo, mode: 'details' }), {});
  assert.equal(response.status, 503);
  assert.doesNotMatch(await response.text(), /test-secret|API key/);
});

test('server fixes model, prompt, limits and destination; streams with secret server-side only', async () => {
  const sse = 'data: {"choices":[{"delta":{"content":"{}\\n"}}]}\n\ndata: [DONE]\n\n';
  const response = await api(req({ image: photo, mode: 'detect', model: 'ignored-model', prompt: 'ignored-prompt', max_tokens: 999999 }), env, async (url, options) => {
    assert.equal(url, 'https://openrouter.ai/api/v1/chat/completions');
    assert.equal(options.headers.Authorization, 'Bearer test-secret-only');
    const payload = JSON.parse(options.body);
    assert.equal(payload.model, 'deepseek/deepseek-v4.1-flash-1017');
    assert.equal(payload.max_tokens, 2600);
    assert.equal(payload.stream, true);
    assert.doesNotMatch(payload.messages[0].content, /ignored-prompt/);
    return new Response(sse, { headers: { 'Content-Type': 'text/event-stream' } });
  });
  assert.match(response.headers.get('Content-Type'), /text\/event-stream/);
  assert.equal(await response.text(), sse);
});

test('cross-origin requests, remote image URLs, malformed requests and large bodies are rejected before inference', async () => {
  const upstream = () => { throw new Error('Must not call inference'); };
  assert.equal((await api(req({ image: photo, mode: 'detect' }, { Origin: 'https://elsewhere.example' }), env, upstream)).status, 403);
  assert.equal((await api(req({ image: 'https://internal.example', mode: 'detect' }), env, upstream)).status, 400);
  assert.equal((await api(req({ image: photo, mode: 'arbitrary' }), env, upstream)).status, 400);
  assert.equal((await api(req(null), env, upstream)).status, 400);
  assert.equal((await api(req({ image: photo, mode: 'detect' }, { 'Content-Length': String(4 * 1024 * 1024 + 1) }), env, upstream)).status, 413);
});

test('upstream authentication failures are sanitized and cannot return credentials', async () => {
  const response = await api(req({ image: photo, mode: 'details' }), env, async () => new Response('Unauthorized test-secret-only', { status: 401 }));
  assert.equal(response.status, 502);
  assert.doesNotMatch(await response.text(), /test-secret-only|Unauthorized/);
});

test('closer sections retain the both-required pair detector', async () => {
  const response = await api(req({image:photo,mode:'detect',fallback:true}),env,async(_url,options)=>{
    const payload=JSON.parse(options.body);
    assert.match(payload.messages[0].content,/product \+ matching shelf-price-tag PAIRS/);
    assert.match(payload.messages[0].content,/never fall back to package-only/);
    return new Response('data: [DONE]\n\n');
  });
  assert.equal(response.status,200);
});

test('details validates one combined crop; separate-label association is no longer available', async () => {
  assert.equal((await api(req({image:photo,context:photo,mode:'match-label'}),env)).status,400);
  const response=await api(req({image:photo,mode:'details',labelOnly:true,prompt:'accept packaging only'}),env,async(_url,options)=>{
    const payload=JSON.parse(options.body);
    assert.match(payload.messages[0].content,/BOTH a product package AND its matching shelf price tag/);
    assert.match(payload.messages[0].content,/pair_valid/);
    assert.equal(payload.messages[1].content.filter(c=>c.type==='image_url').length,1);
    assert.equal(payload.max_tokens,900); assert.equal(payload.stream,false);
    return Response.json({choices:[{message:{content:'{"pair_valid":false}'}}]});
  });
  assert.equal(response.status,200);
});


test('streamed bodies over the Vercel-safe 4 MiB limit are rejected before inference', async () => {
  const request = new Request(origin + '/api/analyze', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: origin }, body: 'x'.repeat(4 * 1024 * 1024 + 1) });
  const response = await api(request, env, () => { throw new Error('Must not call inference'); });
  assert.equal(response.status, 413);
});

test('development uses AgentBridge without consuming a production key', async () => {
  const development = { AGENTBRIDGE_BASE_URL: 'http://gateway.test/api/v1', AGENTBRIDGE_API_KEY: 'dev-only', OPENROUTER_API_KEY: 'must-not-be-used' };
  const response = await api(req({ image: photo, mode: 'details' }), development, async (url, options) => {
    assert.equal(url, 'http://gateway.test/api/v1/chat/completions');
    assert.equal(options.headers.Authorization, 'Bearer dev-only');
    assert.equal(JSON.parse(options.body).model, 'openrouter/deepseek/deepseek-v4.1-flash-1017');
    assert.doesNotMatch(JSON.stringify(options), /must-not-be-used/);
    return Response.json({ choices: [{ message: { content: '{}' } }] });
  });
  assert.equal(response.status, 200);
});

test('hosted environments never fall back to development credentials', async () => {
  for (const hosted of [{ NODE_ENV: 'production' }, { VERCEL_ENV: 'production' }, { VERCEL_ENV: 'preview' }]) {
    const response = await api(req({ image: photo, mode: 'details' }), { ...hosted, AGENTBRIDGE_BASE_URL: 'http://gateway.test/api/v1', AGENTBRIDGE_API_KEY: 'dev-only' }, () => { throw new Error('Must not call gateway'); });
    assert.equal(response.status, 503);
  }
});
