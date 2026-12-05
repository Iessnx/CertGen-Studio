const providerUrls = {
  doubao: 'https://ark.cn-beijing.volces.com/api/v3/chat/completions',
  deepseek: 'https://api.deepseek.com/v1/chat/completions',
  qwen: 'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions',
  kimi: 'https://api.moonshot.cn/v1/chat/completions',
  baidu: 'https://qianfan.baidubce.com/v2/chat/completions',
  stepfun: 'https://api.stepfun.com/v1/chat/completions',
  minimax: 'https://api.minimaxi.com/v1/text/chatcompletion_v2',
  hunyuan: 'https://tokenhub.tencentmaas.com/v1/chat/completions',
  glm: 'https://open.bigmodel.cn/api/paas/v4/chat/completions',
  spark: 'https://spark-api-open.xf-yun.com/v1/chat/completions',
  openai: 'https://api.openai.com/v1/chat/completions',
  gemini: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',
  claude: 'https://api.anthropic.com/v1/messages',
  nvidia: 'https://integrate.api.nvidia.com/v1/chat/completions',
  xai: 'https://api.x.ai/v1/chat/completions',
  groq: 'https://api.groq.com/openai/v1/chat/completions',
  mistral: 'https://api.mistral.ai/v1/chat/completions',
  cohere: 'https://api.cohere.ai/compatibility/v1/chat/completions',
  cerebras: 'https://api.cerebras.ai/v1/chat/completions',
  openrouter: 'https://openrouter.ai/api/v1/chat/completions',
  huggingface: 'https://router.huggingface.co/v1/chat/completions',
  together: 'https://api.together.xyz/v1/chat/completions'
};

export function getSiteProvider(env) {
  const key = String(env.DEFAULT_API_KEY || '').trim();
  const model = String(env.DEFAULT_MODEL || '').trim();
  if (!key || !/^[A-Za-z0-9@][A-Za-z0-9@_./:+-]{0,255}$/.test(model) || model.includes('://')) return null;

  let provider = String(env.DEFAULT_PROVIDER || '').trim().toLowerCase();
  let url = '';
  if (!provider && env.DEFAULT_API_URL) {
    // 兼容旧站点由管理员固定填写的地址。请求中的模型名从不参与路由。
    try {
      const legacy = new URL(String(env.DEFAULT_API_URL).trim());
      if (legacy.protocol !== 'https:' || legacy.username || legacy.password || legacy.hash) return null;
      url = legacy.href;
      provider = Object.keys(providerUrls).find(name => providerUrls[name] === url) || 'compatible';
    } catch {
      return null;
    }
  }
  provider ||= 'glm';
  if (!url && Object.hasOwn(providerUrls, provider)) url = providerUrls[provider];
  if (provider === 'workers') {
    const account = String(env.CLOUDFLARE_ACCOUNT_ID || '').trim().toLowerCase();
    if (/^[a-f0-9]{32}$/.test(account)) url = 'https://api.cloudflare.com/client/v4/accounts/' + account + '/ai/v1/chat/completions';
  }
  if (provider === 'azure') {
    const resource = String(env.AZURE_OPENAI_RESOURCE || '').trim().toLowerCase();
    if (/^[a-z0-9][a-z0-9-]{0,62}[a-z0-9]$/.test(resource)) {
      url = 'https://' + resource + '.openai.azure.com/openai/v1/chat/completions';
    }
  }
  if (provider === 'bedrock') {
    const region = String(env.BEDROCK_REGION || '').trim().toLowerCase();
    if (/^[a-z]{2}(?:-[a-z]+)+-\d+$/.test(region)) {
      const domain = region.startsWith('cn-') ? 'amazonaws.com.cn' : 'amazonaws.com';
      url = 'https://bedrock-runtime.' + region + '.' + domain + '/openai/v1/chat/completions';
    }
  }
  if (!url) return null;
  return { provider, url, key, model };
}

export function onRequest(context) {
  if (context.request.method !== 'GET') {
    return new Response(null, { status: 405, headers: { Allow: 'GET' } });
  }
  const site = getSiteProvider(context.env);
  return Response.json(site ? { available: true, provider: site.provider, model: site.model } : { available: false }, {
    headers: { 'Cache-Control': 'no-store' }
  });
}
