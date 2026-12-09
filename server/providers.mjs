const PROVIDERS = {
  openai: { env: 'OPENAI_API_KEY', defaultModel: 'gpt-4.1-mini', endpoint: 'https://api.openai.com/v1/responses', kind: 'responses' },
  anthropic: { env: 'ANTHROPIC_API_KEY', defaultModel: 'claude-3-5-haiku-latest', endpoint: 'https://api.anthropic.com/v1/messages', kind: 'anthropic' },
  gemini: { env: 'GEMINI_API_KEY', defaultModel: 'gemini-2.0-flash', endpoint: 'https://generativelanguage.googleapis.com/v1beta/models', kind: 'gemini' },
  groq: { env: 'GROQ_API_KEY', defaultModel: 'openai/gpt-oss-120b', endpoint: 'https://api.groq.com/openai/v1/chat/completions', kind: 'chat' },
  openrouter: { env: 'OPENROUTER_API_KEY', defaultModel: 'openrouter/free', endpoint: 'https://openrouter.ai/api/v1/chat/completions', kind: 'chat' },
  cerebras: { env: 'CEREBRAS_API_KEY', defaultModel: 'gpt-oss-120b', endpoint: 'https://api.cerebras.ai/v1/chat/completions', kind: 'chat' },
  mistral: { env: 'MISTRAL_API_KEY', defaultModel: 'mistral-small-latest', endpoint: 'https://api.mistral.ai/v1/chat/completions', kind: 'chat' },
  together: { env: 'TOGETHER_API_KEY', defaultModel: 'openai/gpt-oss-120b', endpoint: 'https://api.together.ai/v1/chat/completions', kind: 'chat' },
  sambanova: { env: 'SAMBANOVA_API_KEY', defaultModel: 'GLM-5.3', endpoint: 'https://api.sambanova.ai/v1/chat/completions', kind: 'chat' },
  deepseek: { env: 'DEEPSEEK_API_KEY', defaultModel: 'deepseek-flash', endpoint: 'https://api.deepseek.com/chat/completions', kind: 'chat' },
  qwen: { env: 'DASHSCOPE_API_KEY', defaultModel: 'qwen-plus', endpoint: 'https://dashscope-intl.aliyuncs.com/compatible-mode/v1/chat/completions', kind: 'chat' },
  nvidia: { env: 'NVIDIA_API_KEY', defaultModel: 'deepseek-ai/deepseek-v4-flash', endpoint: 'https://integrate.api.nvidia.com/v1/chat/completions', kind: 'chat' },
  ollama: { env: null, defaultModel: 'qwen3.5:9b', endpoint: 'http://127.0.0.1:11434/api/chat', kind: 'ollama' }
};

const recentRequests = new Map();

function enforceRateLimit(provider, limit) {
  const now = Date.now();
  const recent = (recentRequests.get(provider) || []).filter(time => now - time < 60_000);
  if (recent.length >= limit) {
    const error = new Error('Provider request limit reached. Try again after the current minute.');
    error.status = 429;
    throw error;
  }
  recent.push(now);
  recentRequests.set(provider, recent);
}

export function getProviderStatus(env = process.env) {
  return Object.entries(PROVIDERS).reduce((result, [id, config]) => {
    const configured = config.env ? Boolean(env[config.env]) : true;
    result[id] = {
      configured,
      enabled: env.NEXUS_ENABLE_PROVIDER_CALLS === 'true' && configured,
      defaultModel: config.defaultModel,
      requiresKey: Boolean(config.env),
      local: id === 'ollama'
    };
    return result;
  }, {});
}

function normalizeMessages(messages, maxPromptChars) {
  if (!Array.isArray(messages) || messages.length === 0 || messages.length > 20) {
    throw new Error('messages must contain between 1 and 20 entries.');
  }
  return messages.map(message => {
    if (!message || !['user', 'assistant'].includes(message.role) || typeof message.content !== 'string') {
      throw new Error('Each message needs a user/assistant role and text content.');
    }
    const content = message.content.trim();
    if (!content || content.length > maxPromptChars) throw new Error('Message content is empty or too long.');
    return { role: message.role, content };
  });
}

