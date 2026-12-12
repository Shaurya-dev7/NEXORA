-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('USER', 'ARBITER', 'ADMIN');

-- CreateEnum
CREATE TYPE "MilestoneStatus" AS ENUM ('DRAFT', 'FUNDED', 'VERIFYING', 'DISPUTED_NEGOTIATION', 'ARBITRATION_DEPOSIT', 'ARBITRATION_ACTIVE', 'COMPLETED', 'REFUNDED');

-- CreateEnum
CREATE TYPE "RunnerType" AS ENUM ('PYTEST', 'JEST', 'FOUNDRY');

-- CreateEnum
CREATE TYPE "RefereeRunStatus" AS ENUM ('QUEUED', 'RUNNING', 'PASSED', 'FAILED', 'TIMEOUT');

-- CreateEnum
CREATE TYPE "DisputeLayer" AS ENUM ('NEGOTIATION', 'ARBITRATION_DEPOSIT', 'ARBITRATION_ACTIVE', 'RESOLVED');

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "privy_did" TEXT NOT NULL,
    "github_id" TEXT,
    "github_username" TEXT,
    "email" TEXT,
    "wallet_address" TEXT,
    "role" "UserRole" NOT NULL DEFAULT 'USER',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "escrows" (
    "id" UUID NOT NULL,
    "onchain_escrow_id" BIGINT,
    "client_id" UUID NOT NULL,
    "developer_id" UUID,
    "developer_wallet" TEXT NOT NULL,
    "developer_github" TEXT,
    "repo_full_name" TEXT NOT NULL,
    "repo_installation_id" BIGINT,
    "chain_id" INTEGER NOT NULL DEFAULT 84532,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "escrows_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "milestones" (
    "id" UUID NOT NULL,
    "escrow_id" UUID NOT NULL,
    "onchain_milestone_id" BIGINT,
    "title" TEXT NOT NULL,
    "amount_usdc_units" BIGINT NOT NULL,
    "min_floor_bps" INTEGER NOT NULL,
    "challenge_window_sec" INTEGER NOT NULL DEFAULT 172800,
    "deadline_at" TIMESTAMP(3) NOT NULL,
    "spec_hash" CHAR(66) NOT NULL,
    "public_tests_hash" CHAR(66) NOT NULL,
    "hidden_tests_hash" CHAR(66) NOT NULL,
    "status" "MilestoneStatus" NOT NULL DEFAULT 'DRAFT',
    "verified_score_bps" INTEGER,
    "verified_commit_sha" CHAR(40),
    "challenge_deadline_at" TIMESTAMP(3),
    "negotiation_deadline_at" TIMESTAMP(3),
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "milestones_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "test_vaults" (
    "id" UUID NOT NULL,
    "milestone_id" UUID NOT NULL,
    "runner_type" "RunnerType" NOT NULL,
    "weights_json" JSONB NOT NULL,
    "encrypted_hidden_blob" BYTEA NOT NULL,
    "iv" BYTEA NOT NULL,
    "auth_tag" BYTEA NOT NULL,
    "purged_at" TIMESTAMP(3),

    CONSTRAINT "test_vaults_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "referee_runs" (
    "id" UUID NOT NULL,
    "milestone_id" UUID NOT NULL,
    "commit_sha" CHAR(40) NOT NULL,
    "pr_number" INTEGER NOT NULL,
    "status" "RefereeRunStatus" NOT NULL DEFAULT 'QUEUED',
    "score_bps" INTEGER,
    "sanitized_log" TEXT,
    "receipt_nonce" BIGINT,
    "referee_signature" TEXT,
    "tx_hash" CHAR(66),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "referee_runs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "disputes" (
    "id" UUID NOT NULL,
    "milestone_id" UUID NOT NULL,
    "layer" "DisputeLayer" NOT NULL DEFAULT 'NEGOTIATION',
    "proposed_dev_bps" INTEGER,
    "proposed_by" UUID,
    "client_staked" BOOLEAN NOT NULL DEFAULT false,
    "dev_staked" BOOLEAN NOT NULL DEFAULT false,
    "ruling_evidence_hash" CHAR(66),
    "resolved_at" TIMESTAMP(3),

    CONSTRAINT "disputes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_privy_did_key" ON "users"("privy_did");

-- CreateIndex
CREATE UNIQUE INDEX "users_github_id_key" ON "users"("github_id");

-- CreateIndex
CREATE UNIQUE INDEX "users_wallet_address_key" ON "users"("wallet_address");

-- CreateIndex
CREATE INDEX "users_wallet_address_idx" ON "users"("wallet_address");

-- CreateIndex
CREATE UNIQUE INDEX "escrows_onchain_escrow_id_key" ON "escrows"("onchain_escrow_id");

-- CreateIndex
CREATE INDEX "escrows_repo_full_name_idx" ON "escrows"("repo_full_name");

-- CreateIndex
CREATE UNIQUE INDEX "milestones_onchain_milestone_id_key" ON "milestones"("onchain_milestone_id");

-- CreateIndex
CREATE INDEX "milestones_status_deadline_at_idx" ON "milestones"("status", "deadline_at");

-- CreateIndex
CREATE UNIQUE INDEX "test_vaults_milestone_id_key" ON "test_vaults"("milestone_id");

-- CreateIndex
CREATE UNIQUE INDEX "referee_runs_milestone_id_commit_sha_key" ON "referee_runs"("milestone_id", "commit_sha");

-- AddForeignKey
ALTER TABLE "escrows" ADD CONSTRAINT "escrows_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "escrows" ADD CONSTRAINT "escrows_developer_id_fkey" FOREIGN KEY ("developer_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "milestones" ADD CONSTRAINT "milestones_escrow_id_fkey" FOREIGN KEY ("escrow_id") REFERENCES "escrows"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "test_vaults" ADD CONSTRAINT "test_vaults_milestone_id_fkey" FOREIGN KEY ("milestone_id") REFERENCES "milestones"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "referee_runs" ADD CONSTRAINT "referee_runs_milestone_id_fkey" FOREIGN KEY ("milestone_id") REFERENCES "milestones"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "disputes" ADD CONSTRAINT "disputes_milestone_id_fkey" FOREIGN KEY ("milestone_id") REFERENCES "milestones"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "disputes" ADD CONSTRAINT "disputes_proposed_by_fkey" FOREIGN KEY ("proposed_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
