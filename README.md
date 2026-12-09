# NEXUS AI — Command Center

NEXUS is a human-led workspace for coordinating AI agents. The current milestone is a React/Vite workspace connected to a small local Node.js API.

## Current status

### Frontend
- Overview dashboard and agent role cards
- Agent roster: Architect, Developer, Product Analyst, Reviewer, Tester
- Shared demo chat, task list, approval queue, and activity log
- Model selector (OpenAI / Claude / Gemini / Groq / OpenRouter / Cerebras / Mistral / Together AI / SambaNova / DeepSeek / Qwen / NVIDIA NIM / local Ollama)

### Local API foundation
- Node.js HTTP server with health and state endpoints
- JSON-backed local persistence for messages, tasks, approvals, and activity
- API routes for creating messages/tasks/approvals and recording approval decisions
- Vite development proxy for `/api`
- Provider readiness indicators based on server-side environment variables

**Important:** chat messages, tasks, and approval decisions use the local API and persist in a JSON file. Server-side adapters for OpenAI, Anthropic, Gemini, Groq, OpenRouter, Cerebras, Mistral, Together AI, SambaNova, DeepSeek, Alibaba Cloud Qwen, NVIDIA NIM and Ollama are implemented, with editable server-persisted timeout, output-token, prompt-size, and per-provider requests-per-minute limits. Real model requests are disabled by default and require both a provider key and `NEXUS_ENABLE_PROVIDER_CALLS=true`. The browser never receives provider keys. The live orchestrator now calls five roles sequentially (Architect, Developer, Product Analyst, Reviewer, Tester). Each role can be assigned its own provider and model; assignments are persisted server-side and every structured result enters the approval queue. Developer output is a proposed change plan only; the workspace proposal API can store bounded file contents for review, but approval only marks the proposal as accepted for manual application and does not edit files or GitHub. The older preview endpoint remains available for simulated planning. Do not expose the API server to the public internet: it has no authentication and binds to `127.0.0.1` by default.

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
- `POST /api/orchestrator/live-run` — sequentially run Architect, Developer, Product Analyst, Reviewer, and Tester using per-role provider/model assignments; each result enters the approval queue
- `PUT /api/settings/agents` — validate and persist independent provider/model assignments for each agent role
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
- `DEEPSEEK_API_KEY`
- `DASHSCOPE_API_KEY` (Alibaba Cloud Model Studio / Qwen)
- `NVIDIA_API_KEY` (NVIDIA NIM)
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


## Approved GitHub branch publishing

NEXUS can publish an explicitly approved file proposal to a dedicated branch. It never pushes directly to the configured base branch.

Configure these variables in the **server environment only** (never in browser code or committed files):

- `NEXUS_GITHUB_TOKEN`: fine-grained GitHub token with **Contents: Read and write** access to the target repository.
- `NEXUS_GITHUB_REPOSITORY`: repository in `owner/name` format.
- `NEXUS_GITHUB_BASE_BRANCH`: base branch to branch from (defaults to `main`).

The workflow is: generate proposal → inspect diff → approve proposal in NEXUS → explicitly choose **Create branch**. NEXUS re-reads the base branch and verifies each proposed file still matches its original content before creating a commit and a branch named `nexus/approved-...`. If the source changed, the proposal is rejected as stale and no branch is created. GitHub Actions can then run the repository checks on the new branch.

GitHub publishing remains unavailable until server-side configuration is present. Do not paste tokens into chat, the UI, or repository files. The API is intended for local use on `127.0.0.1`; do not expose it publicly without authentication.


## Tester: local checks and repair handoff

Open **Тестирование** in the NEXUS UI and run the fixed check sequence:

1. Node syntax checks for the server and build configuration.
2. API and module tests via Node's test runner.
3. Production frontend build via Vite.

The server executes only fixed argument arrays with `shell: false`; models cannot supply shell commands. Each process has a timeout and captured output is truncated before storage. Failed reports can be sent to Developer through a selected provider. Developer receives the report plus a bounded read-only repository snapshot and may create a normal file proposal for review. No files are changed by the Tester or Developer handoff itself.

GitHub Actions also runs on `nexus/**` proposal branches, so a published proposal receives the same CI workflow as the development branch.


## Coding model catalog

NEXUS includes a curated catalog of coding-capable models and three additional adapters:

- **Ollama (local):** Qwen3.5 9B / 4B, Qwen2.5-Coder 7B / 3B and DeepSeek-Coder 6.7B. Runs on the machine hosting the NEXUS backend; no hosted model key is needed. Qwen3.5 9B Q4 is about 6.6–7.6 GB on the Ollama library, making it a practical first choice for a 12 GB GPU. Ollama itself must be installed and running.
- **Groq:** OpenAI-compatible API adapter with GPT-OSS 120B, GPT-OSS 20B and Qwen 3.8 27B entries. Actual free-tier limits and model availability are controlled by Groq and can change.
- **OpenRouter:** OpenAI-compatible API adapter with its dynamic free router and selected free model IDs. The free catalog changes frequently; a model can be unavailable even if it remains in the saved catalog.

