const AGENTS = [
  { id: 'architect', name: 'Architect', responsibility: 'уточняет архитектуру и разбивает цель на этапы' },
  { id: 'developer', name: 'Developer', responsibility: 'готовит реализацию и список затрагиваемых компонентов' },
  { id: 'product-analyst', name: 'Product Analyst', responsibility: 'оценивает продукт, UX, полноту требований и пользовательские сценарии' },
  { id: 'reviewer', name: 'Reviewer', responsibility: 'независимо проверяет архитектуру и изменения' },
  { id: 'tester', name: 'Tester', responsibility: 'определяет проверки и критерии готовности' }
];

export function createPlan(objective, brain = 'Ручной режим') {
  const cleanObjective = String(objective).trim().slice(0, 2000);
  return {
    id: crypto.randomUUID(),
    objective: cleanObjective,
    brain,
    mode: 'preview-only',
    generatedAt: new Date().toISOString(),
    explanation: 'Это детерминированный шаблонный план, а не ответ языковой модели.',
    steps: [
      { id: 'architecture', agent: 'Architect', title: 'Уточнить требования и архитектуру', description: `Зафиксировать границы задачи: ${cleanObjective}`, status: 'planned' },
      { id: 'implementation', agent: 'Developer', title: 'Подготовить план реализации', description: 'Определить файлы, интерфейсы и последовательность безопасных изменений.', status: 'planned' },
      { id: 'product-analysis', agent: 'ProductAnalyst', title: 'Проверить продукт и пользовательский опыт', description: 'Найти пробелы в сценариях, UX и критериях готовности.', status: 'planned' },
      { id: 'review', agent: 'Reviewer', title: 'Провести независимое ревью', description: 'Проверить полноту, совместимость и потенциальные риски предложенного решения.', status: 'planned' },
      { id: 'testing', agent: 'Tester', title: 'Определить тесты и критерии приёмки', description: 'Составить проверки для основных сценариев и регрессии.', status: 'planned' }
    ],
    agents: AGENTS
  };
}

export function createRun(objective, brain = 'Ручной режим', context = []) {
  const plan = createPlan(objective, brain);
  const now = new Date().toISOString();
  return {
    id: plan.id,
    objective: plan.objective,
    brain: plan.brain,
    mode: 'simulated',
    status: 'preview',
    createdAt: now,
    explanation: 'Симуляция маршрутизации по ролям. Внешние модели и инструменты не запускались; файлы и GitHub не изменялись.',
    contextSnapshot: context.map(item => ({ content: item.content, source: item.source, createdAt: item.createdAt })),
    steps: plan.steps.map(step => ({ ...step, status: 'queued' }))
  };
}
