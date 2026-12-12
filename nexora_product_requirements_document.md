# NEXORA — Product Requirements Document (PRD)

---

## 1. Document Information & Metadata

```yaml
project: NEXORA
document: Product Requirements Document (PRD)
version: 1.0
status: Draft
author: Product & Founding Engineering Team
created_date: 2026-12-10
last_updated: 2026-12-10
intended_audience:
  - Founding & Core Engineering Team (Smart Contracts, Backend, Frontend)
  - Security & Smart Contract Auditors
  - Product Designers (UI/UX)
  - AI Coding Agents & Automated Build Pipelines
  - Early Design Partners & Pilot Agencies
related_documents:
  - TECHNICAL.md (System Architecture, Smart Contract State Machine & DB Schema — Planned)
  - SECURITY.md (Threat Model, Sandbox Isolation & Audit Checklist — Planned)
  - API_SPEC.md (REST, Webhook & Signing Payload Specifications — Planned)
```

---

## 2. Executive Summary

* **What is the product?**
  **NEXORA** is a programmable smart-contract escrow platform paired with an **Automated Technical Referee** for software engineering deliverables.
* **What does it do?**
  NEXORA locks project milestone funds in USDC on a low-fee Ethereum Layer 2 network (Base) and automatically verifies code submissions—pull requests, APIs, smart contracts, and data pipelines—inside isolated execution sandboxes. When a developer's code passes the mutually agreed automated test suite, NEXORA generates a cryptographically signed **Verification Receipt** that unlocks funds on-chain after a brief challenge window.
* **What problem does it solve?**
  Global freelance engineering, cross-border software agencies, open-source bounties, and autonomous coding agents suffer from a severe trust and settlement gap: clients risk paying upfront for broken or incomplete code, developers risk non-payment or 30–60 day invoice delays, and centralized marketplaces charge 10%–20% fees while relying on slow, non-technical human dispute teams.
* **Who needs it?**
  Cross-border software agencies, independent backend/Web3/data engineers, startup CTOs hiring remote talent, open-source maintainers funding GitHub bounties, and autonomous AI coding agents that need programmable payment rails.
* **Why is it being developed?**
  Traditional payment rails cannot programmatically inspect software quality, and traditional AI verification claims fail on subjective text. By narrowing verification to **objective, binary engineering deliverables** (passing tests, build checks, API contracts) and pairing off-chain deterministic execution with on-chain settlement, NEXORA makes software payments fast, fair, and cryptographically auditable.
* **What is the expected outcome?**
  Reduce freelance/agency escrow fees from 10%–20% down to a flat **1.0%–1.5%**, cut milestone payout settlement time from weeks to minutes/hours, eliminate payment ghosting, and establish a verifiable on-chain proof-of-work reputation layer for developers and coding agents.

---

## 3. Vision & Mission

### Vision (3–5 Years)
To become the default programmable settlement and verification protocol for global software creation—powering trustless milestone payments between startups, agencies, open-source ecosystems, and autonomous AI coding agents worldwide.

### Mission (Right Now)
To ship a frictionless, low-cost smart-contract escrow and automated GitHub test referee that lets any client and developer lock USDC, verify objective code deliverables in isolated sandboxes, handle partial payouts fairly, and settle disputes without middlemen.

### Core Philosophy
1. **Verify Code, Not Promises:** Never claim to verify subjective aesthetics or unprovable AI reasoning. Only certify objective, reproducible software execution.
2. **Off-Chain Execution, On-Chain Settlement:** Heavy test execution happens off-chain in isolated containers; the blockchain is used strictly for what it excels at—custody, programmable release rules, and tamper-proof settlement.
3. **Invisible Crypto UX:** Users should be able to sign in with GitHub or email and use NEXORA without manually configuring RPCs, seed phrases, or gas tokens.
4. **Fairness by Mechanism Design:** Incentives (hidden tests, challenge windows, skin-in-the-game arbitration deposits) should deter bad actors before disputes ever occur.

### Product Principles
* **Deterministic over Probabilistic:** AI may assist in drafting test specs, but final payout decisions are driven by deterministic test execution and cryptographic signatures.
* **Zero-Cost Entry for Builders:** The MVP infrastructure must operate cleanly on free-tier developer tooling until transaction volume justifies dedicated infrastructure.
* **Auditability First:** Every spec, test suite hash, commit hash, and payout split must be permanently verifiable by both parties.

### Long-Term Positioning
NEXORA sits at the intersection of **DevOps CI/CD** and **Web3 Programmable Finance**—acting as an automated "CI-to-USDC" clearinghouse for human and AI software labor.

---

## 4. Problem Statement

### Existing Problems
1. **Mutual Counterparty Distrust:** Clients fear paying deposits to remote developers who deliver non-functional code or disappear. Developers fear investing weeks of engineering effort only for clients to stall, ghost, or invent excuses to withhold payment.
2. **Predatory Platform Fees & FX Loss:** Marketplaces like Upwork and Toptal extract 10%–20%+ in combined fees, while cross-border SWIFT/bank wires lose 3%–5% in foreign exchange spreads and take 3–7 business days to clear.
3. **Non-Technical Dispute Resolution:** When a software dispute occurs on traditional platforms, non-technical support agents review scattered chat logs and screenshots over 2–4 weeks, frequently issuing arbitrary rulings.
4. **All-or-Nothing Payment Friction:** Real software projects often end at 75%–90% completion due to shifting priorities. Existing contracts lack automated, objective mechanisms for fair partial payouts.
5. **No Payment Rails for Autonomous Agents:** AI coding agents can now open pull requests and fix bugs, but they cannot open bank accounts, pass traditional KYC, or enforce freelance contracts.

