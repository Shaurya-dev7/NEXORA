# NEXORA — Technical Architecture & Engineering Specification (`TECHNICAL.md`)

---

## 1. Document Information

```yaml
project: NEXORA
document: Technical Architecture & Engineering Specification
version: 1.0
status: Draft
last_updated: 2026-12-10
technical_owner: Founding Engineering Team
related_documents:
  - PRD.md (v1.0 — Product Requirements Document)
  - AGENTS.md (v1.0 — AI Agent Operating Instructions)
supported_software_versions:
  node: ">=20.11.0 <23.0.0"
  solidity: "0.8.24"
  foundry: "latest stable (forge, cast, anvil)"
  nextjs: "14.2.x (App Router)"
  postgresql: "16.x (Neon Serverless)"
```

---

## 2. Technology Stack

No alternative frameworks, ORMs, or smart-contract toolchains may be introduced without an approved Architecture Decision Record (ADR).

| Category | Technology | Version | Purpose | Usage | Key Dependencies | Restrictions |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Frontend** | Next.js (TypeScript) | `14.2.x` | Full-stack React UI & SSR | `frontend/` | `react`, `tailwindcss`, `wagmi`, `viem`, `@tanstack/react-query` | App Router only; no Pages Router. |
| **Backend** | Node.js + Fastify (TypeScript) | `20.x` / `4.x` | Webhook listener, Vault API, Receipt Relayer | `backend/` | `zod`, `prisma`, `viem`, `@octokit/app`, `pino` | Strictly stateless HTTP handlers; no heavy compute in-process. |
| **Smart Contracts** | Solidity + Foundry | `0.8.24` | Milestone Escrow, Partial Payouts & Dispute State Machine | `contracts/` | `@openzeppelin/contracts` (`5.x`) | Must use `SafeERC20` & `ReentrancyGuard`; non-upgradeable v1.0. |
| **Database** | PostgreSQL (Neon Serverless) | `16.x` | Relational storage for projects, milestones, runs & audit logs | `database/` | `prisma` (`5.x`) | Free-tier 1 GB limit for MVP; all schema changes via Prisma migrations. |
| **Authentication** | Privy SDK + GitHub OAuth | `latest` | Gasless embedded smart wallets & GitHub identity binding | `frontend/`, `backend/` | `@privy-io/react-auth`, `@privy-io/server-auth` | Must verify Privy JWTs server-side on every protected route. |
| **Sandbox / CI** | GitHub Actions | `v4` | Isolated ephemeral test execution for Automated Referee | `.github/workflows/` | `pytest`, `jest`, `forge` | Outbound network disabled during untrusted test execution. |
| **Blockchain** | Base L2 (Sepolia / Mainnet) | EVM | Low-fee USDC escrow custody & settlement | `contracts/`, `backend/` | `viem`, Alchemy / Coinbase RPC | USDC (6 decimals) only in v1.0. |
| **AI/ML** | None (v1.0) | N/A | Explicitly excluded from payout verification in v1.0 | N/A | N/A | LLMs are prohibited from signing receipts or deciding payouts. |
| **Testing** | Vitest, Playwright, Foundry | Latest | Unit, integration, E2E, and Solidity fuzz testing | `tests/`, `contracts/test/` | `supertest`, `forge-std` | 100% branch coverage required on smart-contract state transitions. |
| **Hosting** | Vercel / Cloudflare Pages & Render | Free Tier | Zero-cost MVP deployment | Cloud | GitHub CI/CD | Move frontend to Cloudflare Pages before commercial fee collection. |

---

## 3. System Architecture

### Architectural Pattern
NEXORA uses a **Hybrid Off-Chain Execution / On-Chain Settlement Architecture**:
* **On-Chain (Base L2):** Custody of USDC, immutable milestone commitments (spec/test hashes), ECDSA receipt verification, challenge window timers, partial payout math, and 4-layer dispute resolution.
* **Off-Chain (Backend + GitHub Actions):** GitHub webhook ingestion, encrypted hidden test vault, isolated sandbox test execution, weighted score calculation, and ECDSA receipt signing.

