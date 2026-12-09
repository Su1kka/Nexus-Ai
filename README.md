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

**Important:** chat messages, tasks, and approval decisions now use the local API and persist in a JSON file. No external model calls are implemented. Provider environment variables are only detected; they are not used to send prompts. Agent cards are role placeholders. Do not expose the API server to the public internet: it currently has no authentication and binds to `127.0.0.1` by default.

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

- `GET /api/health` — server status and provider-configured booleans (never returns secrets)
- `GET /api/state` — current messages, tasks, approvals, and activity
- `POST /api/messages` — add a shared-room message
- `POST /api/tasks` — create a task
- `PATCH /api/tasks/:id` — update task status or owner
- `POST /api/approvals` — create an approval request
- `POST /api/approvals/:id/decision` — record an approved/rejected decision

## Server configuration

Copy `.env.example` to `.env` for local configuration. Provider variables are placeholders only at this stage:
- `OPENAI_API_KEY`
- `ANTHROPIC_API_KEY`
- `GEMINI_API_KEY`

Never commit `.env`, API keys, passwords, or other secrets. Do not put provider credentials in browser code. API usage may incur charges or be subject to free-tier limits; ordinary ChatGPT, Claude, or Gemini web-chat subscriptions are not automatically API credentials.

## Planned milestones

1. Connect the frontend to the local API and persist UI state.
2. Add authentication and authorization before any remote deployment.
3. Define agent orchestration contracts and shared project memory.
4. Implement server-side provider adapters with timeouts, quotas, and clear cost controls.
5. Add GitHub operations behind explicit approval gates.
6. Add automated API tests, audit logging, and deployment hardening.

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
