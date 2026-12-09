export const RUN_STATUSES = Object.freeze([
  'preview', 'in_progress', 'waiting_approval', 'completed', 'failed'
]);

export const STEP_STATUSES = Object.freeze([
  'queued', 'in_progress', 'waiting_approval', 'approved', 'revision_requested', 'failed'
]);

export const AGENT_CONTRACTS = Object.freeze({
  Architect: {
    purpose: 'Преобразовать цель в проверяемый план.',
    required: ['assumptions', 'plan', 'risks', 'acceptanceCriteria']
  },
  Developer: {
    purpose: 'Предложить конкретные изменения на основе утверждённого плана.',
    required: ['changeSummary', 'files', 'implementationNotes']
  },
  Reviewer: {
    purpose: 'Независимо проверить предложенное решение.',
    required: ['findings', 'blockingIssues', 'recommendation']
  },
  Tester: {
    purpose: 'Определить и выполнить доступные проверки.',
    required: ['testPlan', 'checks', 'result']
  }
});

export function validateAgentResult(agent, result) {
  const contract = AGENT_CONTRACTS[agent];
  if (!contract) return { valid: false, missing: contract ? [] : ['known agent role'] };
  const missing = contract.required.filter(key => {
    const value = result?.[key];
    return value === undefined || value === null || value === '' ||
      (Array.isArray(value) && value.length === 0);
  });
  return { valid: missing.length === 0, missing };
}