async function requestJson(url, options, timeoutMs, fetchImpl = fetch) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchImpl(url, { ...options, signal: controller.signal });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error(`Provider request failed with HTTP ${response.status}.`);
      error.status = response.status === 429 ? 429 : 502;
      throw error;
    }
    return payload;
  } catch (error) {
    if (error.name === 'AbortError') {
      const timeoutError = new Error('Provider request timed out.');
      timeoutError.status = 504;
      throw timeoutError;
    }
    if (error.code === 'ECONNREFUSED' || error.cause?.code === 'ECONNREFUSED') {
      const localError = new Error('Ollama is not responding on 127.0.0.1:11434. Start the local Ollama service first.');
      localError.status = 503;
      throw localError;
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

export async function generateWithProvider({ provider, model, system, messages, settings = {} }, env = process.env, fetchImpl = fetch) {
  const { normalizeRuntimeSettings } = await import('./runtime-settings.mjs');
  const limits = normalizeRuntimeSettings(settings);
  const config = PROVIDERS[provider];
  if (!config) {
    const error = new Error('Unsupported provider.');
    error.status = 400;
    throw error;
  }
  if (env.NEXUS_ENABLE_PROVIDER_CALLS !== 'true') {
    const error = new Error('Provider calls are disabled. Set NEXUS_ENABLE_PROVIDER_CALLS=true on the server to explicitly enable them.');
    error.status = 503;
    throw error;
  }
  const apiKey = config.env ? env[config.env] : null;
  if (config.env && !apiKey) {
    const error = new Error(`Provider ${provider} is not configured on the server.`);
    error.status = 503;
    throw error;
  }

  enforceRateLimit(provider, limits.requestsPerMinute);
  const cleanMessages = normalizeMessages(messages, limits.maxPromptChars);
  const systemText = typeof system === 'string' ? system.trim().slice(0, 4000) : '';
  const selectedModel = typeof model === 'string' && /^[a-zA-Z0-9._:/-]{1,140}$/.test(model)
    ? model
    : config.defaultModel;

  if (config.kind === 'chat') {
    const payload = await requestJson(config.endpoint, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${apiKey}`,
        'content-type': 'application/json',
        ...(provider === 'openrouter' ? { 'HTTP-Referer': 'http://localhost:5173', 'X-Title': 'NEXUS AI' } : {})
      },
      body: JSON.stringify({
        model: selectedModel,
        messages: [...(systemText ? [{ role: 'system', content: systemText }] : []), ...cleanMessages],
        max_tokens: limits.maxOutputTokens,
        stream: false
      })
    }, limits.requestTimeoutMs, fetchImpl);
    return {
      provider, model: selectedModel,
      text: payload.choices?.[0]?.message?.content || '',
      usage: payload.usage || null
    };
  }

  if (config.kind === 'ollama') {
    const baseUrl = String(env.NEXUS_OLLAMA_BASE_URL || 'http://127.0.0.1:11434').replace(/\/$/, '');
    const payload = await requestJson(baseUrl + '/api/chat', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        model: selectedModel,
        messages: [...(systemText ? [{ role: 'system', content: systemText }] : []), ...cleanMessages],
        stream: false,
        options: { num_predict: limits.maxOutputTokens }
      })
    }, limits.requestTimeoutMs, fetchImpl);
    return { provider, model: selectedModel, text: payload.message?.content || '', usage: { prompt_tokens: payload.prompt_eval_count, completion_tokens: payload.eval_count } };
  }

  if (config.kind === 'responses') {
    const payload = await requestJson(config.endpoint, {
      method: 'POST',
      headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        model: selectedModel,
        instructions: systemText || undefined,
        input: cleanMessages.map(item => ({ role: item.role, content: [{ type: 'input_text', text: item.content }] })),
        max_output_tokens: limits.maxOutputTokens,
        store: false
      })
    }, limits.requestTimeoutMs, fetchImpl);
    const text = (payload.output || []).flatMap(item => item.content || [])
      .filter(item => item.type === 'output_text').map(item => item.text).join('\n');
    return { provider, model: selectedModel, text, usage: payload.usage || null };
  }

  if (config.kind === 'anthropic') {
    const payload = await requestJson(config.endpoint, {
      method: 'POST',
      headers: { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({
        model: selectedModel,
        system: systemText || undefined,
        messages: cleanMessages,
        max_tokens: limits.maxOutputTokens
      })
    }, limits.requestTimeoutMs, fetchImpl);
    return {
      provider, model: selectedModel,
      text: (payload.content || []).filter(item => item.type === 'text').map(item => item.text).join('\n'),
      usage: payload.usage || null
    };
  }

  const url = `${config.endpoint}/${encodeURIComponent(selectedModel)}:generateContent`;
  const contents = cleanMessages.map(item => ({
    role: item.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: item.content }]
  }));
  const payload = await requestJson(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
    body: JSON.stringify({
      systemInstruction: systemText ? { parts: [{ text: systemText }] } : undefined,
      contents,
      generationConfig: { maxOutputTokens: limits.maxOutputTokens }
    })
  }, limits.requestTimeoutMs, fetchImpl);
  return {
    provider, model: selectedModel,
    text: (payload.candidates?.[0]?.content?.parts || []).map(part => part.text || '').join('\n'),
    usage: payload.usageMetadata || null
  };
}
