import { getSiteProvider } from './config.js';

const bodyLimit = 6 * 1024 * 1024;

function failure(status, message, headers = {}) {
  return Response.json({ error: { message } }, {
    status, headers: { 'Cache-Control': 'no-store', ...headers }
  });
}

async function readBody(request) {
  if (!request.body) throw new SyntaxError('请求内容为空');
  if (Number(request.headers.get('Content-Length')) > bodyLimit) throw new RangeError('请求内容过大');
  const reader = request.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let bytes = 0;
  let text = '';
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > bodyLimit) throw new RangeError('请求内容过大');
      text += decoder.decode(value, { stream: true });
    }
    return JSON.parse(text + decoder.decode());
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

function isChatMessage(message) {
  return ['system', 'user', 'assistant'].includes(message?.role) &&
    (typeof message.content === 'string' || (message.role === 'user' && Array.isArray(message.content) &&
      message.content.length > 0 && message.content.length <= 4 &&
      message.content.every(part => (part?.type === 'text' && typeof part.text === 'string') ||
        (part?.type === 'image_url' && typeof part.image_url?.url === 'string'))));
}

function claudeMessageContent(content) {
  if (typeof content === 'string') return content;
  return content.map(part => {
    if (part.type === 'text') return { type: 'text', text: part.text };
    const image = part.image_url.url.match(/^data:(image\/(?:png|jpeg|webp|gif));base64,([A-Za-z0-9+/]+={0,2})$/);
    if (!image) throw new TypeError('Claude 不支持这张预览图的输入格式');
    return { type: 'image', source: { type: 'base64', media_type: image[1], data: image[2] } };
  });
}

function upstreamRequest(site, messages, maxTokens, env) {
  const headers = { 'Content-Type': 'application/json' };
  const { provider, key, model } = site;
  if (provider === 'claude') {
    headers['x-api-key'] = key;
    headers['anthropic-version'] = '2023-06-01';
    if (env.ANTHROPIC_WORKSPACE_ID) headers['anthropic-workspace-id'] = String(env.ANTHROPIC_WORKSPACE_ID);
    return { headers, body: {
      model, max_tokens: maxTokens,
      system: messages.filter(message => message.role === 'system').map(message => message.content).join('\n'),
      messages: messages.filter(message => message.role !== 'system').map(message => ({
        role: message.role, content: claudeMessageContent(message.content)
      }))
    } };
  }
  if (provider === 'azure') headers['api-key'] = key;
  else headers.Authorization = 'Bearer ' + key;
  const body = { model, messages, max_tokens: maxTokens };
  const connectionCheck = messages.length === 1 && messages[0].role === 'user' &&
    messages[0].content === 'Reply OK.' && maxTokens <= 256;
  const groqThinking = provider === 'groq' && /^openai\/gpt-oss-/.test(model);
  const openAICompletion = provider === 'openai' && /^(?:o[134](?:-|$)|gpt-[56](?:[.-]|$))/i.test(model);
  if (openAICompletion || groqThinking || provider === 'azure' || provider === 'cerebras') {
    delete body.max_tokens;
    body.max_completion_tokens = maxTokens;
  }
  if (groqThinking && connectionCheck) body.reasoning_effort = 'low';
  if (provider === 'minimax' && /^MiniMax-M3/i.test(model)) body.reasoning_split = true;
  if (provider === 'deepseek' && /^deepseek-(?:flash|v[4-9])/i.test(model) && connectionCheck) {
    body.thinking = { type: 'disabled' };
  }
  return { headers, body };
}

export async function onRequest({ request, env }) {
  if (request.method !== 'POST') return failure(405, '仅支持 POST 请求', { Allow: 'POST' });
  const site = getSiteProvider(env);
  if (!site) return failure(503, '站点尚未配置聊天服务');
  let data;
  try {
    data = await readBody(request);
  } catch (error) {
    return error instanceof RangeError ? failure(413, error.message) : failure(400, '请求格式错误');
  }
  if (!Array.isArray(data?.messages) || !data.messages.length || data.messages.length > 32 ||
      !data.messages.every(isChatMessage) || !data.messages.some(message => message.role === 'user')) {
    return failure(400, '消息格式错误');
  }
  const requested = data.max_completion_tokens ?? data.max_tokens;
  const maxTokens = Number.isInteger(requested) ? Math.max(1, Math.min(4096, requested)) : 1800;
  const messages = data.messages.map(({ role, content }) => ({ role, content }));
  let upstream;
  try {
    upstream = upstreamRequest(site, messages, maxTokens, env);
  } catch (error) {
    return failure(415, error.message);
  }
  const timeout = AbortSignal.timeout(40000);
  try {
    const response = await fetch(site.url, {
      method: 'POST', headers: upstream.headers, body: JSON.stringify(upstream.body),
      redirect: 'manual', signal: timeout
    });
    if (response.status >= 300 && response.status < 400) {
      if (response.body) response.body.cancel().catch(() => {});
      return failure(502, '上游模型接口返回了重定向');
    }
    if (site.provider === 'claude' && response.ok) {
      let data;
      try {
        data = await response.json();
      } catch (error) {
        if (!(error instanceof SyntaxError)) throw error;
        return failure(502, '模型回复格式有误');
      }
      if (!Array.isArray(data?.content)) return failure(502, '模型回复格式有误');
      const content = data.content.filter(part => part?.type === 'text' && typeof part.text === 'string')
        .map(part => part.text).join('\n');
      return Response.json({ choices: [{
        message: data.stop_reason === 'refusal' ? { refusal: content } : { content },
        finish_reason: data.stop_reason === 'max_tokens' ? 'length' : (data.stop_reason === 'refusal' ? 'refusal' : 'stop')
      }] }, { headers: { 'Cache-Control': 'no-store' } });
    }
    const headers = new Headers({ 'Cache-Control': 'no-store' });
    for (const name of ['Content-Type', 'Retry-After']) {
      const value = response.headers.get(name);
      if (value) headers.set(name, value);
    }
    return new Response(response.body, { status: response.status, headers });
  } catch (error) {
    if (timeout.aborted || error?.name === 'TimeoutError') return failure(504, '上游模型响应超时');
    return failure(502, '暂时无法连接上游模型');
  }
}