### High-Level System Diagram

```text
+------------------+       +---------------------+
|  Client / Dev /  |       |   GitHub Platform   |
|     Arbiter      |       | (Repos, PRs, Hooks) |
+--------+---------+       +----+-----------+----+
         |                      |           ^
         | HTTPS (Privy JWT)    | Webhook   | PR Comment &
         v                      | (HMAC)    | Actions Dispatch
+------------------+            |           |
| Next.js Frontend |            v           |
| (Vercel / CF)    |       +----------------+----+
+--------+---------+       |  Fastify Backend    |
         | REST API        |  (Render Service)   |
         +---------------->|  - Auth / Escrow    |
                           |  - Hidden Vault     |
                           |  - Receipt Signer   |
                           +----+-----------+----+
                                |           |
                 +--------------+           +----------------+
                 | SQL (Prisma)                              | JSON-RPC (viem)
                 v                                           v
      +---------------------+                     +---------------------+
      |  Neon PostgreSQL    |                     |  Base L2 Blockchain |
      |  (Metadata, Logs,   |                     |  NexoraEscrow.sol   |
      |   Encrypted Vault)  |                     |  + USDC (ERC-20)    |
      +---------------------+                     +---------------------+
```

### System Boundaries & Responsibilities
* **Frontend:** Wallet connection, USDC approval/deposit signing, milestone creation UI, dispute/split negotiation UI, and public Verification Receipt viewer. Never holds Referee signing keys or decrypts hidden tests.
* **Backend:** Validates GitHub webhooks, manages AES-256-GCM encrypted hidden tests, dispatches GitHub Actions referee jobs, signs verified score payloads with the Referee ECDSA key, and indexes on-chain events.
* **GitHub Actions Sandbox:** Pulls untrusted developer commit + decrypted hidden tests in memory/ephemeral runner, executes tests offline, and returns structured JSON results.
* **Base Smart Contract:** Single source of truth for financial state. Rejects any payout lacking a valid Referee signature, mutual settlement, deadline expiry, or Arbiter Multisig ruling.

---

## 4. Project Directory Structure

```text
nexora/
│
├── contracts/                  # Solidity smart contracts (Foundry)
│   ├── src/
│   │   ├── NexoraEscrow.sol    # Core milestone escrow & dispute state machine
│   │   └── interfaces/         # IArbitrator.sol, IERC20.sol
│   ├── test/                   # Foundry unit & fuzz tests
│   ├── script/                 # Base Sepolia / Mainnet deployment scripts
│   └── foundry.toml
│
├── backend/                    # Fastify TypeScript API & Referee Orchestrator
│   ├── src/
│   │   ├── index.ts            # Application entry point
│   │   ├── routes/             # HTTP route definitions (no business logic)
│   │   ├── controllers/        # Request parsing & response formatting
│   │   ├── services/           # Core business logic (escrow, vault, referee, signer)
│   │   ├── repositories/       # Prisma database access layer
│   │   ├── middleware/         # Privy JWT auth, HMAC webhook verifier, rate limiter
│   │   ├── schemas/            # Zod validation schemas
│   │   └── utils/              # Crypto (AES-256-GCM, ECDSA), logger, error classes
│   ├── prisma/
│   │   ├── schema.prisma       # Authoritative DB schema
│   │   └── migrations/         # Versioned SQL migrations
│   └── package.json
│
├── frontend/                   # Next.js 14 App Router UI
│   ├── src/
│   │   ├── app/                # App Router pages & layouts
│   │   ├── components/
│   │   │   ├── ui/             # Reusable primitives (Button, Modal, Badge)
│   │   │   ├── escrow/         # Milestone cards, funding stepper, split negotiator
│   │   │   └── receipt/        # Public tamper-evident Verification Receipt viewer
│   │   ├── hooks/              # wagmi contract hooks & React Query hooks
│   │   ├── lib/                # API client, wagmi/Privy config, ABIs
│   │   └── styles/             # Tailwind CSS & design tokens
│   └── package.json
│
├── referee-runner/             # GitHub Actions reusable workflow & scoring scripts
│   ├── run-tests.sh            # Isolated test runner (pytest/jest/foundry)
│   └── calculate-score.ts      # Weighted basis-point score calculator
│
├── tests/                      # Cross-system E2E tests (Playwright)
├── .github/workflows/          # CI/CD and Referee execution workflows
├── .env.example                # Documented environment variables (no secrets)
├── PRD.md
├── TECHNICAL.md
└── AGENTS.md
```

