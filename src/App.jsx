import { useEffect, useMemo, useState } from 'react';
import {
  Activity, ArrowUpRight, Bot, Check, ChevronDown, CircleHelp,
  Command, GitBranch, LayoutDashboard, MessageSquare, Plus,
  Radio, Search, Send, Settings2, ShieldCheck, Sparkles,
  TerminalSquare, Users, X, Zap
} from 'lucide-react';

const providerForBrain = { ChatGPT: 'openai', Claude: 'anthropic', Gemini: 'gemini', Groq: 'groq', OpenRouter: 'openrouter', Cerebras: 'cerebras', Mistral: 'mistral', 'Together AI': 'together', SambaNova: 'sambanova', DeepSeek: 'deepseek', Qwen: 'qwen', 'NVIDIA NIM': 'nvidia', 'Ollama (локально)': 'ollama' };

const brainForProvider = Object.fromEntries(Object.entries(providerForBrain).map(([name, id]) => [id, name]));
const agentRoles = ['Architect', 'ProductAnalyst', 'Developer', 'Reviewer', 'Tester'];
const roleTitles = { Architect: 'Архитектор', ProductAnalyst: 'Продуктовый аналитик', Developer: 'Разработчик', Reviewer: 'Ревьюер', Tester: 'Тестировщик' };
const defaultRoleModels = Object.fromEntries(agentRoles.map(role => [role, { provider: 'openai', model: 'gpt-4.1-mini' }]));

const initialAgents = [
  { id: 'architect', name: 'Architect', role: 'Архитектор', model: 'ChatGPT', color: 'violet', status: 'Работает', task: 'Проектирует структуру NEXUS' },
  { id: 'developer', name: 'Developer', role: 'Разработчик', model: 'Claude', color: 'orange', status: 'Ожидает', task: 'Ждёт постановки задачи' },
  { id: 'product-analyst', name: 'Product Analyst', role: 'Продуктовый аналитик', model: 'Gemini', color: 'blue', status: 'Свободен', task: 'Проверяет продукт и UX' },
  { id: 'reviewer', name: 'Reviewer', role: 'Ревьюер', model: 'Gemini', color: 'blue', status: 'Свободен', task: 'Готов проверить изменения' },
  { id: 'tester', name: 'Tester', role: 'Тестировщик', model: 'Локальный', color: 'green', status: 'Свободен', task: 'Ожидает сборку' }
];

const seedTasks = [
  { id: 1, title: 'Спроектировать архитектуру NEXUS', desc: 'Определить модули, роли агентов и поток задач.', status: 'progress', priority: 'Высокий', owner: 'Architect' },
  { id: 2, title: 'Создать интерфейс командного центра', desc: 'Мобильная панель, чаты, задачи и подтверждения.', status: 'done', priority: 'Высокий', owner: 'Developer' },
  { id: 3, title: 'Подготовить интеграцию моделей', desc: 'Адаптеры для API провайдеров без хранения ключей в браузере.', status: 'todo', priority: 'Средний', owner: 'Architect' }
];