### Why Current Solutions Are Insufficient
* **Upwork / Fiverr / Freelancer:** High fees, slow payouts, no automated code/test verification, and platform lock-in.
* **Traditional Escrow (Escrow.com):** Manual release approvals, high minimum fees, no GitHub/CI integration, and no programmable partial splits.
* **Raw Smart Contracts:** Too technical for non-crypto clients, lack off-chain code execution verification, and fail when disputes require nuanced partial splits.

### Frequency & Consequences
* Cross-border freelance engineering teams face invoice delays or scope/payment friction on a **weekly to monthly** basis.
* Consequences include stalled product launches, abandoned open-source bounties, cash-flow crises for independent engineers, and wasted management hours mediating preventable disputes.

---

## 5. Target Audience & User Personas

### User Categories
* **Primary Users:** Clients (Startup CTOs, Engineering Managers, Founders) and Developers (Freelance Engineers, Dev Agencies, Open-Source Contributors).
* **Secondary Users:** Autonomous AI Coding Agents (via API/CLI), Technical Arbiters (Dispute Resolvers).
* **Administrators:** NEXORA Platform Ops & Multisig Guardians.

### Persona Profiles

| Attribute | Persona 1: Startup CTO (Client) | Persona 2: Cross-Border Agency / Freelancer (Developer) | Persona 3: OSS Maintainer / Bounty Creator | Persona 4: Technical Arbiter |
| :--- | :--- | :--- | :--- | :--- |
| **Background** | Technical founder or VP of Eng at a seed/Series A startup (US/EU) | Senior backend/Web3 engineer or 5-person dev shop (India/LatAm/Eastern Europe) | Lead maintainer of a popular open-source repo or Web3 protocol | Vetted senior software architect participating in dispute resolution |
| **Goals** | Ship backend features fast without risking upfront budget on broken code | Get paid instantly upon delivering working code with minimal fees | Attract reliable contributors to fix critical bugs and ship features | Review objective technical evidence quickly and earn arbitration fees |
| **Pain Points** | Getting ghosted, reviewing untested PRs, slow international wire transfers | 10%–20% platform cuts, 45-day net payment terms, clients moving goalposts | Low-quality PR spam, manual bounty payout accounting | Ambiguous chat-based disputes with no clear acceptance criteria |
| **Technical Knowledge** | Advanced (Git, CI/CD, APIs; beginner-to-intermediate in Web3) | Advanced (Git, testing frameworks, APIs, comfortable with wallets) | Advanced (GitHub Actions, security, Web3/USDC) | Advanced (Multi-language code review, security, architecture) |
| **Expectations** | Simple funding, clear pass/fail test reports, safety net if code is buggy | Proof that funds are locked upfront, fair hidden tests, instant USDC payout | One-click GitHub issue-to-bounty workflow with automated CI verification | Clean dashboard showing pinned spec, Git diff, and sandbox logs |
| **Usage Frequency** | Weekly (creating milestones, reviewing challenge windows) | Daily/Weekly (pushing commits, tracking test runs, withdrawing USDC) | Weekly/Monthly (funding issues, approving payouts) | Occasionally (on-demand when Layer 4 disputes escalate) |

---

## 6. Product Scope

### In Scope (MVP — v1.0)
* Smart-contract milestone escrow deployed on **Base Sepolia (testnet)** and **Base Mainnet** supporting USDC.
* GitHub OAuth & email login with embedded gasless wallets (Privy / Coinbase CDP).
* Milestone creation with pinned specification hashes, deadlines, and funding locks.
* **Automated Technical Referee** powered by GitHub Actions ephemeral runners supporting `pytest`, `jest`, and `foundry` test suites.
* Public vs. Encrypted Hidden Test Vault to prevent hardcoded test-gaming.
* Cryptographically signed (ECDSA) Verification Receipts verified on-chain.
* Weighted test-case partial payouts with configurable minimum passing floors.
* Mutual on-chain settlement negotiation (propose/accept custom basis-point splits).
* 4-Layer Dispute Resolution Ladder (Challenge Window → Settlement Negotiation → Arbitration Deposit → 2-of-3 Technical Arbiter Multisig).
* GitHub PR Status Bot commenting live test scores and receipt links.
* $0-cost MVP infrastructure compatibility (Vercel/Cloudflare Pages, Render, Neon/Turso, GitHub Actions).

### Out of Scope (Explicitly Excluded from v1.0)
* Subjective creative deliverables (UI/UX design, video editing, copywriting, marketing).
* Native mobile apps (iOS / Android).
* Multi-chain deployments beyond Base (e.g., Solana, Arbitrum, Ethereum L1) in v1.0.
* Full Kleros decentralized jury integration (deferred to v2.0; v1.0 uses a 2-of-3 Technical Arbiter Multisig with an upgradeable arbitrator interface).
* Hosting custom bare-metal Kubernetes/Firecracker sandbox clusters (v1.0 uses GitHub Actions).
* Built-in fiat bank-account custody (v1.0 relies on third-party on/off-ramp widgets if enabled, or native USDC).

### Future Scope (v2.0+)
* Kleros Court decentralized arbitration integration.
* AI Spec-to-Test Generator (converting plain-English PRDs into starter test suites).
* Automated multi-wallet payout splits (agency lead + subcontractors).
* On-chain Proof-of-Work developer reputation NFTs / attestations (EAS).
* Autonomous AI Coding Agent CLI & MCP Server for automated bounty hunting.
* zkTLS / TEE-backed execution proofs for high-value enterprise contracts.

---

## 7. Product Goals & Success Metrics

