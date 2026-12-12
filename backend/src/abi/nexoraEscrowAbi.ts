export const NEXORA_ESCROW_EIP712_DOMAIN = {
  name: "NexoraEscrow",
  version: "1"
} as const;

export const VERIFICATION_RECEIPT_TYPES = {
  VerificationReceipt: [
    { name: "milestoneId", type: "uint256" },
    { name: "commitHash", type: "bytes32" },
    { name: "scoreBps", type: "uint256" },
    { name: "nonce", type: "uint256" }
  ]
} as const;

export const nexoraEscrowAbi = [
  {
    type: "event",
    name: "MilestoneCreated",
    inputs: [
      { name: "milestoneId", type: "uint256", indexed: true },
      { name: "client", type: "address", indexed: true },
      { name: "developer", type: "address", indexed: true },
      { name: "amount", type: "uint256", indexed: false },
      { name: "minFloorBps", type: "uint256", indexed: false },
      { name: "challengeWindowSec", type: "uint256", indexed: false },
      { name: "deadline", type: "uint256", indexed: false },
      { name: "specHash", type: "bytes32", indexed: false },
      { name: "publicTestsHash", type: "bytes32", indexed: false },
      { name: "hiddenTestsHash", type: "bytes32", indexed: false }
    ]
  },
  {
    type: "event",
    name: "MilestoneFunded",
    inputs: [
      { name: "milestoneId", type: "uint256", indexed: true },
      { name: "client", type: "address", indexed: true },
      { name: "amount", type: "uint256", indexed: false }
    ]
  },
  {
    type: "event",
    name: "MilestoneAmended",
    inputs: [
      { name: "milestoneId", type: "uint256", indexed: true },
      { name: "specHash", type: "bytes32", indexed: false },
      { name: "publicTestsHash", type: "bytes32", indexed: false },
      { name: "hiddenTestsHash", type: "bytes32", indexed: false },
      { name: "amendmentNonce", type: "uint256", indexed: false }
    ]
  },
  {
    type: "event",
    name: "VerificationSubmitted",
    inputs: [
      { name: "milestoneId", type: "uint256", indexed: true },
      { name: "commitHash", type: "bytes32", indexed: false },
      { name: "scoreBps", type: "uint256", indexed: false },
      { name: "nonce", type: "uint256", indexed: false },
      { name: "challengeDeadline", type: "uint256", indexed: false }
    ]
  },
  {
    type: "event",
    name: "MilestoneCompleted",
    inputs: [
      { name: "milestoneId", type: "uint256", indexed: true },
      { name: "netDevPayout", type: "uint256", indexed: false },
      { name: "platformFee", type: "uint256", indexed: false },
      { name: "clientRefund", type: "uint256", indexed: false }
    ]
  },
  {
    type: "event",
    name: "DeadlineRefunded",
    inputs: [
      { name: "milestoneId", type: "uint256", indexed: true },
      { name: "client", type: "address", indexed: true },
      { name: "amount", type: "uint256", indexed: false }
    ]
  },
  {
    type: "event",
    name: "ChallengeRaised",
    inputs: [
      { name: "milestoneId", type: "uint256", indexed: true },
      { name: "client", type: "address", indexed: true },
      { name: "negotiationDeadline", type: "uint256", indexed: false }
    ]
  },
  {
    type: "event",
    name: "SplitProposed",
    inputs: [
      { name: "milestoneId", type: "uint256", indexed: true },
      { name: "proposer", type: "address", indexed: true },
      { name: "devBps", type: "uint256", indexed: false },
      { name: "clientBps", type: "uint256", indexed: false }
    ]
  },
  {
    type: "event",
    name: "SplitAccepted",
    inputs: [
      { name: "milestoneId", type: "uint256", indexed: true },
      { name: "accepter", type: "address", indexed: true },
      { name: "devBps", type: "uint256", indexed: false },
      { name: "clientBps", type: "uint256", indexed: false }
    ]
  },
  {
    type: "event",
    name: "ArbitrationEscalated",
    inputs: [
      { name: "milestoneId", type: "uint256", indexed: true },
      { name: "firstDepositor", type: "address", indexed: true },
      { name: "requiredDeposit", type: "uint256", indexed: false },
      { name: "depositDeadline", type: "uint256", indexed: false }
    ]
  },
  {
    type: "event",
    name: "ArbitrationDepositMatched",
    inputs: [
      { name: "milestoneId", type: "uint256", indexed: true },
      { name: "secondDepositor", type: "address", indexed: true },
      { name: "requiredDeposit", type: "uint256", indexed: false }
    ]
  },
  {
    type: "event",
    name: "ArbitrationDefaultWin",
    inputs: [
      { name: "milestoneId", type: "uint256", indexed: true },
      { name: "winner", type: "address", indexed: true },
      { name: "refundedDeposit", type: "uint256", indexed: false }
    ]
  },
  {
    type: "event",
    name: "DisputeResolved",
    inputs: [
      { name: "milestoneId", type: "uint256", indexed: true },
      { name: "devBps", type: "uint256", indexed: false },
      { name: "clientBps", type: "uint256", indexed: false },
      { name: "rulingEvidenceHash", type: "bytes32", indexed: false }
    ]
  }
] as const;