function App() {
  const [section, setSection] = useState('overview');
  const [authReady, setAuthReady] = useState(false);
  const [authRequired, setAuthRequired] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [loginPassword, setLoginPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [loginBusy, setLoginBusy] = useState(false);
  const [mobileMore, setMobileMore] = useState(false);
  const [brain, setBrain] = useState('ChatGPT');
  const [selectedModel, setSelectedModel] = useState('gpt-4.1-mini');
  const [modelCatalog, setModelCatalog] = useState([]);
  const [providerStatuses, setProviderStatuses] = useState({});
  const [roleModels, setRoleModels] = useState(defaultRoleModels);
  const [roleModelsSaving, setRoleModelsSaving] = useState(false);
  const [roleModelsMessage, setRoleModelsMessage] = useState('');
  const [agents] = useState(initialAgents);
  const [tasks, setTasks] = useState(seedTasks);
  const [workspaceProposals, setWorkspaceProposals] = useState([]);
  const [approvals, setApprovals] = useState([
    { id: 1, title: 'Добавить базовую структуру приложения', detail: 'Создать React + Vite основу и мобильный интерфейс.', agent: 'Architect', type: 'Изменение проекта' }
  ]);
  const [messages, setMessages] = useState([
    { from: 'system', text: 'NEXUS запущен в режиме прототипа. Подключения к моделям пока не настроены.' },
    { from: 'Architect', text: 'Предлагаю начать с ядра: задачи, агенты, память проекта и очередь подтверждений.' }
  ]);
  const [draft, setDraft] = useState('');
  const [taskDraft, setTaskDraft] = useState('');
  const [showTaskForm, setShowTaskForm] = useState(false);
  const [query, setQuery] = useState('');
  const [apiOnline, setApiOnline] = useState(false);
  const [orchestratorObjective, setOrchestratorObjective] = useState('Спроектировать следующий этап NEXUS');
  const [orchestratorRuns, setOrchestratorRuns] = useState([]);
  const [projectContext, setProjectContext] = useState([]);
  const [contextDraft, setContextDraft] = useState('');
  const [orchestratorBusy, setOrchestratorBusy] = useState(false);
  const [orchestratorNotice, setOrchestratorNotice] = useState('');
  const [runtimeSettings, setRuntimeSettings] = useState({ requestTimeoutMs: 30000, maxOutputTokens: 1200, maxPromptChars: 12000, requestsPerMinute: 10 });
  const [bridgeStatus, setBridgeStatus] = useState({ configured: false, storage: 'local-only', pending: 0, total: 0 });
  const [bridgeRefreshing, setBridgeRefreshing] = useState(false);
  const [bridgeRetrying, setBridgeRetrying] = useState(false);
  const [settingsSaving, setSettingsSaving] = useState(false);
  const [settingsMessage, setSettingsMessage] = useState('');
  const [applyingProposal, setApplyingProposal] = useState('');
  const [proposalActionMessage, setProposalActionMessage] = useState('');
  const [testRuns, setTestRuns] = useState([]);
  const [testerBusy, setTesterBusy] = useState(false);
  const [testerNotice, setTesterNotice] = useState('');
  const [repairingTest, setRepairingTest] = useState('');

  useEffect(() => {
    fetch('/api/auth/session').then(r => r.json()).then(session => {
      setAuthRequired(Boolean(session.authRequired));
      setAuthenticated(Boolean(session.authenticated));
      setAuthReady(true);
      if (session.authenticated) loadWorkspace();
    }).catch(() => { setAuthReady(true); setApiOnline(false); });
  }, []);

  function loadWorkspace() {
    fetch('/api/state').then(response => { if (!response.ok) throw new Error('API unavailable'); return response.json(); }).then(data => {
      setMessages(data.messages || []); setTasks(data.tasks || []); setApprovals(data.approvals || []);
      setRoleModels({ ...defaultRoleModels, ...(data.agentModels || {}) });
      setWorkspaceProposals(data.workspaceProposals || []); setProjectContext(data.projectContext || []);
      fetch('/api/models/catalog').then(r => r.ok ? r.json() : null).then(result => { if (result) { setModelCatalog(result.models || []); setProviderStatuses(result.providers || {}); } }).catch(() => {});
      fetch('/api/test-runs').then(r => r.ok ? r.json() : { testRuns: [] }).then(result => setTestRuns(result.testRuns || [])).catch(() => {});
      refreshBridgeStatus();
      setApiOnline(true);
      fetch('/api/orchestrator/runs').then(r => r.ok ? r.json() : { runs: [] }).then(result => setOrchestratorRuns(result.runs || [])).catch(() => {});
    }).catch(() => setApiOnline(false));
  }

  async function submitLogin(event) {
    event.preventDefault(); if (loginBusy) return; setLoginBusy(true); setLoginError('');
    try {
      const response = await fetch('/api/auth/login', { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({password:loginPassword}) });
      const result = await response.json(); if (!response.ok) throw new Error(result.error || 'Не удалось войти.');
      setAuthenticated(true); setLoginPassword(''); loadWorkspace();
    } catch (error) { setLoginError(error.message || 'Ошибка входа.'); } finally { setLoginBusy(false); }
  }

  const nav = [
    { id: 'overview', label: 'Обзор', icon: LayoutDashboard },
    { id: 'team', label: 'Команда', icon: Users },
    { id: 'chat', label: 'Общий чат', icon: MessageSquare },
    { id: 'tasks', label: 'Задачи', icon: TerminalSquare, count: tasks.filter(t => t.status !== 'done').length },
    { id: 'tester', label: 'Тестирование', icon: ShieldCheck, count: testRuns.filter(run => run.status === 'failed').length },
    { id: 'approvals', label: 'Подтверждения', icon: ShieldCheck, count: approvals.length },
    { id: 'activity', label: 'Активность', icon: Activity }
  ];

  const filteredTasks = useMemo(() => tasks.filter(t => (t.title + t.desc + t.owner).toLowerCase().includes(query.toLowerCase())), [tasks, query]);

  async function refreshBridgeStatus() {
    setBridgeRefreshing(true);
    try {
      const response = await fetch('/api/bridge/status');
      if (!response.ok) throw new Error('Не удалось проверить NEXUS Bridge.');
      setBridgeStatus(await response.json());
    } catch (error) {
      setBridgeStatus(current => ({ ...current, error: error.message || 'Bridge недоступен.' }));
    } finally { setBridgeRefreshing(false); }
  }

  async function retryBridgeReports() {
    setBridgeRetrying(true);
    try {
      const response = await fetch('/api/bridge/retry', { method: 'POST' });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Не удалось отправить отчёты.');
      await refreshBridgeStatus();
    } catch (error) {
      setBridgeStatus(current => ({ ...current, error: error.message || 'Не удалось отправить отчёты.' }));
    } finally { setBridgeRetrying(false); }
  }

  async function saveRuntimeSettings(e) {
    e.preventDefault();
    setSettingsSaving(true);
    setSettingsMessage('');
    try {
      const response = await fetch('/api/settings/runtime', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ settings: runtimeSettings })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Не удалось сохранить настройки');
      setRuntimeSettings(data.settings);
      setSettingsMessage('Настройки сохранены на сервере.');
      setApiOnline(true);
    } catch (error) {
      setSettingsMessage(error.message || 'API недоступно — настройки не сохранены.');
    } finally {
      setSettingsSaving(false);
    }
  }

  function updateRoleModel(role, field, value) {
    setRoleModels(current => {
      const next = { ...current, [role]: { ...(current[role] || defaultRoleModels[role]), [field]: value } };
      if (field === 'provider') {
        const firstModel = modelCatalog.find(item => item.provider === value);
        next[role].model = firstModel?.id || providerStatuses[value]?.defaultModel || '';
      }
      return next;
    });
    setRoleModelsMessage('');
  }

  async function saveRoleModels() {
    setRoleModelsSaving(true);
    setRoleModelsMessage('');
    try {
      const response = await fetch('/api/settings/agents', {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ agentModels: roleModels })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Не удалось сохранить назначения моделей.');
      setRoleModels({ ...defaultRoleModels, ...(data.agentModels || {}) });
      setRoleModelsMessage('Назначения моделей сохранены.');
    } catch (error) {
      setRoleModelsMessage(error.message || 'API недоступно.');
    } finally { setRoleModelsSaving(false); }
  }

  function changeBrain(nextBrain) {
    const nextProvider = providerForBrain[nextBrain];
    if (!nextProvider) return;
    setBrain(nextBrain);
    const nextModel = modelCatalog.find(item => item.provider === nextProvider);
    setSelectedModel(nextModel?.id || ({ openai: 'gpt-4.1-mini', anthropic: 'claude-3-5-haiku-latest', gemini: 'gemini-2.0-flash', groq: 'openai/gpt-oss-120b', openrouter: 'openrouter/free', cerebras: 'gpt-oss-120b', mistral: 'mistral-small-latest', together: 'openai/gpt-oss-120b', sambanova: 'GLM-5.3', deepseek: 'deepseek-flash', qwen: 'qwen-plus', nvidia: 'deepseek-ai/deepseek-v4-flash', ollama: 'qwen3.5:9b' })[nextProvider] || selectedModel);
  }

  const selectedProvider = providerForBrain[brain];
  const visibleModels = modelCatalog.filter(item => item.provider === selectedProvider);
  const providerNames = Object.keys(providerForBrain);

  function updateRuntimeSetting(key, value) {
    setRuntimeSettings(current => ({ ...current, [key]: Number(value) }));
    setSettingsMessage('');
  }

  async function sendMessage(e) {
    e.preventDefault();
    const text = draft.trim();
    if (!text) return;
    setDraft('');
    try {
      const response = await fetch('/api/messages', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text }) });
      if (!response.ok) throw new Error('Message could not be saved');
      const data = await response.json();
      setMessages(data.state.messages);
      setApiOnline(true);
    } catch {
      setApiOnline(false);
      setMessages(m => [...m, { id: String(Date.now()), from: 'Ты', text }]);
    }
  }

  async function addTask(e) {
    e.preventDefault();
    const title = taskDraft.trim();
    if (!title) return;
    setTaskDraft('');
    setShowTaskForm(false);
    try {
      const response = await fetch('/api/tasks', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title }) });
      if (!response.ok) throw new Error('Task could not be saved');
      const data = await response.json();
      setTasks(data.state.tasks);
      setOrchestratorRuns(data.state.orchestratorRuns || []);
      setApiOnline(true);
    } catch {
      setApiOnline(false);
      setTasks(t => [{ id: String(Date.now()), title, desc: 'Новая задача проекта.', status: 'todo', priority: 'Средний', owner: 'Не назначен' }, ...t]);
    }
  }

  async function startOrchestratorRun() {
    const objective = orchestratorObjective.trim();
    if (!objective || orchestratorBusy) return;
    setOrchestratorBusy(true);
    try {
      setOrchestratorNotice('Отправляю последовательные запросы пяти агентам с индивидуальными моделями...');
      const response = await fetch('/api/orchestrator/live-run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ objective, brain, model: selectedModel, roleModels })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Не удалось запустить агентов');
      setOrchestratorRuns(current => [data.run, ...current.filter(run => run.id !== data.run.id)]);
      setTasks(data.state.tasks || []);
      setApprovals(data.state.approvals || []);
      setOrchestratorNotice('Пять агентов завершили работу. Результаты ожидают твоего подтверждения.');
      setApiOnline(true);
    } catch (error) {
      setOrchestratorNotice(error.message || 'API недоступно.');
      setApiOnline(false);
    } finally {
      setOrchestratorBusy(false);
    }
  }

  async function saveProjectContext(e) {
    e.preventDefault();
    const content = contextDraft.trim();
    if (!content) return;
    try {
      const response = await fetch('/api/orchestrator/context', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content, source: 'Руководитель' })
      });
      if (!response.ok) throw new Error('Context could not be saved');
      const data = await response.json();
      setProjectContext(data.context || []);
      setContextDraft('');
      setApiOnline(true);
    } catch { setApiOnline(false); }
  }

  async function resolveApproval(id, accepted) {
    try {
      const response = await fetch('/api/approvals/' + encodeURIComponent(id) + '/decision', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ decision: accepted ? 'approved' : 'rejected' }) });
      if (!response.ok) throw new Error('Approval could not be recorded');
      const data = await response.json();
      setApprovals(data.state.approvals);
      setWorkspaceProposals(data.state.workspaceProposals || []);
      setTasks(data.state.tasks);
      setApiOnline(true);
    } catch {
      setApiOnline(false);
      setApprovals(a => a.filter(x => x.id !== id));
    }
  }

  async function applyProposal(id) {
    setApplyingProposal(id);
    setProposalActionMessage('');
    try {
      const response = await fetch('/api/workspace/proposals/' + encodeURIComponent(id) + '/apply', { method: 'POST' });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Не удалось отправить изменения в GitHub');
      setWorkspaceProposals(items => items.map(item => item.id === id ? data.proposal : item));
      setProposalActionMessage('Изменения отправлены в ветку ' + data.github.branch + '.');
    } catch (error) {
      setProposalActionMessage(error.message || 'Ошибка GitHub-интеграции.');
    } finally {
      setApplyingProposal('');
    }
  }
  async function runTester() {
    if (testerBusy) return;
    setTesterBusy(true);
    setTesterNotice('Tester запускает проверки синтаксиса, API-тесты и сборку…');
    try {
      const response = await fetch('/api/test-runs/run', { method: 'POST' });
      const data = await response.json();
      if (data.testRun) setTestRuns(current => [data.testRun, ...current.filter(run => run.id !== data.testRun.id)]);
      if (!response.ok) throw new Error(data.error || data.testRun?.summary || 'Некоторые проверки завершились ошибкой.');
      setTesterNotice(data.testRun.summary || 'Все проверки завершены успешно.');
      setApiOnline(true);
    } catch (error) {
      setTesterNotice(error.message || 'Не удалось выполнить проверки.');
    } finally {
      setTesterBusy(false);
      fetch('/api/test-runs').then(r => r.ok ? r.json() : { testRuns: [] }).then(result => setTestRuns(result.testRuns || [])).catch(() => {});
    }
  }

  async function sendTestFailuresToDeveloper(run) {
    const provider = providerForBrain[brain];
    if (!provider || repairingTest) { setTesterNotice('Выбери провайдера в качестве главного мозга.'); return; }
    setRepairingTest(run.id);
    setTesterNotice('Передаю отчёт Tester и снимок репозитория агенту Developer…');
    try {
      const response = await fetch('/api/test-runs/' + encodeURIComponent(run.id) + '/repair', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ provider, model: selectedModel }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Developer не смог подготовить исправления.');
      if (data.proposal) {
        setWorkspaceProposals(current => [data.proposal, ...current.filter(item => item.id !== data.proposal.id)]);
        setApprovals(current => [data.approval, ...current]);
        setTestRuns(current => current.map(item => item.id === run.id ? { ...item, repairProposalId: data.proposal.id } : item));
        setTesterNotice('Developer подготовил diff. Предложение отправлено в очередь подтверждений.');
      } else {
        setTesterNotice(data.message || data.analysis?.changeSummary || 'Developer вернул анализ без файловых изменений.');
      }
      setApiOnline(true);
    } catch (error) {
      setTesterNotice(error.message || 'Не удалось передать отчёт Developer.');
    } finally { setRepairingTest(''); }
  }

  const pageTitle = nav.find(n => n.id === section)?.label || 'Обзор';

  if (!authReady) return <div className="auth-screen"><div className="auth-card"><div className="auth-mark"><Command size={22}/></div><h1>NEXUS</h1><p>Подключаем защищённое рабочее пространство…</p></div></div>;
  if (authRequired && !authenticated) return <div className="auth-screen"><form className="auth-card" onSubmit={submitLogin}><div className="auth-mark"><Command size={22}/></div><div className="auth-eyebrow">PRIVATE WORKSPACE</div><h1>С возвращением.</h1><p>Введи пароль доступа к своему NEXUS.</p><label htmlFor="nexus-password">Пароль</label><input id="nexus-password" type="password" autoComplete="current-password" value={loginPassword} onChange={e=>setLoginPassword(e.target.value)} placeholder="Пароль доступа" required/><button className="primary" type="submit" disabled={loginBusy}>{loginBusy?'Входим…':'Войти в NEXUS'}</button>{loginError&&<div className="auth-error">{loginError}</div>}<small>Доступ закрыт для посторонних.</small></form></div>;

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand"><div className="brand-mark"><Command size={20}/></div><div><b>NEXUS</b><span>AI COMMAND CENTER</span></div></div>
        <div className="workspace"><div className="workspace-dot"/> PERSONAL WORKSPACE <ChevronDown size={13}/></div>
        <div className="nav-label">РАБОЧЕЕ ПРОСТРАНСТВО</div>
        <nav>{nav.map(n => <button key={n.id} className={section === n.id ? 'nav-item active' : 'nav-item'} onClick={() => setSection(n.id)}><n.icon size={17}/><span>{n.label}</span>{n.count > 0 && <i>{n.count}</i>}</button>)}</nav>
        <div className="sidebar-bottom"><div className="connection"><span className={apiOnline ? 'pulse' : 'dot gray'}/> {apiOnline ? 'API подключено' : 'API недоступно'}</div><button className="nav-item" onClick={() => setSection('settings')}><Settings2 size={17}/>Настройки</button><div className="profile"><div className="avatar">V</div><div><b>Руководитель</b><span>Владелец проекта</span></div><ChevronDown size={15}/></div></div>
      </aside>

      <main className="main">
        <header className="topbar"><div className="mobile-brand"><div className="brand-mark"><Command size={18}/></div><b>NEXUS</b></div><div className="crumb">Рабочее пространство <span>/</span> <b>{pageTitle}</b></div><div className="top-actions"><div className="live"><span className={apiOnline ? 'pulse' : 'dot gray'}/> {apiOnline ? 'API CONNECTED' : 'DEMO MODE'}</div><button className="icon-btn" title="Помощь"><CircleHelp size={18}/></button><div className="avatar small">V</div></div></header>
        <div className="content">
          {section === 'overview' && <>
            <div className="welcome"><div><div className="eyebrow"><Sparkles size={13}/> YOUR AI WORKSPACE</div><h1>Командный центр<span>.</span></h1><p>Управляй агентами, задачами и решениями в одном месте.</p></div><button className="primary" onClick={() => {setSection('tasks');setShowTaskForm(true)}}><Plus size={16}/> Новая задача</button></div>
            <div className="notice"><div className="notice-icon"><Radio size={18}/></div><div><b>Режим прототипа</b><p>Интерфейс подключён к локальному API. Серверные адаптеры OpenAI, Claude, Gemini, Groq, OpenRouter, Cerebras, Mistral, Together AI, SambaNova, DeepSeek, Qwen, NVIDIA NIM и локального Ollama готовы. Облачным провайдерам нужен серверный ключ; Ollama работает на той же машине, что и backend.</p></div><span className="notice-tag">DEMO</span></div>
            <div className="stats-grid"><Stat icon={Bot} label="AI-АГЕНТЫ" value="05" sub="Роли созданы"/><Stat icon={Zap} label="АКТИВНЫЕ ЗАДАЧИ" value={String(tasks.filter(t=>t.status!=='done').length).padStart(2,'0')} sub="В работе и очереди"/><Stat icon={ShieldCheck} label="НА ПРОВЕРКЕ" value={String(approvals.length).padStart(2,'0')} sub="Твоё решение нужно"/><Stat icon={GitBranch} label="ВЕТКА ПРОЕКТА" value="initial" sub="nexus-initial-build"/> </div>
            <div className="section-heading"><div><h2>Команда агентов</h2><p>Назначенные роли и текущая готовность</p></div><button className="text-btn" onClick={()=>setSection('team')}>Вся команда <ArrowUpRight size={14}/></button></div>
            <div className="agent-grid">{agents.map(a=><AgentCard key={a.id} agent={a}/>)}</div>
            <div className="lower-grid"><div className="panel"><div className="panel-head"><div><h3>Последние задачи</h3><p>Состояние рабочего процесса</p></div><button className="text-btn" onClick={()=>setSection('tasks')}>Все <ArrowUpRight size={14}/></button></div>{tasks.slice(0,3).map(t=><TaskRow key={t.id} task={t}/>)}</div><div className="panel brain-panel"><div className="panel-head"><div><h3>Главный мозг</h3><p>Кто координирует команду</p></div><Sparkles size={17} className="muted"/></div><div className="brain-select"><div className="brain-orb"><Bot size={23}/></div><div><b>{brain}</b><span>Выбранный координатор</span></div><select aria-label="Провайдер главного мозга" value={brain} onChange={e=>changeBrain(e.target.value)}>{providerNames.map(name=><option key={name} value={name}>{name}</option>)}</select><select aria-label="Модель" value={selectedModel} onChange={e=>setSelectedModel(e.target.value)}>{visibleModels.length ? visibleModels.map(item=><option key={item.id} value={item.id}>{item.label}{item.free?' · free':''}</option>) : <option value={selectedModel}>{selectedModel}</option>}</select></div><div className="brain-foot"><span className="dot gray"/> Выбор сохранён только в интерфейсе</div></div></div>
          </>}

          {section === 'team' && <><PageHead title="Команда агентов" desc="Роли, специализации и состояние каждого участника."/><div className="agent-grid team-grid">{agents.map(a=><AgentCard key={a.id} agent={a} expanded/>)}</div><div className="panel info-panel"><h3>Как будет работать команда</h3><p>Координатор разбивает запрос на подзадачи, исполнители предлагают изменения, ревьюер проверяет результат, а ты принимаешь или отклоняешь важные действия.</p></div></>}
          {section === 'chat' && <><PageHead title="Общий чат" desc="Общая комната руководителя и AI-команды."/><div className="panel chat-panel"><div className="chat-top"><div className="online-dot"/> Командная комната <span>• {agents.length} агента</span></div><div className="messages">{messages.map((m,i)=><div key={i} className={'message '+(m.from==='Ты'?'mine':m.from==='system'?'system':'')}><div className="message-author">{m.from}</div><div className="bubble">{m.text}</div></div>)}</div><form className="composer" onSubmit={sendMessage}><input value={draft} onChange={e=>setDraft(e.target.value)} placeholder="Напиши сообщение команде..." /><button className="send" aria-label="Отправить"><Send size={17}/></button></form><div className="chat-foot">Сообщения сохраняются через локальный API. Реальные ответы моделей доступны через оркестратор после настройки провайдера.</div></div></>}
          {section === 'tasks' && <><PageHead title="Задачи проекта" desc="Планирование и отслеживание работы команды." action={<button className="primary" onClick={()=>setShowTaskForm(true)}><Plus size={16}/> Добавить задачу</button>}/><div className="panel settings-card"><div className="panel-head"><div><h3>Оркестратор команды</h3><p>Маршрутизация цели по ролям Architect → Product Analyst → Developer → Reviewer → Tester.</p></div><span className="notice-tag">LIVE PROVIDERS</span></div><div className="panel settings-card"><div className="panel-head"><div><h3>Модели каждого агента</h3><p>Назначай отдельного провайдера и модель каждой роли. Изменения сохраняются на сервере.</p></div><span className="notice-tag">PER-AGENT ROUTING</span></div><div className="agent-model-grid">{agentRoles.map(role=>{const assignment=roleModels[role]||defaultRoleModels[role];const choices=modelCatalog.filter(item=>item.provider===assignment.provider);return <div className="agent-model-row" key={role}><div><b>{role}</b><small>{roleTitles[role]}</small></div><select aria-label={'Провайдер '+role} value={assignment.provider} onChange={e=>updateRoleModel(role,'provider',e.target.value)}>{Object.entries(providerForBrain).map(([name,id])=><option key={id} value={id}>{name}</option>)}</select><select aria-label={'Модель '+role} value={assignment.model} onChange={e=>updateRoleModel(role,'model',e.target.value)}>{choices.length?choices.map(item=><option key={item.id} value={item.id}>{item.label}{item.free?' · free':''}</option>):<option value={assignment.model}>{assignment.model}</option>}</select><small className={providerStatuses[assignment.provider]?.configured?'green-text':'setting-status'}>{providerStatuses[assignment.provider]?.configured?'Ключ настроен':'Провайдер не настроен'}</small></div>})}</div><div className="runtime-actions"><button type="button" className="primary" onClick={saveRoleModels} disabled={roleModelsSaving}>{roleModelsSaving?'Сохранение…':'Сохранить назначения'}</button><span className="green-text">{roleModelsMessage}</span></div><p>Важно: сохранение выбора не включает API-вызовы. Ключи хранятся только в серверном Environment; платные запросы не включаются автоматически.</p></div><form className="new-task" onSubmit={e=>{e.preventDefault();startOrchestratorRun()}}><input value={orchestratorObjective} onChange={e=>setOrchestratorObjective(e.target.value)} placeholder="Опиши, что нужно сделать..."/><select aria-label="Провайдер команды" value={brain} onChange={e=>changeBrain(e.target.value)}>{providerNames.map(name=><option key={name} value={name}>{name}</option>)}</select><select aria-label="Модель для команды" value={selectedModel} onChange={e=>setSelectedModel(e.target.value)}>{visibleModels.length ? visibleModels.map(item=><option key={item.id} value={item.id}>{item.label}{item.free?' · free':''}</option>) : <option value={selectedModel}>{selectedModel}</option>}</select><button className="primary" disabled={orchestratorBusy || !orchestratorObjective.trim()}>{orchestratorBusy?'Агенты работают...':'Запустить агентов'}</button></form><p>Последовательно вызываются Architect, Developer, Reviewer и Tester через выбранного провайдера. Они готовят предложения и проверки; файлы и GitHub автоматически не меняются. Каждый результат попадает в очередь подтверждений.</p>{orchestratorNotice&&<div className="chat-foot">{orchestratorNotice}</div>}{orchestratorRuns.slice(0,3).map(run=><div className="run-card" key={run.id}><div className="setting-row"><span><b>{run.objective}</b><small style={{display:'block',color:'var(--muted)',marginTop:4}}>{run.steps.length} этапа · {run.brain} · {new Date(run.createdAt).toLocaleString()}</small></span><b className="green-text">{run.status.toUpperCase()}</b></div>{run.steps.map(step=><div className="setting-row" key={step.id}><span>{step.agent}: {step.title}</span><small>{step.status}{step.result?.summary?' · '+step.result.summary.slice(0,180):''}</small></div>)}</div>)}{orchestratorRuns.length===0&&<div className="chat-foot">Запусков пока нет.</div>}</div><div className="panel settings-card"><div className="panel-head"><div><h3>Общий контекст проекта</h3><p>Правила и решения, доступные всем ролям в будущих запусках.</p></div><span className="notice-tag">SHARED MEMORY</span></div><form className="new-task" onSubmit={saveProjectContext}><input value={contextDraft} onChange={e=>setContextDraft(e.target.value)} placeholder="Добавить правило или решение проекта..."/><button className="primary" disabled={!contextDraft.trim()}>Сохранить</button></form>{projectContext.slice(0,5).map(item=><div className="setting-row" key={item.id}><span>{item.content}</span><small>{item.source}</small></div>)}{projectContext.length===0&&<div className="chat-foot">Контекст пока пуст.</div>}</div>{showTaskForm&&<form className="new-task panel" onSubmit={addTask}><input autoFocus value={taskDraft} onChange={e=>setTaskDraft(e.target.value)} placeholder="Название новой задачи"/><button className="primary">Создать</button><button type="button" className="icon-btn" onClick={()=>setShowTaskForm(false)}><X size={17}/></button></form>}<div className="searchbox"><Search size={16}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Поиск задач..."/></div><div className="task-list">{filteredTasks.map(t=><TaskRow key={t.id} task={t} expanded/>)}{filteredTasks.length===0&&<div className="empty">Задач не найдено.</div>}</div></>}
          {section === 'tester' && <><PageHead title="Проверка проекта" desc="Реальные проверки репозитория: синтаксис, API-тесты и production-сборка." action={<button className="primary" onClick={runTester} disabled={testerBusy}><Zap size={15}/>{testerBusy?'Проверяю…':'Запустить проверки'}</button>}/><div className="panel settings-card"><div className="panel-head"><div><h3>Автоматический Tester</h3><p>Выполняются только фиксированные локальные команды Node.js и Vite. Агентам нельзя передавать произвольные shell-команды.</p></div><span className="notice-tag">LOCAL RUNNER</span></div>{testerNotice&&<div className="chat-foot">{testerNotice}</div>}{testRuns.length===0&&<div className="empty">Проверки ещё не запускались.</div>}{testRuns.map(run=><div className="test-run-card" key={run.id}><div className="setting-row"><span><b>{run.summary||'Проверка выполняется'}</b><small style={{display:'block',color:'var(--muted)',marginTop:4}}>{new Date(run.createdAt).toLocaleString()}</small></span><b className={run.status==='passed'?'green-text':run.status==='failed'?'red-text':'notice-tag'}>{run.status.toUpperCase()}</b></div>{(run.steps||[]).map(step=><div className="test-step" key={step.id}><div className="setting-row"><span>{step.label}</span><b className={step.status==='passed'?'green-text':step.status==='failed'?'red-text':''}>{step.status}</b></div>{step.output&&<details><summary>Лог проверки</summary><pre>{step.output}</pre></details>}</div>)}{run.status==='failed'&&!run.repairProposalId&&<button className="approve" disabled={!!repairingTest} onClick={()=>sendTestFailuresToDeveloper(run)}>{repairingTest===run.id?'Передаю отчёт…':'Передать ошибки Developer'}</button>}{run.repairProposalId&&<small>Исправление уже создано: {run.repairProposalId}</small>}</div>)}</div></>}
          {section === 'approvals' && <><PageHead title="Очередь подтверждений" desc="Ни одно важное изменение не должно проходить без твоего решения."/><div className="approval-list">{approvals.map(a=><div className="panel approval" key={a.id}><div className="approval-icon"><ShieldCheck size={19}/></div><div className="approval-body"><span className="eyebrow">ЗАПРОС ОТ {a.agent.toUpperCase()}</span><h3>{a.title}</h3><p>{a.detail}</p><small>{a.type}</small>{a.proposalId && workspaceProposals.some(p=>p.id===a.proposalId) && <details className="proposal-details"><summary>Посмотреть предложенные файлы</summary>{workspaceProposals.find(p=>p.id===a.proposalId).files.map(file=><div key={file.path} className="proposal-file"><b>{file.path}</b><pre>{file.diff || file.content}</pre></div>)}</details>}</div><div className="approval-actions"><button className="approve" onClick={()=>resolveApproval(a.id,true)}><Check size={15}/> Одобрить</button><button className="reject" onClick={()=>resolveApproval(a.id,false)}>Отклонить</button></div></div>)}{approvals.length===0&&<div className="empty panel"><ShieldCheck size={25}/><b>Очередь пуста</b><span>Новые запросы на подтверждение появятся здесь.</span></div>}</div><div className="panel proposal-publish"><div><span className="eyebrow">GITHUB</span><h3>Одобренные изменения</h3><p>Сначала одобри предложение выше. Затем отправь его в отдельную ветку — main не изменяется.</p></div>{proposalActionMessage&&<p className="form-message">{proposalActionMessage}</p>}{workspaceProposals.filter(p=>['approved_for_manual_application','applied_to_branch'].includes(p.status)).map(p=><div className="proposal-publish-row" key={p.id}><div><b>{p.title}</b><small>{p.files.length} файлов · {p.status==='applied_to_branch'?'Ветка: '+p.appliedBranch:'Ожидает отправки в GitHub'}</small></div>{p.status==='approved_for_manual_application'?<button className="approve" disabled={!!applyingProposal} onClick={()=>applyProposal(p.id)}>{applyingProposal===p.id?'Отправка…':<><GitBranch size={15}/> Создать ветку</>}</button>:<a href={p.github?.branchUrl} target="_blank" rel="noreferrer">Открыть ветку <ArrowUpRight size={14}/></a>}</div>)}</div></>}
          {section === 'activity' && <><PageHead title="Журнал активности" desc="История событий и действий в рабочем пространстве."/><div className="panel timeline"><ActivityItem title="Создан интерфейс командного центра" detail="Ветка nexus-initial-build · только что" color="green"/><ActivityItem title="Подготовлены роли агентов" detail="Architect, Developer, Reviewer, Tester" color="violet"/><ActivityItem title="Создана очередь подтверждений" detail="Ожидает решения руководителя" color="orange"/><ActivityItem title="Проект инициализирован" detail="Nexus-Ai · main" color="blue"/></div></>}
          {section === 'settings' && <><PageHead title="Настройки" desc="Управление лимитами и поведением моделей."/>
            <div className="panel settings-card"><h3>NEXUS Bridge · Связь с руководителем</h3><p>Отчёты агентов и результаты тестов отправляются в отдельную GitHub-ветку, откуда ChatGPT сможет их читать через подключённый GitHub.</p><div className="setting-row"><span>Канал отчётов</span><b className={bridgeStatus.configured?'green-text':'setting-status'}>{bridgeStatus.configured?'GitHub подключён':'Локальная очередь · GitHub не настроен'}</b></div><div className="setting-row"><span>Репозиторий</span><b>{bridgeStatus.repository || 'Не задан'}</b></div><div className="setting-row"><span>Ветка inbox</span><b>{bridgeStatus.branch || 'nexus-bridge-inbox'}</b></div><div className="setting-row"><span>Отчёты</span><b>{bridgeStatus.total || 0} · ожидают отправки: {bridgeStatus.pending || 0}</b></div><div className="runtime-actions"><button className="primary" type="button" onClick={refreshBridgeStatus} disabled={bridgeRefreshing}>{bridgeRefreshing?'Проверка…':'Проверить соединение'}</button><button className="secondary" type="button" onClick={retryBridgeReports} disabled={!bridgeStatus.configured||bridgeRetrying}>{bridgeRetrying?'Отправка…':'Отправить очередь'}</button><span className="green-text">{bridgeStatus.configured?'Отчёты будут сохраняться в GitHub.':'Нужны NEXUS_GITHUB_TOKEN и NEXUS_GITHUB_REPOSITORY в Render Environment.'}</span></div>{bridgeStatus.error&&<small className="setting-status">{bridgeStatus.error}</small>}</div>
            <form className="panel settings-card runtime-settings" onSubmit={saveRuntimeSettings}>
              <h3>Лимиты AI-запросов</h3>
              <p>Настройки сохраняются на сервере и применяются ко всем провайдерам. Значения ограничены безопасным диапазоном.</p>
              <label className="runtime-field"><span><b>Тайм-аут запроса</b><small>Сколько максимум ждать ответ модели.</small></span><div><input type="number" min="5000" max="180000" step="1000" value={runtimeSettings.requestTimeoutMs} onChange={e=>updateRuntimeSetting('requestTimeoutMs',e.target.value)}/><small>мс</small></div></label>
              <label className="runtime-field"><span><b>Максимум токенов ответа</b><small>Верхняя граница длины одного ответа.</small></span><div><input type="number" min="128" max="8192" step="128" value={runtimeSettings.maxOutputTokens} onChange={e=>updateRuntimeSetting('maxOutputTokens',e.target.value)}/><small>токенов</small></div></label>
              <label className="runtime-field"><span><b>Размер входного текста</b><small>Максимум символов в одном сообщении модели.</small></span><div><input type="number" min="1000" max="50000" step="1000" value={runtimeSettings.maxPromptChars} onChange={e=>updateRuntimeSetting('maxPromptChars',e.target.value)}/><small>симв.</small></div></label>
              <label className="runtime-field"><span><b>Частота запросов</b><small>Ограничение на одного провайдера за минуту.</small></span><div><input type="number" min="1" max="60" step="1" value={runtimeSettings.requestsPerMinute} onChange={e=>updateRuntimeSetting('requestsPerMinute',e.target.value)}/><small>запр./мин</small></div></label>
              <div className="runtime-actions"><button className="primary" disabled={settingsSaving}>{settingsSaving?'Сохранение...':'Сохранить настройки'}</button><span className="green-text">{settingsMessage}</span></div>
            </form>
            <div className="panel settings-card"><h3>Выбор облачного ИИ</h3><p>Выбери провайдера и модель. Для реальных запросов нужен API-ключ, добавленный в Environment на сервере; сами ключи в браузере не хранятся.</p><label className="runtime-field"><span><b>Провайдер</b><small>Главный мозг и координатор команды.</small></span><select value={brain} onChange={e=>changeBrain(e.target.value)}>{providerNames.map(name=><option key={name} value={name}>{name}</option>)}</select></label><label className="runtime-field"><span><b>Модель</b><small>Модели выбранного провайдера.</small></span><select value={selectedModel} onChange={e=>setSelectedModel(e.target.value)}>{visibleModels.length ? visibleModels.map(item=><option key={item.id} value={item.id}>{item.label}{item.free?' · free':''}</option>) : <option value={selectedModel}>{selectedModel}</option>}</select></label><div className="setting-row"><span>Состояние подключения</span><b className={providerStatuses[selectedProvider]?.configured?'green-text':'setting-status'}>{providerStatuses[selectedProvider]?.configured?'Ключ настроен':'Нужен API-ключ'}</b></div><div className="setting-row"><span>Вызовы моделей</span><b className="setting-status">Отключены до отдельного включения на сервере</b></div></div><div className="panel settings-card"><h3>Каталог моделей</h3><p>Модели для кодинга и их источники. Бесплатные облачные квоты могут меняться; NEXUS не переключается на платные модели автоматически.</p>{modelCatalog.map(item=><div className="setting-row" key={item.id}><span><b>{item.label}</b><small style={{display:'block',color:'var(--muted)',marginTop:3}}>{item.coding}</small></span><b className={item.free?'green-text':'setting-status'}>{item.free?'FREE / LIMITS':'API'}</b></div>)}<div className="setting-row"><span>Groq API</span><b className="setting-status">{providerStatuses.groq?.configured?'Ключ настроен':'Не подключён'}</b></div><div className="setting-row"><span>OpenRouter API</span><b className="setting-status">{providerStatuses.openrouter?.configured?'Ключ настроен':'Не подключён'}</b></div>{['cerebras','mistral','together','sambanova','deepseek','qwen','nvidia'].map(id=><div className="setting-row" key={id}><span>{({cerebras:'Cerebras',mistral:'Mistral',together:'Together AI',sambanova:'SambaNova',deepseek:'DeepSeek',qwen:'Qwen / Alibaba Cloud',nvidia:'NVIDIA NIM'})[id]} API</span><b className="setting-status">{providerStatuses[id]?.configured?'Ключ настроен':'Не подключён'}</b></div>)}<div className="setting-row"><span>Ollama · локально</span><b className="setting-status">{providerStatuses.ollama?.enabled?'Разрешён сервером':'Ожидает включения'}</b></div><p>Локальная модель работает на твоём ПК и не отправляет исходники в облако. Для облачных провайдеров проверь правила доступа, конфиденциальность и текущие лимиты; секреты не вставляй в чат или интерфейс.</p></div>
            <div className="panel settings-card"><h3>Подтверждения</h3><p>Ручное подтверждение остаётся обязательным для результатов этапов и важных изменений.</p><div className="setting-row"><span>Human approval gate</span><b className="green-text">Включён</b></div></div>
          </>}
        </div>
        <nav className="mobile-tabbar" aria-label="Основная навигация">
          {[{id:'overview',label:'Главная',icon:LayoutDashboard},{id:'team',label:'Команда',icon:Users},{id:'chat',label:'Чат',icon:MessageSquare},{id:'tasks',label:'Задачи',icon:TerminalSquare}].map(item=><button key={item.id} className={section===item.id?'mobile-tab active':'mobile-tab'} onClick={()=>{setSection(item.id);setMobileMore(false)}}><item.icon size={19}/><span>{item.label}</span></button>)}
          <button className={mobileMore || ['tester','approvals','activity','settings'].includes(section)?'mobile-tab active':'mobile-tab'} onClick={()=>setMobileMore(value=>!value)}><Settings2 size={19}/><span>Ещё</span></button>
        </nav>
        {mobileMore&&<><button className="mobile-more-scrim" aria-label="Закрыть меню" onClick={()=>setMobileMore(false)}/><div className="mobile-more-menu">{[{id:'tester',label:'Тестирование',icon:ShieldCheck},{id:'approvals',label:'Подтверждения',icon:Check},{id:'activity',label:'Активность',icon:Activity},{id:'settings',label:'Настройки',icon:Settings2}].map(item=><button key={item.id} onClick={()=>{setSection(item.id);setMobileMore(false)}}><item.icon size={18}/><span>{item.label}</span>{item.id==='approvals'&&approvals.length>0&&<i>{approvals.length}</i>}</button>)}</div></>}
        <footer><span>NEXUS <b>v0.1.0</b></span><span>BUILT FOR HUMAN-LED AI TEAMS</span></footer>
      </main>
    </div>
  );
}