### Primary Objectives
1. Prove end-to-end trustless milestone verification and USDC settlement on Base with zero critical smart-contract vulnerabilities.
2. Achieve fast, reliable automated test execution via GitHub Actions with verifiable cryptographic receipts.
3. Resolve >85% of delivery disagreements within Layers 1–2 (Challenge Window & Settlement Negotiation) without human arbitration.

### Key Performance Indicators (KPIs)

| Goal Category | Success Metric (KPI) | Minimum Success Criteria (MVP) | Target Success Criteria (6 Months Post-Launch) |
| :--- | :--- | :--- | :--- |
| **Adoption** | Completed & Paid Milestones | 25 milestones settled (testnet + pilot) | 500+ milestones settled on Base Mainnet |
| **Financial Volume** | Total Value Locked / Settled (TVS) | $10,000 USDC (pilot cohort) | $500,000+ USDC settled |
| **Reliability** | Referee Webhook-to-Receipt Success Rate | $\ge 98.0\%$ | $\ge 99.5\%$ |
| **Performance** | Dashboard API P95 Latency | $\le 800\text{ ms}$ | $\le 300\text{ ms}$ |
| **Dispute Efficiency** | Non-Arbitrated Settlement Rate | $\ge 80\%$ settled without Layer 4 | $\ge 92\%$ settled without Layer 4 |
| **Quality** | Critical Smart Contract / Security Bugs | $0$ critical bugs | $0$ critical bugs |
| **Retention** | Repeat Client Rate (2+ milestones) | $\ge 30\%$ | $\ge 60\%$ |

---

## 8. Functional Requirements

### FR-001: User Authentication & Embedded Wallet Provisioning
| Property | Requirement |
| :--- | :--- |
| **ID** | FR-001 |
| **Priority** | Critical |
| **Actor** | Client, Developer, Arbiter |
| **Description** | Users authenticate via GitHub OAuth or email and automatically receive an embedded smart wallet on Base (or link an existing external wallet). |
| **Preconditions** | User has a valid GitHub account or email address. |
| **Input** | OAuth token or email OTP; optional external wallet signature. |
| **Output** | Authenticated session, user profile, and bound Base wallet address. |
| **Business Rules** | One primary wallet address per active escrow role; GitHub username must be linked before submitting code to a milestone. |
| **Error Scenarios** | OAuth failure, wallet provisioning timeout, duplicate wallet binding. |
| **Acceptance Criteria** | - User logs in via GitHub in under 30 seconds.<br>- Embedded wallet is provisioned automatically without seed-phrase prompts.<br>- Session tokens are securely stored and revocable. |

### FR-002: Escrow Project & Milestone Creation
| Property | Requirement |
| :--- | :--- |
| **ID** | FR-002 |
| **Priority** | Critical |
| **Actor** | Client |
| **Description** | Client creates an escrow project linked to a GitHub repository, defines one or more milestones, attaches public/hidden test configurations, sets deadlines, and locks USDC on-chain. |
| **Preconditions** | Client is authenticated and has sufficient USDC balance. |
| **Input** | Repo URL, developer wallet/GitHub handle, milestone amounts (USDC), deadlines, test weights, minimum passing floor (%), challenge window duration (default 48h), spec document hash. |
| **Output** | Deployed/initialized on-chain escrow record in `FUNDED` state and pinned spec hash. |
| **Business Rules** | Sum of test weights must equal $100\%$. Minimum passing floor must be between $50\%$ and $100\%$. Platform fee ($1.5\%$) is transparently displayed before deposit. |
| **Error Scenarios** | Insufficient USDC balance, invalid GitHub repo access, deadline in the past, weights not summing to $100\%$. |
| **Acceptance Criteria** | - Client can create multi-milestone escrows.<br>- Spec and test hashes are immutably recorded on-chain upon funding.<br>- Funds cannot be withdrawn by the client arbitrarily once `FUNDED`. |

### FR-003: Hidden & Public Test Vault Management
| Property | Requirement |
| :--- | :--- |
| **ID** | FR-003 |
| **Priority** | Critical |
| **Actor** | Client (Upload), Automated Referee (Decrypt & Execute) |
| **Description** | Allows clients to upload a public test suite (visible to the developer) and an encrypted hidden test suite (accessible only inside the isolated sandbox during verification). |
| **Preconditions** | Milestone is in `DRAFT` state prior to funding. |
| **Input** | Test suite archive/files (`pytest`, `jest`, `foundry`) and weight configuration JSON. |
| **Output** | Content-addressed SHA-256 hash of both suites; encrypted hidden suite stored in vault. |
| **Business Rules** | Hidden tests cannot be modified after the milestone transitions to `FUNDED` unless both parties co-sign a mutual amendment. |
| **Error Scenarios** | Malformed test config JSON, unsupported test runner, file size exceeding limit (10 MB). |
| **Acceptance Criteria** | - Developer can view/download public tests.<br>- Developer cannot access hidden test source code.<br>- Hash of hidden tests matches on-chain commitment before execution. |

### FR-004: Automated Technical Referee Execution
| Property | Requirement |
| :--- | :--- |
| **ID** | FR-004 |
| **Priority** | Critical |
| **Actor** | System (Triggered by Developer Git Push / PR) |
| **Description** | Listens for GitHub PR/push webhooks on the designated milestone branch, triggers an isolated GitHub Actions runner, executes public + hidden tests, computes weighted score, and generates a signed Verification Receipt. |
| **Preconditions** | Milestone is `FUNDED` and before deadline; GitHub App is installed on repo. |
| **Input** | GitHub webhook payload (repo, branch, commit SHA, PR number). |
| **Output** | Execution log, weighted pass percentage ($0$–$10000$ bps), and ECDSA-signed Verification Receipt. |
| **Business Rules** | Execution must occur in a clean, network-restricted container with a strict timeout (default 10 minutes). Score below minimum passing floor produces a `FAILED` status (no payout trigger). |
| **Error Scenarios** | Infinite loop/timeout, build failure, container OOM, webhook signature mismatch. |
| **Acceptance Criteria** | - Webhook triggers sandbox run within 30 seconds.<br>- Malicious code cannot exfiltrate hidden tests or signing keys.<br>- Exact commit SHA and score are cryptographically signed by the Referee key. |

