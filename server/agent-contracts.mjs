import { isSafeWorkspacePath } from './workspace.mjs';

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
  ProductAnalyst: {
    purpose: 'Оценить готовый продукт с позиции пользователя, UX и продуктовых требований.',
    required: ['productFindings', 'uxRisks', 'recommendations', 'acceptanceCriteria']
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

export function validateFileChanges(fileChanges) {
  if (fileChanges === undefined) return { valid: true, missing: [] };
  if (!Array.isArray(fileChanges) || fileChanges.length > 5) return { valid: false, missing: ['fileChanges must contain at most 5 files'] };
  const seen = new Set();
  for (const file of fileChanges) {
    const path = typeof file?.path === 'string' ? file.path.trim() : '';
    if (!isSafeWorkspacePath(path)) {
      return { valid: false, missing: ['fileChanges contains an unsafe path'] };
    }
    if (seen.has(path)) return { valid: false, missing: ['fileChanges contains duplicate paths'] };
    if (typeof file.content !== 'string' || file.content.length > 24000) return { valid: false, missing: ['each fileChanges.content must be text up to 24000 characters'] };
    seen.add(path);
  }
  return { valid: true, missing: [] };
}

export function validateAgentResult(agent, result) {
  const contract = AGENT_CONTRACTS[agent];
  if (!contract) return { valid: false, missing: contract ? [] : ['known agent role'] };
  const missing = contract.required.filter(key => {
    const value = result?.[key];
    return value === undefined || value === null || value === '' ||
      (Array.isArray(value) && value.length === 0);
  });
  const fileValidation = agent === 'Developer' ? validateFileChanges(result?.fileChanges) : { valid: true, missing: [] };
  return { valid: missing.length === 0 && fileValidation.valid, missing: [...missing, ...fileValidation.missing] };
}