* **Rule:** Business logic must **never** live in `routes/`, `controllers/`, or React UI components (`components/ui/`). All domain rules belong in `backend/src/services/` or `contracts/src/`.

---

## 5. Frontend Architecture

### Application Structure
* **Framework:** Next.js 14 (App Router) with TypeScript strict mode.
* **Rendering Strategy:** Server Components for public Verification Receipt pages (`/receipts/[id]`) for SEO and fast loads; Client Components (`"use client"`) for wallet-connected dashboards and interactive modals.
* **Routing:**
  * `/` — Landing & quick receipt lookup.
  * `/dashboard` — Active escrows (Client & Developer views).
  * `/escrows/new` — Multi-step milestone & test-vault creator.
  * `/escrows/[id]` — Milestone state machine, countdown timers, test logs, and dispute controls.
  * `/arbiter` — Restricted 2-of-3 Technical Arbiter evidence & ruling panel.

### State Management
* **Server State:** `@tanstack/react-query` for all REST API data and polling active Referee runs.
* **Blockchain State:** `wagmi` + `viem` hooks (`useReadContract`, `useWriteContract`, `useWaitForTransactionReceipt`) for live Base L2 balances and escrow states.
* **Local UI State:** React `useState` / `useReducer` for multi-step forms and modals. No Redux or heavy global store required.

### UI Engineering & Performance
* **Design System:** Tailwind CSS with semantic design tokens (neutral slate palette, monospace fonts for hashes/commit SHAs, high-contrast status badges).
* **Accessibility:** WCAG 2.1 AA compliant; all modals trap focus and support `Escape` dismissal.
* **Performance:** Dynamic imports (`next/dynamic`) for heavy code-diff viewers and wallet modals; strict bundle budget under 250 KB gzipped for initial dashboard load.

---

## 6. Backend Architecture

### Layered Flow
```text
HTTP Request -> Middleware (Auth/HMAC/RateLimit) -> Router -> Controller (Zod) -> Service -> Repository (Prisma) -> PostgreSQL
                                                                                   |
                                                                                   +-> External (GitHub API / Base RPC)
```

* **Entry Point (`src/index.ts`):** Initializes Fastify, registers CORS, Helmet, Pino logger, error handler, and routes.
* **Controllers:** Parse and validate inputs with Zod, invoke a single Service method, and return standardized JSON envelopes.
* **Services:**
  * `EscrowService`: Orchestrates milestone metadata, spec hashing, and on-chain event syncing.
  * `VaultService`: Encrypts/decrypts hidden test archives using AES-256-GCM with per-milestone IVs.
  * `RefereeService`: Processes GitHub webhooks, triggers GitHub Actions runs, computes weighted `scoreBps`, and invokes `SignerService`.
  * `SignerService`: Generates EIP-712 / ECDSA signatures bound to `(chainId, contractAddress, milestoneId, commitHash, scoreBps, nonce)`.
* **Async Processing:** On Render's free tier, webhook handlers validate HMAC signatures, persist the job to PostgreSQL, return HTTP `202 Accepted` immediately, and dispatch the GitHub Actions workflow asynchronously.

---

## 7. Database Architecture

### Entity Relationship Summary
* `users` (1) $\leftrightarrow$ (N) `escrows` (as `client_id` or `developer_id`)
* `escrows` (1) $\leftrightarrow$ (N) `milestones`
* `milestones` (1) $\leftrightarrow$ (1) `test_vaults`
* `milestones` (1) $\leftrightarrow$ (N) `referee_runs`
* `milestones` (1) $\leftrightarrow$ (N) `disputes`

### Core Tables