### FR-005: On-Chain Verification Receipt Submission & Challenge Window
| Property | Requirement |
| :--- | :--- |
| **ID** | FR-005 |
| **Priority** | Critical |
| **Actor** | System / Developer (Submit), Client (Review/Approve/Challenge) |
| **Description** | Submits the Referee's signed receipt to the Base smart contract, transitioning the milestone to `VERIFYING` and starting the challenge window (default 48 hours). |
| **Preconditions** | Valid ECDSA-signed receipt with score $\ge$ minimum passing floor. |
| **Input** | `milestoneId`, `commitHash`, `scoreBps`, `receiptNonce`, `refereeSignature`. |
| **Output** | On-chain state change to `VERIFYING`; `challengeDeadline` timestamp set. |
| **Business Rules** | Smart contract verifies signature against authorized Referee address and prevents replay attacks via nonce. Client may click "Approve Early" to release immediately, or wait for timer expiry for automatic release. |
| **Error Scenarios** | Invalid signature, replayed nonce, milestone already completed or disputed. |
| **Acceptance Criteria** | - Contract rejects tampered scores or unauthorized signers.<br>- After `challengeDeadline` expires with no dispute, anyone can call `finalizePayout()` to release funds. |

### FR-006: Weighted Partial Payout & Deadline Settlement
| Property | Requirement |
| :--- | :--- |
| **ID** | FR-006 |
| **Priority** | High |
| **Actor** | System / Smart Contract |
| **Description** | Automatically calculates and distributes partial USDC payouts when a milestone passes above the minimum floor but below $100\%$, or when the deadline expires. |
| **Preconditions** | Milestone finalized with `scoreBps` between `minFloorBps` and `10000`. |
| **Input** | Locked milestone amount $M$, `scoreBps`, platform fee $F$ ($150$ bps). |
| **Output** | USDC transferred to Developer, refunded remainder to Client, and fee transferred to NEXORA treasury. |
| **Business Rules** | If deadline expires with zero passing submissions, $100\%$ of locked funds become refundable to the Client via `claimDeadlineRefund()`. |
| **Error Scenarios** | Rounding dust (handled by assigning remainder wei to Client refund). |
| **Acceptance Criteria** | - Payout math is exact to the smallest USDC unit ($10^{-6}$).<br>- Platform fee is charged only on the released developer payout, never on refunded client funds. |

### FR-007: Mutual Settlement Negotiation (Layer 2)
| Property | Requirement |
| :--- | :--- |
| **ID** | FR-007 |
| **Priority** | High |
| **Actor** | Client, Developer |
| **Description** | Allows either party during a challenge or active milestone to propose a custom basis-point split (e.g., 70% dev / 30% client) that executes immediately upon counterparty acceptance. |
| **Preconditions** | Milestone is in `FUNDED`, `VERIFYING`, or `DISPUTED_NEGOTIATION` state. |
| **Input** | Proposed `devBps` and `clientBps` (where $\text{devBps} + \text{clientBps} = 10000$). |
| **Output** | Active proposal on-chain; instant atomic settlement upon acceptance. |
| **Business Rules** | Submitting a new counter-proposal overwrites the previous pending proposal. |
| **Error Scenarios** | Split does not sum to $10000$ bps; proposer attempts to accept their own proposal. |
| **Acceptance Criteria** | - Both parties can propose and counter-propose.<br>- Accepting a proposal settles funds atomically with $0$ arbitration fee. |

### FR-008: Skin-in-the-Game Arbitration Escalation & Resolution (Layers 3 & 4)
| Property | Requirement |
| :--- | :--- |
| **ID** | FR-008 |
| **Priority** | High |
| **Actor** | Client, Developer, Technical Arbiter Multisig |
| **Description** | Escalates unresolved disputes to technical arbitration after both parties post an arbitration deposit; enables the 2-of-3 Arbiter Multisig to issue a binding basis-point split. |
| **Preconditions** | Negotiation window expired without agreement (or either party explicitly escalates). |
| **Input** | Arbitration fee deposit (USDC) from both sides; Arbiter resolution `(devBps, clientBps, rulingEvidenceHash)`. |
| **Output** | Finalized USDC distribution; winner's arbitration deposit refunded; loser's deposit paid to arbiters. |
| **Business Rules** | If Party A deposits the arbitration fee and Party B fails to match within 48 hours, the smart contract automatically rules $100\%$ in favor of Party A and refunds Party A's deposit. |
| **Error Scenarios** | Deposit timeout, unauthorized arbiter caller, split sum mismatch. |
| **Acceptance Criteria** | - Default ruling executes automatically if one party refuses to stake.<br>- Arbiter multisig can only resolve milestones in `ARBITRATION_ACTIVE` state. |

### FR-009: GitHub PR Status Bot
| Property | Requirement |
| :--- | :--- |
| **ID** | FR-009 |
| **Priority** | Medium |
| **Actor** | System (GitHub App) |
| **Description** | Posts a structured comment and GitHub Check Run status on every milestone PR showing public/hidden pass counts, weighted score, commit SHA, and a direct link to the NEXORA Verification Receipt. |
| **Preconditions** | GitHub App installed and Referee run completed. |
| **Input** | Referee run result JSON. |
| **Output** | Formatted Markdown PR comment and GitHub Check status (`success` / `failure`). |
| **Business Rules** | Hidden test source code and specific hidden assertion strings must NEVER be leaked in PR comments—only aggregate pass/fail counts and sanitized categories. |
| **Error Scenarios** | GitHub API rate limit, revoked app permissions. |
| **Acceptance Criteria** | - PR comment appears within 15 seconds of sandbox completion.<br>- Zero hidden test logic is exposed in logs or comments. |