The model catalog is exposed at `GET /api/models/catalog`. Provider credentials stay in server environment variables: `GROQ_API_KEY` and `OPENROUTER_API_KEY`. Local Ollama uses `NEXUS_OLLAMA_BASE_URL` and does not require a key. All model calls remain disabled unless `NEXUS_ENABLE_PROVIDER_CALLS=true`.

**Free does not mean unlimited or guaranteed:** cloud providers apply their own rate limits and eligibility rules. NEXUS labels free-tier options as changeable and does not silently switch to paid models. Do not send private source code, passwords, tokens, or personal data to a hosted provider unless its data-use terms are understood. The local Ollama route is the privacy-first option.


When NEXUS runs on a remote cloud server, the local Ollama adapter points to that server's loopback interface, not the user's PC. Use the local adapter only when the NEXUS backend and Ollama are running on the same machine; do not expose an unauthenticated local service to the public internet.


## Additional cloud providers

NEXUS also includes OpenAI-compatible server-side adapters for Cerebras, Mistral, Together AI, SambaNova, DeepSeek, Alibaba Cloud Qwen and NVIDIA NIM. The curated catalog includes Cerebras GPT-OSS/Qwen entries, Mistral models, Together GPT-OSS, SambaNova GLM/GPT-OSS, DeepSeek Flash/V4 Pro, Qwen Plus/Max and NVIDIA NIM hosted models. These are **not marked as permanently free**: provider trials, credits, model availability and pricing vary by account and can change. Configure credentials only in the backend environment: `DEEPSEEK_API_KEY`, `DASHSCOPE_API_KEY` and `NVIDIA_API_KEY` for the new adapters. Provider calls remain disabled unless `NEXUS_ENABLE_PROVIDER_CALLS=true`; NEXUS does not automatically fall back to a paid provider.



## NEXUS Bridge: agent reports for the ChatGPT supervisor

NEXUS can publish structured agent and test reports into a dedicated GitHub inbox branch. This gives the ChatGPT GitHub connection a durable place to read completed work, diffs summaries, test outcomes, failures, and review requests without exposing provider keys.

Configure these server-only Render environment variables:

- `NEXUS_GITHUB_TOKEN`: fine-grained GitHub token with **Contents: Read and write** permission for this repository. No provider/API key is needed.
- `NEXUS_GITHUB_REPOSITORY`: `Su1kka/Nexus-Ai`.
- `NEXUS_BRIDGE_BRANCH`: optional; defaults to `nexus-bridge-inbox`.
- `NEXUS_BRIDGE_BASE_BRANCH`: optional; defaults to `nexus-initial-build`.

The bridge creates its own inbox branch on first use and writes reports under `nexus-bridge/inbox/`. It does not write reports to the Render deployment branch, does not modify `main`, and does not execute agent-provided shell commands. Keep the GitHub token in Render Environment only; never paste it into chat or commit it.

Authenticated API:
- `GET /api/bridge/status` — connection state and inbox counters, without secrets.
- `GET /api/bridge/reports` — recent local report history.
- `POST /api/bridge/reports` — submit a structured report.
- Completed/failed test runs, individual model calls, and live orchestrator runs are automatically recorded. If GitHub is not configured or unavailable, reports remain in the local inbox and are marked as not published.

**Important integration boundary:** GitHub is a durable handoff channel, not a way to inject unsolicited messages into an already-open ChatGPT conversation. The supervisor can read the inbox through its connected GitHub tools when the conversation is active and asked to check NEXUS; automatic wake-up of this exact chat is not supported by this bridge.

## Private web deployment (Render)

The Node server serves both the built Vite app and the API from the same origin. The hosted app requires owner authentication; production startup refuses to run unless both secrets are configured.

1. In Render, choose **New → Blueprint** and connect this repository.
2. Select the `nexus-initial-build` branch (or merge it to the deployment branch only after reviewing it).
3. Render reads `render.yaml`. Set `NEXUS_ACCESS_PASSWORD` in the service environment to a unique password of at least 14 characters. Render generates `NEXUS_SESSION_SECRET` automatically.
4. Deploy. Open the generated `.onrender.com` address and sign in.
5. On iPhone, open the address in Safari → Share → Add to Home Screen.

Authentication uses an HttpOnly, Secure (in production), SameSite=Strict signed session cookie with a seven-day expiry and a basic per-IP login attempt limit. All API routes except the login/session bootstrap require a valid session. Mutating API requests reject cross-origin browser requests. Provider calls remain disabled by default.

**Free Render services have ephemeral storage and may sleep when idle.** The current JSON state file can be lost on restart/redeploy, and the first request after idle may be slow. Do not treat the free service as durable storage; a persistent database/disk is a later milestone. No provider/API keys are required to deploy the interface.
