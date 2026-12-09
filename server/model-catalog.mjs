export const MODEL_CATALOG = [
  { id: 'qwen3.5:9b', provider: 'ollama', label: 'Qwen3.5 9B · локально', kind: 'local', coding: 'Более новая универсальная модель с сильными возможностями кодинга; Q4 около 6.6–7.6 ГБ, разумный первый выбор для GPU 12 ГБ.', free: true },
  { id: 'qwen3.5:4b', provider: 'ollama', label: 'Qwen3.5 4B · локально', kind: 'local', coding: 'Облегчённая локальная версия для более быстрой работы.', free: true },
  { id: 'gpt-4.1-mini', provider: 'openai', label: 'GPT-4.1 mini', kind: 'paid-api', coding: 'Существующая интеграция OpenAI; API оплачивается отдельно.', free: false },
  { id: 'claude-3-5-haiku-latest', provider: 'anthropic', label: 'Claude Haiku', kind: 'paid-api', coding: 'Существующая интеграция Anthropic; API оплачивается отдельно.', free: false },
  { id: 'gemini-2.0-flash', provider: 'gemini', label: 'Gemini Flash', kind: 'provider-api', coding: 'Существующая интеграция Google; условия доступа зависят от аккаунта и региона.', free: false },
  { id: 'qwen2.5-coder:7b', provider: 'ollama', label: 'Qwen2.5-Coder 7B', kind: 'local', coding: 'Сильный локальный вариант для правок и объяснений; 7B в квантовании подходит для видеокарты с 12 ГБ VRAM.', free: true },
  { id: 'qwen2.5-coder:3b', provider: 'ollama', label: 'Qwen2.5-Coder 3B', kind: 'local', coding: 'Быстрее и легче, но заметно слабее на больших задачах.', free: true },
  { id: 'deepseek-coder:6.7b', provider: 'ollama', label: 'DeepSeek-Coder 6.7B', kind: 'local', coding: 'Альтернативная локальная модель для генерации и объяснения кода.', free: true },
  { id: 'openai/gpt-oss-120b', provider: 'groq', label: 'GPT-OSS 120B · Groq', kind: 'cloud-free-tier', coding: 'Большая модель с сильными рассуждениями; доступность зависит от бесплатных лимитов провайдера.', free: true },
  { id: 'qwen/qwen3.8-27b', provider: 'groq', label: 'Qwen3.8 27B · Groq', kind: 'cloud-free-tier', coding: 'Кодинг, структурированные ответы и агентные задачи; проверяй текущие лимиты.', free: true },
  { id: 'openai/gpt-oss-20b', provider: 'groq', label: 'GPT-OSS 20B · Groq', kind: 'cloud-free-tier', coding: 'Быстрее и легче 120B, подходит для небольших задач.', free: true },
  { id: 'openrouter/free', provider: 'openrouter', label: 'OpenRouter Free Router', kind: 'dynamic-free', coding: 'Выбирает доступную бесплатную модель автоматически; конкретная модель может меняться.', free: true },
  { id: 'gpt-oss-120b', provider: 'cerebras', label: 'GPT-OSS 120B · Cerebras', kind: 'trial-api', coding: 'Большая модель для сложных задач и анализа кода; доступ и квоты зависят от плана Cerebras.', free: false },
  { id: 'qwen-3.8-27b', provider: 'cerebras', label: 'Qwen 3.8 27B · Cerebras', kind: 'trial-api', coding: 'Быстрая модель для разработки и агентных задач; проверь текущий доступ в кабинете.', free: false },
  { id: 'mistral-small-latest', provider: 'mistral', label: 'Mistral Small 4 · Mistral', kind: 'paid-api', coding: 'Актуальная гибридная instruct/reasoning модель с поддержкой chat completions и function calling.', free: false },
  { id: 'openai/gpt-oss-120b', provider: 'together', label: 'GPT-OSS 120B · Together', kind: 'paid-api', coding: 'Open-weight модель для рассуждений и многошаговых задач; оплата по токенам.', free: false },
  { id: 'GLM-5.3', provider: 'sambanova', label: 'GLM-5.3 · SambaNova', kind: 'paid-api', coding: 'Модель с сильным reasoning и большим контекстом; доступность зависит от аккаунта и тарифа.', free: false },
  { id: 'gpt-oss-120b', provider: 'sambanova', label: 'GPT-OSS 120B · SambaNova', kind: 'paid-api', coding: 'Альтернатива GLM для задач кодинга и анализа; API-тарифы провайдера.', free: false },
  { id: 'deepseek-flash', provider: 'deepseek', label: 'DeepSeek Flash', kind: 'paid-api', coding: 'Универсальная модель для рассуждений и кода; проверь актуальные цены и доступность API.', free: false },
  { id: 'deepseek-v4-pro', provider: 'deepseek', label: 'DeepSeek V4 Pro', kind: 'paid-api', coding: 'Более мощная модель для сложного анализа и разработки; API оплачивается отдельно.', free: false },
  { id: 'qwen-plus', provider: 'qwen', label: 'Qwen Plus · Alibaba Cloud', kind: 'provider-api', coding: 'Универсальная облачная модель Qwen; доступность и тариф зависят от региона.', free: false },
  { id: 'qwen-max', provider: 'qwen', label: 'Qwen Max · Alibaba Cloud', kind: 'provider-api', coding: 'Старшая модель семейства Qwen; API оплачивается по тарифам Model Studio.', free: false },
  { id: 'deepseek-ai/deepseek-v4-flash', provider: 'nvidia', label: 'DeepSeek V4 Flash · NVIDIA NIM', kind: 'provider-api', coding: 'Модель через облачный NVIDIA NIM; доступность и лимиты зависят от аккаунта.', free: false },
  { id: 'nvidia/nemotron-3-ultra-550b-a55b:free', provider: 'openrouter', label: 'Nemotron 3 Ultra · OpenRouter', kind: 'dynamic-free', coding: 'Крупная модель из бесплатного каталога; доступность зависит от текущих предложений.', free: true },
  { id: 'google/gemma-4-31b-it:free', provider: 'openrouter', label: 'Gemma 4 31B · OpenRouter', kind: 'dynamic-free', coding: 'Открытая модель общего назначения с возможностями работы с кодом.', free: true }
];

export function getModelCatalog() {
  return MODEL_CATALOG.map(model => ({ ...model }));
}