function Stat({icon:Icon,label,value,sub}) { return <div className="stat"><div className="stat-top"><span>{label}</span><Icon size={16}/></div><strong>{value}</strong><small>{sub}</small></div> }
function AgentCard({agent:a,expanded}) { return <div className="agent-card"><div className="agent-top"><div className={'agent-avatar '+a.color}><Bot size={19}/></div><span className={'status '+(a.status==='Работает'?'working':a.status==='Ожидает'?'waiting':'free')}><i/>{a.status}</span></div><h3>{a.name}</h3><p>{a.role}</p><div className="agent-task">{a.task}</div><div className="agent-bottom"><span>{a.model}</span><span className="agent-id">AGENT / {a.id.toUpperCase()}</span></div>{expanded&&<div className="agent-note">Агент создан как роль. Реальный запуск модели ещё не настроен.</div>}</div> }
function TaskRow({task:t,expanded}) { return <div className="task-row"><div className={'task-check '+(t.status==='done'?'checked':'')}>{t.status==='done'&&<Check size={13}/>}</div><div className="task-main"><b>{t.title}</b>{expanded&&<p>{t.desc}</p>}<span>{t.owner} · {t.priority}</span></div><span className={'task-status '+t.status}>{t.status==='done'?'Готово':t.status==='progress'?'В работе':'В очереди'}</span></div> }
function PageHead({title,desc,action}) { return <div className="page-head"><div><div className="eyebrow"><Sparkles size={13}/> NEXUS WORKSPACE</div><h1>{title}<span>.</span></h1><p>{desc}</p></div>{action}</div> }
function ActivityItem({title,detail,color}) { return <div className="activity-item"><div className={'activity-marker '+color}/><div><b>{title}</b><p>{detail}</p></div></div> }

export default App;