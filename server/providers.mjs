const PROVIDERS = {
  openai: {
    env: 'OPENAI_API_KEY',
    defaultModel: 'gpt-4.1-mini',
    endpoint: 'https://api.openai.com/v1/responses'
  },
  anthropic: {
    env: 'ANTHROPIC_API_KEY',
    defaultModel: 'claude-3-5-haiku-latest',
    endpoint: 'https://api.anthropic.com/v1/messages'
  },
  gemini: {
    env: 'GEMINI_API_KEY',
    defaultModel: 'gemini-2.0-flash',
    endpoint: 'https://generativelanguage.googleapis.com/v1beta/models'
  }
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
    result[id] = {
      configured: Boolean(env[config.env]),
      enabled: env.NEXUS_ENABLE_PROVIDER_CALLS === 'true' && Boolean(env[config.env]),
      defaultModel: config.defaultModel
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

async function requestJson(url, options, timeoutMs) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { ...options, signal: controller.signal });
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
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

export async function generateWithProvider({ provider, model, system, messages, settings = {} }, env = process.env) {
  const { normalizeRuntimeSettings } = await import('./runtime-settings.mjs');
  const limits = normalizeRuntimeSettings(settings);
  enforceRateLimit(provider, limits.requestsPerMinute);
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
  const apiKey = env[config.env];
  if (!apiKey) {
    const error = new Error(`Provider ${provider} is not configured on the server.`);
    error.status = 503;
    throw error;
  }

  const cleanMessages = normalizeMessages(messages, limits.maxPromptChars);
  const systemText = typeof system === 'string' ? system.trim().slice(0, 4000) : '';
  const selectedModel = typeof model === 'string' && /^[a-zA-Z0-9._:-]{1,100}$/.test(model)
    ? model
    : config.defaultModel;

  let payload;
  if (provider === 'openai') {
    payload = await requestJson(config.endpoint, {
      method: 'POST',
      headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        model: selectedModel,
        instructions: systemText || undefined,
        input: cleanMessages.map(item => ({ role: item.role, content: [{ type: 'input_text', text: item.content }] })),
        max_output_tokens: limits.maxOutputTokens,
        store: false
      })
    }, limits.requestTimeoutMs);
    const text = (payload.output || []).flatMap(item => item.content || [])
      .filter(item => item.type === 'output_text').map(item => item.text).join('\\n');
    return { provider, model: selectedModel, text, usage: payload.usage || null };
  }

  if (provider === 'anthropic') {
    payload = await requestJson(config.endpoint, {
      method: 'POST',
      headers: { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({
        model: selectedModel,
        system: systemText || undefined,
        messages: cleanMessages,
        max_tokens: limits.maxOutputTokens
      })
    }, limits.requestTimeoutMs);
    return {
      provider, model: selectedModel,
      text: (payload.content || []).filter(item => item.type === 'text').map(item => item.text).join('\\n'),
      usage: payload.usage || null
    };
  }

  const url = `${config.endpoint}/${encodeURIComponent(selectedModel)}:generateContent`;
  const contents = cleanMessages.map(item => ({
    role: item.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: item.content }]
  }));
  payload = await requestJson(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
    body: JSON.stringify({
      systemInstruction: systemText ? { parts: [{ text: systemText }] } : undefined,
      contents,
      generationConfig: { maxOutputTokens: limits.maxOutputTokens }
    })
  }, limits.requestTimeoutMs);
  return {
    provider, model: selectedModel,
    text: (payload.candidates?.[0]?.content?.parts || []).map(part => part.text || '').join('\\n'),
    usage: payload.usageMetadata || null
  };
}