---

## 9. Feature Breakdown & Modules

```text
NEXORA Platform
│
├── 1. Identity & Wallet Module
│   ├── GitHub OAuth & Email Login
│   ├── Embedded Smart Wallet Provisioning (Privy / CDP)
│   └── External Wallet Linking & Role Profiles
│
├── 2. Escrow & Contract Management Module
│   ├── Project & Milestone Builder
│   ├── Spec & Test Suite Hashing / Pinning
│   ├── USDC Deposit & Locking Interface
│   └── Mutual Amendment Co-Signing
│
├── 3. Automated Technical Referee Module
│   ├── GitHub Webhook Listener & Signature Verifier
│   ├── Hidden Test Vault (Encryption / Decryption)
│   ├── GitHub Actions Sandbox Orchestrator
│   ├── Weighted Score Calculator
│   └── ECDSA Receipt Signer & On-Chain Relayer
│
├── 4. Settlement & Dispute Module
│   ├── Challenge Window Timer & Early Approval
│   ├── On-Chain Partial Split Negotiator
│   ├── Arbitration Deposit & Default-Win Engine
│   └── Arbiter Evidence Viewer & Multisig Ruling Panel
│
└── 5. Notifications, Analytics & Admin Module
    ├── GitHub PR Status Bot
    ├── Email & In-App Alert Engine
    └── Platform Fee Treasury & Health Monitoring
```

* **Identity & Wallet Module:** Manages authentication, GitHub handle binding, and gasless transaction signing. Depends on Privy/CDP and GitHub OAuth.
* **Escrow & Contract Management Module:** Interfaces directly with the Base Solidity smart contract to create, fund, and track milestone states.
* **Automated Technical Referee Module:** The core off-chain verification engine. Isolates untrusted code, enforces test weights, and bridges verified results on-chain.
* **Settlement & Dispute Module:** Handles all post-verification financial state transitions, partial payouts, and the 4-layer dispute ladder.

---

## 10. User Stories

### Client Stories
* **US-001:** As a Startup CTO, I want to lock USDC into a multi-milestone escrow linked to my GitHub repo, so that my developer trusts the budget is real while my money stays protected until tests pass.
* **US-002:** As a Client, I want to upload encrypted hidden acceptance tests alongside public tests, so that a developer cannot hardcode dummy outputs to cheat the automated referee.
* **US-003:** As a Client, I want a 48-hour challenge window after tests pass, so that I can inspect the commit and flag any loophole before funds are permanently released.

### Developer Stories
* **US-004:** As a Freelance Developer, I want to verify on-chain that the client's USDC is locked before I write a single line of code, so that I never work for an unfunded client.
* **US-005:** As a Developer, I want my GitHub PR to automatically trigger the Technical Referee and release my USDC payout when tests pass and the challenge window closes, so that I never have to chase invoices.
* **US-006:** As a Developer, I want to receive a fair weighted partial payout if I complete 80% of the milestone before a client changes scope, so that my completed work is compensated.

### Dispute & Arbiter Stories
* **US-007:** As a Client or Developer in a disagreement, I want to propose a custom percentage split on-chain, so that we can settle amicably without paying arbitration fees.
* **US-008:** As a Technical Arbiter, I want to view the exact pinned spec hash, Git diff, and sandbox execution logs in one dashboard, so that I can issue an objective basis-point ruling in under 30 minutes.

---

## 11. User Journeys & Workflows

### Primary Feature Workflow: Milestone Funding to Automated Payout

```text
[Client] Create Milestone + Upload Public/Hidden Tests + Lock USDC on Base
                                      |
                                      v
[System] Pin Spec & Test Hashes On-Chain --> State: FUNDED
                                      |
                                      v
[Developer] Push Code / Open PR on GitHub Milestone Branch
                                      |
                                      v
[System] GitHub Webhook --> Isolated GitHub Actions Sandbox
                                      |
                         +------------+------------+
                         |                         |
                Score < Min Floor          Score >= Min Floor
                         |                         |
                         v                         v
             [Bot] Comment Failure      [Referee] Sign ECDSA Receipt
             (Dev fixes & re-pushes)    & Submit On-Chain --> State: VERIFYING
                                                   |
                                      +------------+------------+
                                      |                         |
                             No Challenge (48h)          Client Challenges
                             or Early Approve                   |
                                      |                         v
                                      v                 [Layer 2: Negotiation]
                          [Contract] Release USDC       (Propose/Accept Split)
                          (Dev + Fee + Remainder)               |
                                      |                 No Agreement (72h)
                                      v                         |
                              State: COMPLETED                  v
                                                        [Layer 3: Stake Deposit]
                                                        (48h timeout -> Default Win)
                                                                |
                                                        Both Sides Stake
                                                                |
                                                                v
                                                        [Layer 4: Arbiter Ruling]
                                                        (Final Split -> COMPLETED)
```

---

## 12. Business Logic & Rules

