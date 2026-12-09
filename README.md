# NEXUS AI — Command Center

NEXUS is a human-led workspace for coordinating AI agents. The current milestone is a **frontend prototype** built with React and Vite.

## Current status

The interface includes:
- Overview dashboard and agent role cards
- Agent roster: Architect, Developer, Reviewer, Tester
- Shared demo chat
- Task list with local UI state
- Approval queue
- Activity log
- Model selector (ChatGPT / Claude / Gemini / manual mode)

**Important:** model providers are not connected yet. The chat does not call external models, the agent cards are role placeholders, and UI state is not persisted. Selecting a model does not authenticate or connect an account.

## Run locally

Requirements: Node.js 20 or newer and npm.

```bash
npm install
npm run dev
```

Open the local URL printed by Vite (usually http://localhost:5173).

To create a production build:

```bash
npm run build
npm run preview
```

## Planned architecture

The next milestones are:
1. Define the backend and agent orchestration contracts.
2. Add server-side provider adapters for OpenAI, Anthropic, and Gemini.
3. Store provider credentials only on the server, never in browser code.
4. Add persistent project state, task ownership, and shared memory.
5. Add GitHub operations behind explicit approval gates.
6. Add audit logging, error handling, and automated tests.

Provider API usage may incur charges or be subject to free-tier limits. Ordinary ChatGPT, Claude, or Gemini web-chat subscriptions are not automatically API credentials.

## Project principles

- Human remains the project lead.
- Important file changes and Git operations require approval.
- Keep experiments on feature branches; do not change `main` without explicit approval.
- Never commit API keys, passwords, or other secrets.
- Clearly distinguish simulated UI behavior from real agent execution.

## Tech stack

- React 18
- Vite 6
- lucide-react