1. **`users`**: `id` (UUID PK), `privy_did` (UNIQUE), `github_id` (UNIQUE), `github_username`, `email`, `wallet_address` (UNIQUE, lowercase hex), `role` (`USER` | `ARBITER` | `ADMIN`), `created_at`.
2. **`escrows`**: `id` (UUID PK), `onchain_escrow_id` (BIGINT UNIQUE), `client_id` (FK), `developer_id` (FK), `repo_full_name` (e.g., `org/repo`), `repo_installation_id`, `chain_id` (INT, default `84532` Sepolia / `8453` Base), `created_at`.
3. **`milestones`**: `id` (UUID PK), `escrow_id` (FK), `onchain_milestone_id` (BIGINT UNIQUE), `title`, `amount_usdc_units` (BIGINT, 6 decimals), `min_floor_bps` (INT, 5000–10000), `challenge_window_sec` (INT, default `172800`), `deadline_at` (TIMESTAMP), `spec_hash` (CHAR 66), `public_tests_hash` (CHAR 66), `hidden_tests_hash` (CHAR 66), `status` (ENUM matching smart contract states), `updated_at`.
4. **`test_vaults`**: `id` (UUID PK), `milestone_id` (FK UNIQUE), `runner_type` (`PYTEST` | `JEST` | `FOUNDRY`), `weights_json` (JSONB), `encrypted_hidden_blob` (BYTEA), `iv` (BYTEA), `auth_tag` (BYTEA), `purged_at` (TIMESTAMP NULL).
5. **`referee_runs`**: `id` (UUID PK), `milestone_id` (FK), `commit_sha` (CHAR 40), `pr_number` (INT), `status` (`QUEUED` | `RUNNING` | `PASSED` | `FAILED` | `TIMEOUT`), `score_bps` (INT), `sanitized_log` (TEXT), `receipt_nonce` (BIGINT), `referee_signature` (TEXT), `tx_hash` (CHAR 66 NULL), `created_at`.
6. **`disputes`**: `id` (UUID PK), `milestone_id` (FK), `layer` (`NEGOTIATION` | `ARBITRATION_DEPOSIT` | `ARBITRATION_ACTIVE` | `RESOLVED`), `proposed_dev_bps` (INT), `proposed_by` (FK), `client_staked` (BOOLEAN), `dev_staked` (BOOLEAN), `ruling_evidence_hash` (CHAR 66 NULL), `resolved_at` (TIMESTAMP NULL).

* **Indexing:** Unique composite index on `referee_runs(milestone_id, commit_sha)` to enforce webhook idempotency; B-tree indexes on `milestones(status, deadline_at)` and `users(wallet_address)`.
* **Transactions:** All state-syncing updates (e.g., marking a milestone `COMPLETED` and recording `tx_hash`) execute inside Prisma `$transaction` blocks.

---

## 8. API Architecture & Specifications

* **Base Path:** `/api/v1`
* **Response Envelope:**
  * Success: `{ "success": true, "data": { ... }, "meta": { "requestId": "..." } }`
  * Error: `{ "success": false, "error": { "code": "ERROR_CODE", "message": "..." } }`

### Core Endpoints

| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/auth/sync` | Privy JWT | Syncs Privy user & GitHub OAuth profile into `users`. |
| `POST` | `/api/v1/escrows` | Privy JWT | Creates draft escrow, hashes spec, encrypts hidden test vault. |
| `GET` | `/api/v1/escrows/:id` | Privy JWT | Fetches escrow, milestones, and sanitized run history. |
| `POST` | `/api/v1/webhooks/github` | GitHub HMAC | Receives PR/push events, deduplicates, triggers Referee run (`202 Accepted`). |
| `POST` | `/api/v1/referee/bundle/:runId` | Internal Secret (HMAC) | Single-use (`QUEUED -> RUNNING`) decrypted hidden test bundle release to pre-sandbox runner. |
| `POST` | `/api/v1/referee/callback` | Internal Secret (HMAC) | Receives sandbox results from GitHub Actions, signs ECDSA receipt. |
| `GET` | `/api/v1/receipts/:runId` | Public | Returns tamper-evident Verification Receipt for public audit. |
| `POST` | `/api/v1/disputes/:milestoneId/evidence` | Privy JWT | Pins dispute evidence hash for Arbiters. |
| `GET` | `/api/v1/disputes/arbiter/queue` | Privy JWT (`ARBITER` \| `ADMIN`) | Lists disputed milestones, GitHub diff links, and sanitized logs for arbitration review. |
| `GET` | `/api/v1/disputes/:milestoneId/vault-source` | Privy JWT (`ARBITER` only) | Confidential read-only hidden test inspection strictly in `ARBITRATION_ACTIVE` (`Cache-Control: no-store`, audit-logged). |

* **Rate Limiting:** 100 requests/min per IP on public routes; max 10 Referee sandbox runs/hour per milestone.

---

## 9. Authentication & Authorization Architecture

* **Authentication:** Privy issues signed JWTs upon GitHub OAuth or email login and provisions an embedded smart wallet on Base. Backend middleware verifies the JWT via Privy's JWKS endpoint on every protected route.
* **Authorization Matrix:**

| Role | View Public Receipts | Create Escrow | Upload Hidden Tests | Trigger Referee (PR) | Propose Split | Resolve Layer 4 Dispute |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **Guest** | Yes | No | No | No | No | No |
| **Client (Owner)** | Yes | Yes | Own (`DRAFT` only) | No | Own | No |
| **Developer (Assigned)** | Yes | No | No | Own Repo | Own | No |
| **Technical Arbiter** | Yes | No | Read-Only (Disputed) | No | No | Yes (2-of-3 Multisig) |
| **Admin** | Yes | No | No | No | No | No (Zero custody access) |

---

## 10. External Services & Integrations

1. **Base L2 RPC (Alchemy / Coinbase CDP):** JSON-RPC via `viem`; 10s timeout, 3 retries with automatic fallback to secondary RPC URL.
2. **GitHub App & Actions API (`@octokit/app`):** Authenticates via short-lived Installation Access Tokens (RS256 JWT); 15s timeout; exponential backoff on `403`/`429` rate limits.
3. **Privy Auth & Embedded Wallets:** REST/JWKS verification; fallback allows direct MetaMask/Rabby/Coinbase Wallet connection via `wagmi`.
4. **Neon PostgreSQL:** Pooled serverless connection string (`?sslmode=require&pgbouncer=true`).

---

## 11. AI/ML Architecture (v1.0 Guardrails)

* **v1.0 Policy:** No LLMs or probabilistic ML models are deployed in the v1.0 execution or verification pipeline. All test evaluation is 100% deterministic.
* **v2.0 Extension Hook:** Future AI Spec-to-Test generation will operate as an isolated, stateless microservice that outputs draft test files requiring explicit human cryptographic sign-off before milestone funding.

---

## 12. Security Architecture

* **Smart Contract Security (`NexoraEscrow.sol`):**
  * Uses OpenZeppelin `SafeERC20`, `ReentrancyGuard`, and `ECDSA.recover` with EIP-712 typed structured data hashing (domain separator includes `chainId` and `address(this)` to prevent cross-chain/cross-contract replay).
  * Strictly follows Checks-Effects-Interactions (CEI) before every `safeTransfer`.
  * Admin role can only update the Referee signer address (behind a 48h timelock) and fee recipient—**never** withdraw or freeze user-locked USDC.
* **Encryption at Rest:** Hidden test archives are encrypted with **AES-256-GCM** using a 256-bit `VAULT_MASTER_KEY` stored in Render encrypted environment variables.
* **Sandbox Isolation:** GitHub Actions Referee jobs execute developer code inside a step with outbound network blocked (or isolated Docker `--network=none`), strict 10-minute timeout, and zero access to the Referee private key (signing happens only in the trusted Backend after receiving the verified job output).
* **Transport & Web Security:** TLS 1.3 everywhere, strict CORS whitelist (`FRONTEND_URL`), Helmet security headers, and Zod schema validation on all inputs.

---

## 13. Error Handling Architecture

* **Error Classes:** `ValidationError` (400), `UnauthorizedError` (401), `ForbiddenError` (403), `NotFoundError` (404), `ConflictError` (409), `ExternalServiceError` (502), `InternalError` (500).
* **Standardized Response:** Every error is caught by Fastify's global `setErrorHandler`, logged with a unique `requestId` (never leaking stack traces in production), and returned in the standard error JSON envelope.
* **EVM Revert Translation:** Frontend maps contract custom errors (e.g., `ScoreBelowFloor()`, `ChallengeWindowActive()`, `InvalidSignature()`) into plain-English UI alerts.

---

## 14. Performance & Scalability

* **Baseline Target:** 500 concurrent active milestones, 200 simultaneous GitHub Actions runs, 50 req/s API burst.
* **Database Optimization:** Connection pooling via Neon PgBouncer; indexed lookups on `onchain_milestone_id` and `wallet_address`.
* **Cold-Start Mitigation (Render Free Tier):** Webhook endpoint responds with `202 Accepted` immediately upon wake; frontend shows clear loading skeletons during initial API wake-up.

---

## 15. Testing Architecture

| Testing Type | Framework | Location | Requirement |
| :--- | :--- | :--- | :--- |
| **Smart Contract Unit & Fuzz** | Foundry (`forge test`) | `contracts/test/` | 100% branch coverage on state transitions, partial payout math, and dispute timeouts. |
| **Backend Unit & API** | Vitest + Supertest | `backend/src/__tests__/` | Mock GitHub/RPC calls; verify AES-256-GCM vault, HMAC checks, and ECDSA signing. |
| **Frontend Component** | Vitest + Testing Library | `frontend/src/__tests__/` | Verify wallet stepper, receipt rendering, and form validation. |
| **End-to-End (E2E)** | Playwright | `tests/e2e/` | Full Base Sepolia dry run: Fund → Push PR → Referee Pass → Payout. |
| **Static Security** | Slither + `npm audit` | CI Pipeline | Zero high/critical findings before merge. |

---

## 16. Environment & Configuration

| Variable | Purpose | Required | Sensitive |
| :--- | :--- | :---: | :---: |
| `DATABASE_URL` | Neon PostgreSQL pooled connection string | Yes | Yes |
| `VAULT_MASTER_KEY` | 32-byte hex key for AES-256-GCM hidden test encryption | Yes | Yes |
| `REFEREE_PRIVATE_KEY` | ECDSA private key used to sign Verification Receipts | Yes | Yes |
| `BASE_RPC_URL` | Primary Base Sepolia / Mainnet JSON-RPC endpoint | Yes | Yes |
| `ESCROW_CONTRACT_ADDRESS` | Deployed `NexoraEscrow.sol` address on Base | Yes | No |
| `GITHUB_APP_ID` | GitHub App identifier | Yes | No |
| `GITHUB_PRIVATE_KEY` | GitHub App PEM private key | Yes | Yes |
| `GITHUB_WEBHOOK_SECRET` | HMAC-SHA256 secret for webhook verification | Yes | Yes |
| `REFEREE_CALLBACK_SECRET` | HMAC-SHA256 secret authenticating runner bundle/callback calls | Yes | Yes |
| `RUNNER_REPO_OWNER` | GitHub owner hosting `.github/workflows/nexora-referee.yml` | Yes | No |
| `RUNNER_REPO_NAME` | GitHub repository name hosting the Referee workflow | Yes | No |
| `REFEREE_WORKFLOW_FILE` | Workflow filename for Referee dispatch (default `nexora-referee.yml`) | No | No |
| `BACKEND_PUBLIC_URL` | Public backend base URL reachable by GitHub Actions callbacks | Yes | No |
| `PRIVY_APP_ID` / `PRIVY_APP_SECRET` | Privy authentication & embedded wallet credentials | Yes | Yes |
| `NEXT_PUBLIC_API_BASE_URL` | Public backend API URL for frontend | Yes | No |

---

## 17. DevOps & Deployment Architecture

* **CI/CD (GitHub Actions):** On every PR, run `forge test`, `npm run lint`, `npm run typecheck`, and `vitest run`.
* **Frontend Deployment:** Auto-deploy `main` branch to Vercel Hobby (testnet/demo) or Cloudflare Pages (commercial production).
* **Backend Deployment:** Auto-deploy `main` branch to Render Free Web Service with health check endpoint `GET /health`.
* **Database Migrations:** Executed automatically via `npx prisma migrate deploy` during Render build/release phase.
* **Smart Contract Deployment:** Manual, hardware-wallet-signed deployment via `forge script` with Basescan source verification.

---

## 18. Logging, Monitoring & Observability

* **Logging:** Structured JSON logs via `pino` in backend (`info`, `warn`, `error`). Every HTTP request and webhook receives a `correlationId`.
* **Redaction:** `pino` redact paths strictly scrub `authorization`, `cookie`, `VAULT_MASTER_KEY`, `REFEREE_PRIVATE_KEY`, and hidden test payloads.
* **Health Endpoint:** `GET /health` verifies PostgreSQL connectivity and Base RPC liveness.

---

## 19. Dependency Management

* **Package Managers:** `pnpm` (or `npm`) with locked `package-lock.json` / `pnpm-lock.yaml`; Foundry submodules pinned to exact commit hashes.
* **Security:** Automated Dependabot alerts and weekly `npm audit` checks in CI.

---

## 20. Technical Constraints & Trade-offs

* **GitHub Actions as Sandbox (Trade-off):** Saves $100+/month in dedicated Docker/Firecracker VM hosting at MVP, at the cost of a ~15–30s runner spin-up delay and a 2,000 min/month free-tier cap on private repos.
* **Non-Upgradeable v1.0 Contract (Trade-off):** Eliminates proxy-admin rug-pull risk and simplifies audits, at the cost of requiring a fresh contract deployment for v2.0 upgrades (existing milestones finish cleanly on v1.0).
* **Render Free-Tier Cold Starts:** Acceptable for async webhooks and demos; upgrade to a $7/month always-on instance upon commercial launch.

---

## 21. Architecture Decision Records (ADRs)

### ADR-001: Off-Chain Sandbox Execution with EIP-712 On-Chain Settlement
* **Status:** Accepted
* **Context:** Running unit tests (`pytest`/`jest`) on-chain is impossible; running them inside zkVMs is too slow and expensive for v1.0.
* **Decision:** Execute tests off-chain in ephemeral GitHub Actions sandboxes and verify EIP-712 ECDSA receipts on Base L2, paired with a 48-hour challenge window.
* **Consequences:** Sub-cent settlement costs and fast iteration; requires strict protection of the Referee signing key.

### ADR-002: Base L2 + USDC as Initial Settlement Rail
* **Status:** Accepted
* **Context:** Freelancers and agencies need stable-value payouts with negligible gas fees.
* **Decision:** Deploy exclusively on Base L2 using native USDC (6 decimals).
* **Consequences:** Transaction fees stay under $0.01; avoids multi-chain liquidity fragmentation in v1.0.

### ADR-003: PostgreSQL (Neon) + Prisma ORM
* **Status:** Accepted
* **Context:** Escrow metadata, milestone states, and idempotent webhook logs require ACID relational guarantees at $0 MVP cost.
* **Decision:** Use Neon Serverless PostgreSQL with Prisma.
* **Consequences:** Strong type safety across backend services and clean migration history.

---

## 22. Technical Glossary & References

* **BPS (Basis Points):** $1\text{ bps} = 0.01\%$; $10000\text{ bps} = 100\%$. Used for all smart-contract payout and fee math to avoid floating-point errors.
* **EIP-712:** Ethereum standard for typed structured data hashing and signing.
* **CEI Pattern:** Checks-Effects-Interactions—Solidity pattern preventing reentrancy attacks.
* **References:** [OpenZeppelin Contracts v5](https://docs.openzeppelin.com/contracts/5.x/), [Foundry Book](https://book.getfoundry.sh/), [Base Network Docs](https://docs.base.org/), [Privy Docs](https://docs.privy.io/), [Fastify Docs](https://fastify.dev/).