### 12.1 Milestone State Machine
Every milestone strictly follows these allowed state transitions:
* `DRAFT` $\rightarrow$ `FUNDED` (Client deposits exact USDC amount).
* `FUNDED` $\rightarrow$ `VERIFYING` (Valid Referee ECDSA receipt submitted with $\text{scoreBps} \ge \text{minFloorBps}$).
* `FUNDED` $\rightarrow$ `REFUNDED` (Deadline passed with no valid submission; Client calls `claimDeadlineRefund()`).
* `FUNDED` or `VERIFYING` $\rightarrow$ `COMPLETED` (Mutual settlement accepted, Client approves early, or Challenge Window expires).
* `VERIFYING` $\rightarrow$ `DISPUTED_NEGOTIATION` (Client raises challenge before `challengeDeadline`).
* `DISPUTED_NEGOTIATION` $\rightarrow$ `COMPLETED` (Mutual split accepted).
* `DISPUTED_NEGOTIATION` $\rightarrow$ `ARBITRATION_DEPOSIT` (Either party escalates and posts arbitration fee).
* `ARBITRATION_DEPOSIT` $\rightarrow$ `COMPLETED` (Counterparty fails to match deposit within 48h $\rightarrow$ default win).
* `ARBITRATION_DEPOSIT` $\rightarrow$ `ARBITRATION_ACTIVE` (Both parties post arbitration deposit).
* `ARBITRATION_ACTIVE` $\rightarrow$ `COMPLETED` (2-of-3 Arbiter Multisig executes `resolveDispute()`).

### 12.2 Payout & Fee Calculations
Let $M$ be the locked milestone USDC amount (in 6-decimal smallest units), $S \in [0, 10000]$ be the verified `scoreBps` (basis points, where $10000 = 100\%$), $F = 150$ be the platform fee in basis points ($1.5\%$), and $S_{\min}$ be the configured minimum passing floor.

* **Eligibility:** Automatic payout triggers only if $S \ge S_{\min}$.
* **Gross Developer Share:**
  $$G_{\text{dev}} = \left\lfloor \frac{M \times S}{10000} \right\rfloor$$
* **Platform Fee (charged strictly on released developer funds):**
  $$\text{Fee} = \left\lfloor \frac{G_{\text{dev}} \times F}{10000} \right\rfloor$$
* **Net Developer Payout:**
  $$P_{\text{dev}} = G_{\text{dev}} - \text{Fee}$$
* **Client Remainder Refund:**
  $$R_{\text{client}} = M - G_{\text{dev}}$$

### 12.3 Time-Based Rules
* **Challenge Window:** Default `48 hours` (configurable between `24 hours` and `7 days` at milestone creation).
* **Settlement Negotiation Window:** `72 hours` from dispute initiation.
* **Arbitration Deposit Matching Window:** `48 hours` from the first party's deposit.
* **Sandbox Execution Timeout:** Hard limit of `10 minutes` per test run.

