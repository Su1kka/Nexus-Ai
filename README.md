# NEXUS AI — Command Center

NEXUS is a human-led workspace for coordinating AI agents. The current milestone is a React/Vite workspace connected to a small local Node.js API.

## Current status

### Frontend
- Overview dashboard and agent role cards
- Agent roster: Architect, Developer, Reviewer, Tester
- Shared demo chat, task list, approval queue, and activity log
- Model selector (ChatGPT / Claude / Gemini / manual mode)

### Local API foundation
- Node.js HTTP server with health and state endpoints
- JSON-backed local persistence for messages, tasks, approvals, and activity
- API routes for creating messages/tasks/approvals and recording approval decisions
- Vite development proxy for `/api`
- Provider readiness indicators based on server-side environment variables

**Important:** chat messages, tasks, and approval decisions use the local API and persist in a JSON file. Server-side adapters for OpenAI, Anthropic, and Gemini are implemented, with editable server-persisted timeout, output-token, prompt-size, and per-provider requests-per-minute limits. Real model requests are disabled by default and require both a provider key and `NEXUS_ENABLE_PROVIDER_CALLS=true`. The browser never receives provider keys. The live orchestrator now calls the four roles sequentially through the selected provider and queues each structured result for human approval. Developer output is a proposed change plan only; the workspace proposal API can store bounded file contents for review, but approval only marks the proposal as accepted for manual application and does not edit files or GitHub. The older preview endpoint remains available for simulated planning. Do not expose the API server to the public internet: it has no authentication and binds to `127.0.0.1` by default.

## Run locally

Requirements: Node.js 20 or newer and npm.

```bash
npm install
npm run dev
```

This starts the Vite UI and the local API server. Open the Vite URL printed in the terminal (usually http://localhost:5173). The API health endpoint is available through the Vite proxy at `/api/health`.

To build the frontend:

```bash
npm run build
```

To run only the API server:

```bash
npm run start
```

The API listens on `127.0.0.1:8787` by default and stores local state in `data/state.json`.

## API routes

- `GET /api/health` — server status and provider configured/enabled flags (never returns secrets)
- `POST /api/agents/execute` — run one role prompt through an explicitly enabled server-side provider
- `POST /api/orchestrator/live-run` — sequentially run Architect, Developer, Reviewer, and Tester using the selected provider; each result enters the approval queue
- `POST /api/workspace/proposals` — store a bounded Developer file proposal in the approval queue (proposal approval does not write to GitHub or the local filesystem)
- `GET /api/workspace/proposals` and `GET /api/workspace/proposals/:id` — list or inspect proposed file contents
- `GET /api/settings/runtime` and `PUT /api/settings/runtime` — read and update persistent model limits
- `GET /api/state` — current messages, tasks, approvals, and activity
- `POST /api/messages` — add a shared-room message
- `POST /api/tasks` — create a task
- `PATCH /api/tasks/:id` — update task status or owner
- `POST /api/approvals` — create an approval request
- `POST /api/approvals/:id/decision` — record an approved/rejected decision

## Server configuration

Copy `.env.example` to `.env` for local configuration. Provider variables are server-only:
- `OPENAI_API_KEY`
- `ANTHROPIC_API_KEY`
- `GEMINI_API_KEY`
- `NEXUS_ENABLE_PROVIDER_CALLS=false` (keep false until you intentionally enable paid or quota-limited API usage)

Never commit `.env`, API keys, passwords, or other secrets. Do not put provider credentials in browser code. API usage may incur charges or be subject to free-tier limits; ordinary ChatGPT, Claude, or Gemini web-chat subscriptions are not automatically API credentials.

## Planned milestones

1. Connect the frontend to the local API and persist UI state.
2. Add authentication and authorization before any remote deployment.
3. Define agent orchestration contracts and shared project memory.
4. Connect live provider execution to the orchestrator and agent UI, with explicit approval and usage limits.
5. Connect approved file proposals to GitHub branch operations behind explicit approval gates.
6. Add authentication, audit logging, and deployment hardening.

## Project principles

- Human remains the project lead.
- Important file changes and Git operations require approval.
- Keep experiments on feature branches; do not change `main` without explicit approval.
- Clearly distinguish simulated UI behavior from real agent execution.

## Tech stack

- React 18
- Vite 6
- Node.js built-in HTTP server
- lucide-react
