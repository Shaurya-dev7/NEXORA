# NEXORA Deployment & Base Sepolia Cutover Runbook

> **Commercial Fee Reminder (`PRD.md` §15 / `TECHNICAL.md` §16):**
> Before collecting the **1.5% (`150` bps) platform fee** commercially in production, migrate the frontend from Vercel Hobby to **Cloudflare Pages** (commercial-use free tier) or a paid Vercel Pro plan.

---

## 1. Architecture Summary ($0 MVP / Base Sepolia Testnet)

| Component | Target Host | Notes |
| --- | --- | --- |
| Smart Contract (`NexoraEscrow.sol`) | Base Sepolia (`chainId: 84532`) | Non-upgradeable USDC (`0x036CbD53842c5426634e7929541eC2318f3dCF7e`) escrow |
| PostgreSQL (`16.x`) | Neon Serverless PostgreSQL | Pooled `DATABASE_URL` (`?sslmode=require&pgbouncer=true`) + unpooled `DIRECT_URL` |
| Backend API & Indexer | Render Free Web Service (`render.yaml`) | `npx prisma migrate deploy && npm run start`; `/health` checks DB + RPC |
| Automated Technical Referee | GitHub Actions (`nexora-referee.yml`) | Isolated `--network=none` container, zero LLM, deterministic bps score |
| Frontend UI | Cloudflare Pages / Vercel (`frontend/vercel.json`) | Privy App + Wagmi locked to Base Sepolia (`84532`), route-scoped Web3 bundle |

---

## 2. Smart Contract Deployment (`contracts/` -> Base Sepolia)

Ensure `contracts/` passes all checks before broadcasting:

```bash
cd contracts
forge test -vvv
forge coverage --report summary
```

Set the required deployment environment variables (use a funded Base Sepolia deployer key — **never commit private keys**):

```bash
export BASE_SEPOLIA_RPC_URL="https://base-sepolia.g.alchemy.com/v2/<YOUR_ALCHEMY_KEY>"
export BASESCAN_API_KEY="<YOUR_BASESCAN_KEY>"

export USDC_CONTRACT_ADDRESS="0x036CbD53842c5426634e7929541eC2318f3dCF7e"
export NEXORA_ADMIN_ADDRESS="<MULTISIG_OR_ADMIN_ADDRESS>"
export NEXORA_TREASURY_ADDRESS="<TREASURY_ADDRESS>"
export NEXORA_REFEREE_SIGNER="0xA52a941a208679f75db23D5C5eb5f707Ee5be876"
export NEXORA_ARBITER_1="<ARBITER_1_ADDRESS>"
export NEXORA_ARBITER_2="<ARBITER_2_ADDRESS>"
export NEXORA_ARBITER_3="<ARBITER_3_ADDRESS>"
```

Dry-run first (no `--broadcast`), then deploy and verify on BaseScan:

```bash
# 1. Simulation dry-run
forge script script/DeployNexora.s.sol:DeployNexora \
  --rpc-url "$BASE_SEPOLIA_RPC_URL"

# 2. Live broadcast + BaseScan verification
forge script script/DeployNexora.s.sol:DeployNexora \
  --rpc-url "$BASE_SEPOLIA_RPC_URL" \
  --private-key "$DEPLOYER_PRIVATE_KEY" \
  --broadcast \
  --verify \
  --etherscan-api-key "$BASESCAN_API_KEY"
```

Record the deployed `NexoraEscrow` contract address from `contracts/broadcast/DeployNexora.s.sol/84532/run-latest.json`.

---

## 3. Database & Backend Cutover (Neon + Render)

1. Update `ESCROW_CONTRACT_ADDRESS` (Backend) and `NEXT_PUBLIC_ESCROW_CONTRACT_ADDRESS` (Frontend) to the verified Base Sepolia contract address.
2. In Render (`render.yaml`), configure all `sync: false` environment variables:
   - `DATABASE_URL` (pooled Neon URL `?sslmode=require&pgbouncer=true`)
   - `DIRECT_URL` (unpooled Neon URL `?sslmode=require`)
   - `FRONTEND_URL` (exact deployed frontend origin, e.g., `https://nexora.pages.dev`)
   - `BACKEND_PUBLIC_URL` (exact Render service URL, e.g., `https://nexora-backend.onrender.com`)
   - `BASE_RPC_URL`, `BASE_FALLBACK_RPC_URL` (optional Alchemy fallback), `ESCROW_CONTRACT_ADDRESS`, `VAULT_MASTER_KEY`, `REFEREE_PRIVATE_KEY`, `REFEREE_CALLBACK_SECRET`
   - `PRIVY_APP_ID`, `PRIVY_APP_SECRET`
   - `GITHUB_APP_ID`, `GITHUB_PRIVATE_KEY`, `GITHUB_WEBHOOK_SECRET`, `RUNNER_REPO_OWNER`, `RUNNER_REPO_NAME`
3. Deploy via Render Blueprint (`render.yaml`). Render runs:
   - Build: `npm ci && npx prisma generate && npm run build`
   - Start: `npx prisma migrate deploy && npm run start`
   - Health probe: `GET /health` (verifies Neon `SELECT 1` and Base Sepolia `eth_blockNumber`)
4. Configure GitHub App Webhook URL -> `https://<render-host>/api/v1/webhooks/github` with `GITHUB_WEBHOOK_SECRET`, and configure GitHub Actions repository secrets (`REFEREE_CALLBACK_SECRET`, `BACKEND_PUBLIC_URL`) for `nexora-referee.yml`.

---

## 4. Frontend Deployment (Cloudflare Pages / Vercel)

### Option A — Cloudflare Pages (Recommended before collecting commercial 1.5% fees)
- Root directory: `frontend` (includes `frontend/.npmrc` with `legacy-peer-deps=true` for Privy's optional Solana peer dependency tree)
- Build command: `npm ci && npm run build`
- Framework preset: `Next.js` (or `@cloudflare/next-on-pages` if targeting edge runtime; ensure `NEXT_PUBLIC_*` env vars are configured at build time).

### Option B — Vercel (Demo / Non-Commercial Testnet Only)
- Root directory: `frontend` (uses [frontend/vercel.json](frontend/vercel.json) security headers and `frontend/.npmrc`).
- Set `NEXT_PUBLIC_API_BASE_URL` (e.g. `https://<render-host>/api/v1`), `NEXT_PUBLIC_PRIVY_APP_ID`, `NEXT_PUBLIC_CHAIN_ID=84532`, `NEXT_PUBLIC_ESCROW_CONTRACT_ADDRESS`, `NEXT_PUBLIC_USDC_CONTRACT_ADDRESS`.
- Add the deployed frontend domain to **Privy Dashboard -> Allowed Origins** and Render `FRONTEND_URL`.

---

## 5. Post-Deploy Verification Checklist

- [ ] `GET https://<backend>/health` returns HTTP `200` with `database.ok === true` and `blockchainRpc.ok === true`.
- [ ] `GET https://<frontend>/receipts/<known-run-id>` renders SSR Verification Receipt without requiring login or Web3 wallet scripts.
- [ ] Privy login syncs wallet & role via `POST /api/v1/auth/sync`.
- [ ] Test escrow `DRAFT -> FUNDED -> VERIFYING -> COMPLETED` lifecycle on Base Sepolia with testnet USDC and GitHub PR webhook callback.