### 12.4 Arbitration Fee Rules
* Arbitration deposit $D_{\text{arb}} = \max(\$25\text{ USDC}, 5\% \text{ of } M)$, capped at $\$250\text{ USDC}$ for v1.0.
* If Arbiters rule $\text{devBps} > 5000$, Developer is the prevailing party (receives $D_{\text{arb}}$ back; Client's $D_{\text{arb}}$ pays the Arbiters). If $\text{devBps} < 5000$, Client is the prevailing party. If $\text{devBps} = 5000$ (exact tie), both parties split the arbitration fee ($50\%$ refunded each).

---

## 13. Non-Functional Requirements (NFRs)

| Category | Measurable Requirement |
| :--- | :--- |
| **Performance** | 95% of dashboard API reads complete in $\le 500\text{ ms}$ under baseline load; GitHub webhook ingestion responds with HTTP `202` in $\le 2\text{ s}$. |
| **Scalability** | Support 500 concurrent active milestones and 200 simultaneous GitHub Actions referee runs without queue deadlocks. |
| **Reliability** | 99.5% uptime for webhook listener and dashboard; idempotent webhook processing ensures zero duplicate on-chain submissions. |
| **Security** | Zero plaintext storage of hidden tests or signing keys; smart contracts follow OpenZeppelin `ReentrancyGuard`, `SafeERC20`, and Checks-Effects-Interactions patterns. |
| **Usability** | A first-time non-crypto client can sign up, create a milestone, and fund escrow in $\le 5$ minutes. |
| **Accessibility** | WCAG 2.1 AA compliance for all dashboard views, keyboard-navigable forms, and minimum 4.5:1 text contrast. |
| **Compatibility** | Full support for latest 2 versions of Chrome, Firefox, Safari, and Edge on desktop and tablet viewports. |
| **Observability** | Structured JSON logging for all webhook events, sandbox exit codes, and on-chain transaction hashes with real-time failure alerts. |

---

## 14. UI/UX Requirements

### Design Direction
* **Design Philosophy:** *Developer-Native Trust.* Clean, high-signal, technical aesthetic inspired by Linear, Stripe, and GitHub—avoiding flashy "crypto bro" gradients or casino-like Web3 visuals.
* **Brand Personality:** Objective, precise, transparent, and calm.

### Interface & Layout Requirements
* **Primary Navigation:** Dashboard (Active Escrows), Create Escrow, Disputes, Verification Receipts, Wallet/Settings.
* **Milestone Detail Page:** Displays a clear top-level state badge (`FUNDED`, `VERIFYING`, `COMPLETED`), a live countdown timer for deadlines or challenge windows, an on-chain transaction link (BaseScan), and a collapsible test-run history.
* **Verification Receipt View:** A public, shareable, tamper-evident receipt page displaying the exact Git commit SHA, spec hash, weighted test breakdown, and cryptographic signature verification status.

### Interaction Requirements
* **Loading States:** Skeleton loaders for dashboard tables; explicit multi-step progress indicators for on-chain transactions (*"1/2 Approving USDC → 2/2 Locking Escrow"*).
* **Confirmation Dialogs:** Mandatory confirmation modals with clear financial breakdowns before locking USDC, approving early release, or posting an arbitration deposit.
* **Error States:** Actionable, human-readable messages (e.g., translating EVM revert reasons like `InsufficientAllowance` into *"Please approve USDC spending before funding"*).

---

## 15. Data Requirements

* **Data Categories:**
  1. *User & Identity Data:* GitHub ID, username, email, wallet address.
  2. *Escrow Metadata:* Project title, repo URL, milestone descriptions, test weights, deadlines, spec hashes.
  3. *Confidential Artifacts:* Encrypted hidden test suites (AES-256-GCM at rest).
  4. *Execution & Audit Data:* Commit SHAs, sanitized test logs, weighted scores, ECDSA signatures, on-chain tx hashes.
* **Data Ownership:** Clients own their uploaded specs and hidden tests; Developers own their code repositories; on-chain settlement records are public and immutable.
* **Data Retention & Deletion:** Encrypted hidden tests are purged 90 days after a milestone reaches `COMPLETED` or `REFUNDED` (unless retained for an active legal/arbitration hold). Off-chain PII can be deleted upon account closure, while noting that immutable blockchain addresses/hashes cannot be erased.

---

## 16. External Integrations

| Integration | Purpose | Information Exchanged | Importance | Fallback / Failure Behaviour |
| :--- | :--- | :--- | :--- | :--- |
| **Base L2 (Sepolia / Mainnet)** | Smart contract custody & USDC settlement | Signed transactions, contract events, balances | Critical | Automatic RPC failover between Alchemy, Coinbase CDP, and public Base RPCs. |
| **GitHub App & Actions** | Repo webhooks, PR bot comments, isolated test execution | Webhook payloads, commit SHAs, test results | Critical | Exponential backoff retries for PR comments; manual "Re-run Verification" button in dashboard if Actions has an outage. |
| **Privy / Coinbase CDP** | Gasless auth & embedded wallets | OAuth tokens, wallet addresses, signed userOps | High | Allow direct external wallet connection (MetaMask/Rabby/Coinbase Wallet) as fallback. |
| **Neon / Turso** | Serverless relational database | Escrow metadata, user profiles, run logs | Critical | Automated daily snapshots; read-only cached status mode during brief DB maintenance. |
| **IPFS / Pinata (Optional)** | Immutable pinning of public specs & evidence | Spec JSON, sanitized execution receipts | Medium | Store SHA-256 hashes on-chain and mirror files in object storage if IPFS gateway is slow. |

---

## 17. Security & Privacy Requirements

* **Sandbox Isolation:** Untrusted developer code runs strictly inside ephemeral, single-use GitHub Actions containers with outbound network access disabled during test execution (preventing data exfiltration of hidden tests).
* **Key Management:** The Referee ECDSA signing key is stored exclusively in encrypted secrets/KMS, never hardcoded in repositories, and rotated periodically via an on-chain admin timelock.
* **Webhook Security:** All incoming GitHub webhooks must pass HMAC-SHA256 signature verification before processing.
* **Smart Contract Security:** Contracts must undergo static analysis (Slither), fuzz testing (Foundry), and a peer security review before Base Mainnet deployment. No admin backdoor may ever withdraw user-locked escrow funds.
* **Abuse Prevention:** Rate-limit Referee runs per milestone (e.g., max 10 runs/hour) to prevent CI minute exhaustion attacks.

---

## 18. AI-Specific Requirements (v1.0 Guardrails & v2.0 Scope)

* **Strict Non-AI Payout Rule (v1.0):** LLMs are **explicitly prohibited** from making final pass/fail payout decisions or signing Verification Receipts. All v1.0 verification is 100% deterministic code execution.
* **AI Spec-to-Test Assistant (Future v2.0):** When introduced, AI will only *draft* starter test cases from plain-English requirements. Both Client and Developer must explicitly review, edit, and cryptographically approve the generated tests before funds are locked.
* **Hallucination & Privacy Handling:** Any future AI assistant must never ingest confidential hidden tests into third-party training pipelines and must clearly label generated tests as *"Draft — Human Approval Required."*

---

## 19. Notifications & Communication

| Trigger Event | Channels | Recipients |
| :--- | :--- | :--- |
| Milestone Funded (USDC Locked) | Email, In-App | Developer, Client |
| Referee Test Run Completed (Pass/Fail) | GitHub PR Comment, In-App | Developer, Client |
| Challenge Window Started (48h Timer) | Email, In-App | Client, Developer |
| Challenge Window Expiring in 6 Hours | Email, In-App | Client |
| Dispute / Split Proposal Raised | Email, In-App | Counterparty |
| Arbitration Deposit Required (48h Timer) | Email (High Priority), In-App | Counterparty |
| Payout Released / Refund Completed | Email, In-App | Developer, Client |

* **Delivery Failure Handling:** Failed email deliveries retry 3 times via exponential backoff; all critical state changes remain permanently visible in the In-App Notification Center.

---

## 20. Error Handling & Edge Cases

* **Duplicate Webhooks:** Webhook handler deduplicates by `(milestoneId, commitSHA)` so duplicate GitHub deliveries never trigger double runs or double on-chain calls.
* **Render Free-Tier Cold Starts:** Because free-tier web services sleep after 15 minutes of inactivity, GitHub webhooks may experience a 30–60s cold start. The webhook receiver immediately returns `202 Accepted` upon wake and processes asynchronously; GitHub's built-in webhook redelivery handles rare timeouts.
* **Client Ghosts During Challenge Window:** If the client never logs in after tests pass, the 48-hour timer expires and the developer (or NEXORA's relayer) triggers `finalizePayout()` to release funds automatically.
* **Developer Pushes Malicious Infinite Loop:** GitHub Actions job-level timeout (`10 minutes`) kills the container, logs a `TIMEOUT` failure, and preserves escrow funds.
* **Buggy Hidden Test:** If a client uploads a broken hidden test that fails valid code, the developer can raise a Layer 2 negotiation or Layer 3/4 dispute where Arbiters inspect the hidden test source against the pinned spec.

---

## 21. Analytics & Event Tracking

| Event Name | Trigger | Key Properties | Privacy Restriction |
| :--- | :--- | :--- | :--- |
| `user_registered` | Account creation complete | `role`, `auth_method` | No raw emails or IPs in analytics |
| `milestone_funded` | On-chain `Funded` event | `milestone_id`, `amount_usdc`, `test_runner` | Public chain data only |
| `referee_run_completed` | Sandbox finishes | `milestone_id`, `score_bps`, `duration_ms`, `status` | Never log code snippets or hidden tests |
| `payout_finalized` | On-chain `Completed` event | `milestone_id`, `payout_type` (full/partial/split) | No PII |
| `dispute_opened` | Layer 2/3/4 triggered | `milestone_id`, `dispute_layer` | No confidential evidence content |

---

## 22. Testing & Acceptance Requirements

Before v1.0 launch on Base Mainnet, the following gates must pass:
1. **Smart Contract Unit & Fuzz Testing:** 100% branch coverage on all state transitions, partial payout math, reentrancy guards, and dispute timeouts using Foundry.
2. **Sandbox Escape & Security Testing:** Verify that a test PR attempting `env`, `cat`, or outbound `curl` cannot read hidden test files or signing keys.
3. **End-to-End Testnet Dry Runs:** Complete at least 10 full lifecycle runs on Base Sepolia covering: (a) 100% pass payout, (b) 80% weighted partial payout, (c) deadline refund, (d) mutual split, and (e) Layer 4 arbiter ruling.
4. **Cross-Browser & Accessibility QA:** Verify core flows on Chrome, Safari, and Firefox with keyboard-only navigation.

---

## 23. Release & Milestone Planning

| Phase | Objective | Key Deliverables | Acceptance Criteria |
| :--- | :--- | :--- | :--- |
| **Phase 1: Foundation (Weeks 1–2)** | Smart Contract & Core Auth | Solidity Escrow Contract on Base Sepolia; Next.js app + GitHub OAuth + Privy embedded wallets | Users can log in, create a milestone, and lock testnet USDC |
| **Phase 2: Technical Referee (Weeks 3–4)** | Automated Verification | GitHub App webhook listener, GitHub Actions runner template (`pytest`/`jest`), ECDSA receipt signer, PR Status Bot | Pushing a PR runs tests, posts PR comment, and submits signed receipt on-chain |
| **Phase 3: Partial & Disputes (Weeks 5–6)** | Fairness & Edge Cases | Hidden Test Vault, weighted partial payout logic, Layer 2 split UI, Layer 3/4 deposit & Arbiter Multisig panel | All 4 dispute layers and partial payout math verified end-to-end on testnet |
| **Phase 4: Hardening & Pilot (Weeks 7–8)** | Security & Beta Launch | Foundry fuzz audit, sandbox security check, 5–10 pilot milestones with real agencies/devs on Base Mainnet | Zero critical bugs; first real USDC milestone settled |

---

## 24. Risks, Constraints & Assumptions

### Risks
* **Technical Risk:** Flaky tests (network-dependent or non-deterministic unit tests) causing false failures. *Mitigation:* Document strict deterministic test guidelines and allow re-runs.
* **Security Risk:** Smart contract vulnerability draining locked USDC. *Mitigation:* Minimalist, non-upgradeable OpenZeppelin-based escrow contract with Foundry fuzzing and external review.
* **Operational Risk:** Low initial liquidity of vetted Technical Arbiters. *Mitigation:* Founding team and vetted senior engineer advisors serve as the initial 2-of-3 multisig.

### Constraints
* **Budget:** $0 infrastructure budget for MVP build and testnet deployment (strictly utilizing Vercel/Cloudflare Pages, Render Free, Neon/Turso Free, GitHub Actions, and Base Sepolia).
* **Commercial Hosting:** Transition frontend to Cloudflare Pages (or paid Vercel) before collecting commercial 1.5% platform fees.

### Assumptions *(Unverified — To Be Validated in Pilot)*
* `[UNVERIFIED]` Clients hiring remote backend/Web3 developers are willing to fund escrows in USDC if onboarding takes under 5 minutes.
* `[UNVERIFIED]` 2,000 free GitHub Actions minutes/month on private repos is sufficient for early pilot volume.

---

## 25. Open Questions & Change History

### Open Questions
| ID | Question | Status | Owner |
| :--- | :--- | :--- | :--- |
| **OQ-001** | Should NEXORA sponsor user gas fees on Base via a Paymaster from Day 1, or require minimal ETH for external wallets? | Pending | Engineering |
| **OQ-002** | What is the exact maximum file size for uploaded hidden test suites (currently proposed at 10 MB)? | Pending | Product |
| **OQ-003** | Should we integrate a fiat-to-USDC on-ramp widget (e.g., Coinbase Onramp / MoonPay) in v1.0 or launch USDC-native first? | Pending | Product |
| **OQ-004** | Which test frameworks should be officially supported at v1.0 launch (`pytest` + `jest` only, or include `foundry` immediately)? | Pending | Engineering |

### Change History
| Version | Date | Author | Changes |
| :--- | :--- | :--- | :--- |
| **1.0** | 2026-12-10 | Product Team | Initial 25-section PRD for NEXORA Smart-Contract Escrow & Automated Technical Referee |