// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {EIP712} from "@openzeppelin/contracts/utils/cryptography/EIP712.sol";
import {ECDSA} from "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
import {IArbitrator} from "./interfaces/IArbitrator.sol";

/**
 * @title NexoraEscrow
 * @notice Non-upgradeable USDC milestone escrow and 4-layer dispute settlement contract on Base L2.
 * @dev Implements Checks-Effects-Interactions (CEI), EIP-712 typed Verification Receipts,
 *      exact integer basis-point partial payouts, and a 48h timelocked admin configuration
 *      with zero ability for admins to withdraw or freeze user-locked funds.
 */
contract NexoraEscrow is ReentrancyGuard, EIP712, IArbitrator {
    using SafeERC20 for IERC20;

    // -------------------------------------------------------------------------
    // Constants
    // -------------------------------------------------------------------------

    uint256 public constant BPS_DENOMINATOR = 10_000;
    uint256 public constant PLATFORM_FEE_BPS = 150;
    uint256 public constant MIN_FLOOR_LOWER_BOUND = 5_000;
    uint256 public constant TIE_SPLIT_BPS = 5_000;

    uint256 public constant MIN_CHALLENGE_WINDOW = 1 days;
    uint256 public constant MAX_CHALLENGE_WINDOW = 7 days;
    uint256 public constant DEFAULT_CHALLENGE_WINDOW = 2 days;

    uint256 public constant NEGOTIATION_WINDOW = 72 hours;
    uint256 public constant ARBITRATION_DEPOSIT_WINDOW = 48 hours;

    uint256 public constant ARB_DEPOSIT_BPS = 500;
    uint256 public constant MIN_ARB_DEPOSIT = 25e6;
    uint256 public constant MAX_ARB_DEPOSIT = 250e6;
    uint256 public constant MIN_MILESTONE_AMOUNT = 50e6;

    uint256 public constant ADMIN_TIMELOCK_DELAY = 48 hours;
    uint256 public constant ARBITER_QUORUM = 2;

    bytes32 public constant VERIFICATION_RECEIPT_TYPEHASH = keccak256(
        "VerificationReceipt(uint256 milestoneId,bytes32 commitHash,uint256 scoreBps,uint256 nonce)"
    );

    bytes32 public constant MUTUAL_AMENDMENT_TYPEHASH = keccak256(
        "MutualAmendment(uint256 milestoneId,bytes32 specHash,bytes32 publicTestsHash,bytes32 hiddenTestsHash,uint256 amendmentNonce)"
    );

    // -------------------------------------------------------------------------
    // Enums & Structs
    // -------------------------------------------------------------------------

    enum MilestoneStatus {
        DRAFT,
        FUNDED,
        VERIFYING,
        DISPUTED_NEGOTIATION,
        ARBITRATION_DEPOSIT,
        ARBITRATION_ACTIVE,
        COMPLETED,
        REFUNDED
    }

    struct Milestone {
        address client;
        address developer;
        uint256 amount;
        uint256 minFloorBps;
        uint256 challengeWindowSec;
        uint256 deadline;
        bytes32 specHash;
        bytes32 publicTestsHash;
        bytes32 hiddenTestsHash;
        MilestoneStatus status;
        uint256 verifiedScoreBps;
        bytes32 verifiedCommitHash;
        uint256 challengeDeadline;
        uint256 negotiationDeadline;
        uint256 amendmentNonce;
    }

    struct SplitProposal {
        address proposer;
        uint256 devBps;
        uint256 clientBps;
        bool active;
    }

    struct ArbitrationState {
        uint256 requiredDeposit;
        uint256 depositDeadline;
        address firstDepositor;
        bool clientDeposited;
        bool devDeposited;
    }

    struct TimelockAddressUpdate {
        address pendingValue;
        uint256 executeAfter;
        bool active;
    }

    struct TimelockArbitersUpdate {
        address[3] pendingArbiters;
        uint256 executeAfter;
        bool active;
    }

    // -------------------------------------------------------------------------
    // State Variables
    // -------------------------------------------------------------------------

    IERC20 public immutable usdc;

    address public admin;
    address public pendingAdmin;
    address public feeTreasury;
    address public refereeSigner;
    address[3] public arbiters;

    TimelockAddressUpdate public pendingRefereeUpdate;
    TimelockAddressUpdate public pendingTreasuryUpdate;
    TimelockArbitersUpdate public pendingArbitersUpdate;

    uint256 public nextMilestoneId = 1;

    mapping(uint256 milestoneId => Milestone) private _milestones;
    mapping(uint256 milestoneId => SplitProposal) private _splitProposals;
    mapping(uint256 milestoneId => ArbitrationState) private _arbitrations;
    mapping(uint256 milestoneId => mapping(uint256 nonce => bool)) public usedNonces;
    mapping(uint256 milestoneId => mapping(address arbiter => bytes32)) public arbiterVoteHashes;

    // -------------------------------------------------------------------------
    // Events
    // -------------------------------------------------------------------------

    event MilestoneCreated(
        uint256 indexed milestoneId,
        address indexed client,
        address indexed developer,
        uint256 amount,
        uint256 minFloorBps,
        uint256 challengeWindowSec,
        uint256 deadline,
        bytes32 specHash,
        bytes32 publicTestsHash,
        bytes32 hiddenTestsHash
    );
    event DraftHashesUpdated(
        uint256 indexed milestoneId,
        bytes32 specHash,
        bytes32 publicTestsHash,
        bytes32 hiddenTestsHash
    );
    event MilestoneFunded(uint256 indexed milestoneId, address indexed client, uint256 amount);
    event MilestoneAmended(
        uint256 indexed milestoneId,
        bytes32 specHash,
        bytes32 publicTestsHash,
        bytes32 hiddenTestsHash,
        uint256 amendmentNonce
    );
    event VerificationSubmitted(
        uint256 indexed milestoneId,
        bytes32 commitHash,
        uint256 scoreBps,
        uint256 nonce,
        uint256 challengeDeadline
    );
    event MilestoneCompleted(
        uint256 indexed milestoneId,
        uint256 netDevPayout,
        uint256 platformFee,
        uint256 clientRefund
    );
    event DeadlineRefunded(uint256 indexed milestoneId, address indexed client, uint256 amount);
    event ChallengeRaised(
        uint256 indexed milestoneId,
        address indexed client,
        uint256 negotiationDeadline
    );
    event SplitProposed(
        uint256 indexed milestoneId,
        address indexed proposer,
        uint256 devBps,
        uint256 clientBps
    );
    event SplitAccepted(
        uint256 indexed milestoneId,
        address indexed accepter,
        uint256 devBps,
        uint256 clientBps
    );
    event ArbitrationEscalated(
        uint256 indexed milestoneId,
        address indexed firstDepositor,
        uint256 requiredDeposit,
        uint256 depositDeadline
    );
    event ArbitrationDepositMatched(
        uint256 indexed milestoneId,
        address indexed secondDepositor,
        uint256 requiredDeposit
    );
    event ArbitrationDefaultWin(
        uint256 indexed milestoneId,
        address indexed winner,
        uint256 refundedDeposit
    );
    event AdminTransferInitiated(address indexed currentAdmin, address indexed pendingAdmin);
    event AdminTransferAccepted(address indexed previousAdmin, address indexed newAdmin);
    event RefereeUpdateQueued(address indexed pendingReferee, uint256 executeAfter);
    event RefereeUpdateCancelled(address indexed cancelledReferee);
    event RefereeUpdated(address indexed oldReferee, address indexed newReferee);
    event TreasuryUpdateQueued(address indexed pendingTreasury, uint256 executeAfter);
    event TreasuryUpdateCancelled(address indexed cancelledTreasury);
    event TreasuryUpdated(address indexed oldTreasury, address indexed newTreasury);
    event ArbitersUpdateQueued(address[3] pendingArbiters, uint256 executeAfter);
    event ArbitersUpdateCancelled(address[3] cancelledArbiters);
    event ArbitersUpdated(address[3] newArbiters);

    // -------------------------------------------------------------------------
    // Custom Errors
    // -------------------------------------------------------------------------

    error ZeroAddress();
    error ZeroHash();
    error InvalidAmount();
    error InvalidFloorBps();
    error InvalidChallengeWindow();
    error InvalidDeadline();
    error InvalidSplitBps();
    error SamePartyNotAllowed();
    error MilestoneNotFound();
    error InvalidMilestoneStatus(MilestoneStatus current, MilestoneStatus expected);
    error InvalidStateForAction(MilestoneStatus current);
    error UnauthorizedCaller();
    error DeadlineExpired();
    error DeadlineNotReached();
    error ChallengeWindowActive();
    error ChallengeWindowExpired();
    error ScoreBelowFloor(uint256 scoreBps, uint256 minFloorBps);
    error ScoreOutOfRange();
    error NonceAlreadyUsed();
    error InvalidSignature();
    error NoActiveSplitProposal();
    error CannotAcceptOwnProposal();
    error DepositWindowExpired();
    error DepositWindowActive();
    error AlreadyDeposited();
    error DuplicateArbiter();
    error TimelockNotActive();
    error TimelockNotReady(uint256 executeAfter);

    // -------------------------------------------------------------------------
    // Modifiers
    // -------------------------------------------------------------------------

    modifier onlyAdmin() {
        _checkAdmin();
        _;
    }

    modifier milestoneExists(uint256 milestoneId) {
        _checkMilestoneExists(milestoneId);
        _;
    }

    // -------------------------------------------------------------------------
    // Constructor
    // -------------------------------------------------------------------------

    /**
     * @param usdcAddress Base USDC ERC-20 contract address.
     * @param initialAdmin Admin address for timelocked configuration only (zero custody rights).
     * @param initialTreasury Fee recipient address for the 1.5% developer-payout fee.
     * @param initialRefereeSigner Authorized off-chain Referee ECDSA signer address.
     * @param initialArbiters Three distinct Technical Arbiter addresses for 2-of-3 rulings.
     */
    constructor(
        address usdcAddress,
        address initialAdmin,
        address initialTreasury,
        address initialRefereeSigner,
        address[3] memory initialArbiters
    ) EIP712("NexoraEscrow", "1") {
        if (
            usdcAddress == address(0) ||
            initialAdmin == address(0) ||
            initialTreasury == address(0) ||
            initialRefereeSigner == address(0)
        ) {
            revert ZeroAddress();
        }
        _validateArbiters(initialArbiters);

        usdc = IERC20(usdcAddress);
        admin = initialAdmin;
        feeTreasury = initialTreasury;
        refereeSigner = initialRefereeSigner;
        arbiters = initialArbiters;
    }

    // -------------------------------------------------------------------------
    // Milestone Creation & Funding
    // -------------------------------------------------------------------------

    /**
     * @notice Creates a milestone in DRAFT state before USDC is locked.
     */
    function createMilestone(
        address developer,
        uint256 amount,
        uint256 minFloorBps,
        uint256 challengeWindowSec,
        uint256 deadline,
        bytes32 specHash,
        bytes32 publicTestsHash,
        bytes32 hiddenTestsHash
    ) external returns (uint256 milestoneId) {
        milestoneId = _createMilestone(
            msg.sender,
            developer,
            amount,
            minFloorBps,
            challengeWindowSec,
            deadline,
            specHash,
            publicTestsHash,
            hiddenTestsHash
        );
    }

    /**
     * @notice Updates spec and test hashes while the milestone is still in DRAFT state.
     */
    function updateDraftHashes(
        uint256 milestoneId,
        bytes32 specHash,
        bytes32 publicTestsHash,
        bytes32 hiddenTestsHash
    ) external milestoneExists(milestoneId) {
        Milestone storage m = _milestones[milestoneId];
        if (msg.sender != m.client) revert UnauthorizedCaller();
        if (m.status != MilestoneStatus.DRAFT) {
            revert InvalidMilestoneStatus(m.status, MilestoneStatus.DRAFT);
        }
        if (specHash == bytes32(0) || publicTestsHash == bytes32(0) || hiddenTestsHash == bytes32(0)) {
            revert ZeroHash();
        }

        m.specHash = specHash;
        m.publicTestsHash = publicTestsHash;
        m.hiddenTestsHash = hiddenTestsHash;

        emit DraftHashesUpdated(milestoneId, specHash, publicTestsHash, hiddenTestsHash);
    }

    /**
     * @notice Locks exact milestone USDC on-chain, transitioning DRAFT -> FUNDED.
     */
    function fundMilestone(uint256 milestoneId) external nonReentrant milestoneExists(milestoneId) {
        _fundMilestone(milestoneId, msg.sender);
    }

    /**
     * @notice Atomically creates and funds a milestone in a single transaction (-> FUNDED).
     */
    function createAndFundMilestone(
        address developer,
        uint256 amount,
        uint256 minFloorBps,
        uint256 challengeWindowSec,
        uint256 deadline,
        bytes32 specHash,
        bytes32 publicTestsHash,
        bytes32 hiddenTestsHash
    ) external nonReentrant returns (uint256 milestoneId) {
        milestoneId = _createMilestone(
            msg.sender,
            developer,
            amount,
            minFloorBps,
            challengeWindowSec,
            deadline,
            specHash,
            publicTestsHash,
            hiddenTestsHash
        );
        _fundMilestone(milestoneId, msg.sender);
    }

    /**
     * @notice Amends pinned hashes on a FUNDED milestone when co-signed by both parties via EIP-712.
     */
    function amendMilestoneHashes(
        uint256 milestoneId,
        bytes32 specHash,
        bytes32 publicTestsHash,
        bytes32 hiddenTestsHash,
        bytes calldata clientSig,
        bytes calldata devSig
    ) external milestoneExists(milestoneId) {
        Milestone storage m = _milestones[milestoneId];
        if (m.status != MilestoneStatus.FUNDED) {
            revert InvalidMilestoneStatus(m.status, MilestoneStatus.FUNDED);
        }
        if (msg.sender != m.client && msg.sender != m.developer) revert UnauthorizedCaller();
        if (block.timestamp > m.deadline) revert DeadlineExpired();
        if (specHash == bytes32(0) || publicTestsHash == bytes32(0) || hiddenTestsHash == bytes32(0)) {
            revert ZeroHash();
        }

        uint256 currentNonce = m.amendmentNonce;
        bytes32 digest = _hashTypedDataV4(
            keccak256(
                abi.encode(
                    MUTUAL_AMENDMENT_TYPEHASH,
                    milestoneId,
                    specHash,
                    publicTestsHash,
                    hiddenTestsHash,
                    currentNonce
                )
            )
        );

        if (ECDSA.recover(digest, clientSig) != m.client) revert InvalidSignature();
        if (ECDSA.recover(digest, devSig) != m.developer) revert InvalidSignature();

        m.amendmentNonce = currentNonce + 1;
        m.specHash = specHash;
        m.publicTestsHash = publicTestsHash;
        m.hiddenTestsHash = hiddenTestsHash;
        delete _splitProposals[milestoneId];

        emit MilestoneAmended(milestoneId, specHash, publicTestsHash, hiddenTestsHash, currentNonce);
    }

    // -------------------------------------------------------------------------
    // Automated Technical Referee & Settlement (Layer 1)
    // -------------------------------------------------------------------------

    /**
     * @notice Submits an EIP-712 Referee verification receipt, transitioning FUNDED -> VERIFYING.
     */
    function submitVerificationReceipt(
        uint256 milestoneId,
        bytes32 commitHash,
        uint256 scoreBps,
        uint256 nonce,
        bytes calldata signature
    ) external milestoneExists(milestoneId) {
        if (usedNonces[milestoneId][nonce]) revert NonceAlreadyUsed();
        Milestone storage m = _milestones[milestoneId];
        if (m.status != MilestoneStatus.FUNDED) {
            revert InvalidMilestoneStatus(m.status, MilestoneStatus.FUNDED);
        }
        if (block.timestamp > m.deadline) revert DeadlineExpired();
        if (commitHash == bytes32(0)) revert ZeroHash();
        if (scoreBps > BPS_DENOMINATOR) revert ScoreOutOfRange();
        if (scoreBps < m.minFloorBps) revert ScoreBelowFloor(scoreBps, m.minFloorBps);

        bytes32 digest = _hashTypedDataV4(
            keccak256(abi.encode(VERIFICATION_RECEIPT_TYPEHASH, milestoneId, commitHash, scoreBps, nonce))
        );
        if (ECDSA.recover(digest, signature) != refereeSigner) revert InvalidSignature();

        usedNonces[milestoneId][nonce] = true;
        m.verifiedScoreBps = scoreBps;
        m.verifiedCommitHash = commitHash;
        m.challengeDeadline = block.timestamp + m.challengeWindowSec;
        m.status = MilestoneStatus.VERIFYING;
        delete _splitProposals[milestoneId];

        emit VerificationSubmitted(milestoneId, commitHash, scoreBps, nonce, m.challengeDeadline);
    }

    /**
     * @notice Allows the client to waive the remaining challenge window and release funds immediately.
     */
    function approveEarly(uint256 milestoneId) external nonReentrant milestoneExists(milestoneId) {
        Milestone storage m = _milestones[milestoneId];
        if (m.status != MilestoneStatus.VERIFYING) {
            revert InvalidMilestoneStatus(m.status, MilestoneStatus.VERIFYING);
        }
        if (msg.sender != m.client) revert UnauthorizedCaller();

        _completeAndDistribute(milestoneId, m.verifiedScoreBps);
    }

    /**
     * @notice Permissionless payout finalization once the challenge window has elapsed without dispute.
     */
    function finalizePayout(uint256 milestoneId) external nonReentrant milestoneExists(milestoneId) {
        Milestone storage m = _milestones[milestoneId];
        if (m.status != MilestoneStatus.VERIFYING) {
            revert InvalidMilestoneStatus(m.status, MilestoneStatus.VERIFYING);
        }
        if (block.timestamp < m.challengeDeadline) revert ChallengeWindowActive();

        _completeAndDistribute(milestoneId, m.verifiedScoreBps);
    }

    /**
     * @notice Refunds 100% of locked USDC to the client if the deadline expires in FUNDED state.
     */
    function claimDeadlineRefund(uint256 milestoneId) external nonReentrant milestoneExists(milestoneId) {
        Milestone storage m = _milestones[milestoneId];
        if (m.status != MilestoneStatus.FUNDED) {
            revert InvalidMilestoneStatus(m.status, MilestoneStatus.FUNDED);
        }
        if (msg.sender != m.client) revert UnauthorizedCaller();
        if (block.timestamp <= m.deadline) revert DeadlineNotReached();

        m.status = MilestoneStatus.REFUNDED;
        delete _splitProposals[milestoneId];
        uint256 refundAmount = m.amount;

        emit DeadlineRefunded(milestoneId, m.client, refundAmount);

        usdc.safeTransfer(m.client, refundAmount);
    }

    // -------------------------------------------------------------------------
    // Dispute Ladder: Layers 1 -> 2 -> 3 -> 4
    // -------------------------------------------------------------------------

    /**
     * @notice Layer 1 -> Layer 2: Client challenges a passing verification before challengeDeadline.
     */
    function raiseChallenge(uint256 milestoneId) external milestoneExists(milestoneId) {
        Milestone storage m = _milestones[milestoneId];
        if (m.status != MilestoneStatus.VERIFYING) {
            revert InvalidMilestoneStatus(m.status, MilestoneStatus.VERIFYING);
        }
        if (msg.sender != m.client) revert UnauthorizedCaller();
        if (block.timestamp >= m.challengeDeadline) revert ChallengeWindowExpired();

        m.status = MilestoneStatus.DISPUTED_NEGOTIATION;
        m.negotiationDeadline = block.timestamp + NEGOTIATION_WINDOW;
        delete _splitProposals[milestoneId];

        emit ChallengeRaised(milestoneId, msg.sender, m.negotiationDeadline);
    }

    /**
     * @notice Layer 2: Proposes or overwrites a custom basis-point split between developer and client.
     */
    function proposeSplit(
        uint256 milestoneId,
        uint256 devBps,
        uint256 clientBps
    ) external milestoneExists(milestoneId) {
        Milestone storage m = _milestones[milestoneId];
        if (
            m.status != MilestoneStatus.FUNDED &&
            m.status != MilestoneStatus.VERIFYING &&
            m.status != MilestoneStatus.DISPUTED_NEGOTIATION
        ) {
            revert InvalidStateForAction(m.status);
        }
        if (msg.sender != m.client && msg.sender != m.developer) revert UnauthorizedCaller();
        if (devBps + clientBps != BPS_DENOMINATOR) revert InvalidSplitBps();

        _splitProposals[milestoneId] = SplitProposal({
            proposer: msg.sender,
            devBps: devBps,
            clientBps: clientBps,
            active: true
        });

        emit SplitProposed(milestoneId, msg.sender, devBps, clientBps);
    }

    /**
     * @notice Layer 2: Counterparty accepts the active split proposal for immediate atomic settlement.
     */
    function acceptSplit(uint256 milestoneId) external nonReentrant milestoneExists(milestoneId) {
        Milestone storage m = _milestones[milestoneId];
        if (
            m.status != MilestoneStatus.FUNDED &&
            m.status != MilestoneStatus.VERIFYING &&
            m.status != MilestoneStatus.DISPUTED_NEGOTIATION
        ) {
            revert InvalidStateForAction(m.status);
        }
        if (msg.sender != m.client && msg.sender != m.developer) revert UnauthorizedCaller();

        SplitProposal memory proposal = _splitProposals[milestoneId];
        if (!proposal.active) revert NoActiveSplitProposal();
        if (msg.sender == proposal.proposer) revert CannotAcceptOwnProposal();

        emit SplitAccepted(milestoneId, msg.sender, proposal.devBps, proposal.clientBps);

        _completeAndDistribute(milestoneId, proposal.devBps);
    }

    /**
     * @notice Layer 2 -> Layer 3: Escalates a disputed milestone and posts the first arbitration stake.
     */
    function escalateToArbitration(uint256 milestoneId) external nonReentrant milestoneExists(milestoneId) {
        Milestone storage m = _milestones[milestoneId];
        if (m.status != MilestoneStatus.DISPUTED_NEGOTIATION) {
            revert InvalidMilestoneStatus(m.status, MilestoneStatus.DISPUTED_NEGOTIATION);
        }
        if (msg.sender != m.client && msg.sender != m.developer) revert UnauthorizedCaller();

        uint256 requiredDeposit = calculateArbitrationDeposit(m.amount);
        uint256 depositDeadline = block.timestamp + ARBITRATION_DEPOSIT_WINDOW;

        m.status = MilestoneStatus.ARBITRATION_DEPOSIT;
        delete _splitProposals[milestoneId];

        _arbitrations[milestoneId] = ArbitrationState({
            requiredDeposit: requiredDeposit,
            depositDeadline: depositDeadline,
            firstDepositor: msg.sender,
            clientDeposited: msg.sender == m.client,
            devDeposited: msg.sender == m.developer
        });

        emit ArbitrationEscalated(milestoneId, msg.sender, requiredDeposit, depositDeadline);

        usdc.safeTransferFrom(msg.sender, address(this), requiredDeposit);
    }

    /**
     * @notice Layer 3: Counterparty matches the arbitration stake within 48h -> ARBITRATION_ACTIVE.
     */
    function matchArbitrationDeposit(uint256 milestoneId) external nonReentrant milestoneExists(milestoneId) {
        Milestone storage m = _milestones[milestoneId];
        if (m.status != MilestoneStatus.ARBITRATION_DEPOSIT) {
            revert InvalidMilestoneStatus(m.status, MilestoneStatus.ARBITRATION_DEPOSIT);
        }
        if (msg.sender != m.client && msg.sender != m.developer) revert UnauthorizedCaller();

        ArbitrationState storage arb = _arbitrations[milestoneId];
        if (block.timestamp > arb.depositDeadline) revert DepositWindowExpired();
        if (msg.sender == arb.firstDepositor) revert AlreadyDeposited();

        if (msg.sender == m.client) {
            arb.clientDeposited = true;
        } else {
            arb.devDeposited = true;
        }
        m.status = MilestoneStatus.ARBITRATION_ACTIVE;

        emit ArbitrationDepositMatched(milestoneId, msg.sender, arb.requiredDeposit);

        usdc.safeTransferFrom(msg.sender, address(this), arb.requiredDeposit);
    }

    /**
     * @notice Layer 3: Executes automatic 100% default win if counterparty failed to stake within 48h.
     */
    function claimArbitrationDefaultWin(uint256 milestoneId)
        external
        nonReentrant
        milestoneExists(milestoneId)
    {
        Milestone storage m = _milestones[milestoneId];
        if (m.status != MilestoneStatus.ARBITRATION_DEPOSIT) {
            revert InvalidMilestoneStatus(m.status, MilestoneStatus.ARBITRATION_DEPOSIT);
        }

        ArbitrationState storage arb = _arbitrations[milestoneId];
        if (block.timestamp <= arb.depositDeadline) revert DepositWindowActive();

        address winner = arb.firstDepositor;
        uint256 refundedDeposit = arb.requiredDeposit;
        uint256 devBps = winner == m.developer ? BPS_DENOMINATOR : 0;

        emit ArbitrationDefaultWin(milestoneId, winner, refundedDeposit);

        _completeAndDistribute(milestoneId, devBps);
        usdc.safeTransfer(winner, refundedDeposit);
    }

    /**
     * @notice Layer 4: 2-of-3 Technical Arbiter Multisig voting & binding dispute settlement.
     */
    function submitArbiterRuling(
        uint256 milestoneId,
        uint256 devBps,
        uint256 clientBps,
        bytes32 rulingEvidenceHash
    ) external nonReentrant milestoneExists(milestoneId) {
        Milestone storage m = _milestones[milestoneId];
        if (m.status != MilestoneStatus.ARBITRATION_ACTIVE) {
            revert InvalidMilestoneStatus(m.status, MilestoneStatus.ARBITRATION_ACTIVE);
        }
        if (!_isArbiter(msg.sender)) revert UnauthorizedCaller();
        if (devBps + clientBps != BPS_DENOMINATOR) revert InvalidSplitBps();
        if (rulingEvidenceHash == bytes32(0)) revert ZeroHash();

        bytes32 voteHash = keccak256(abi.encode(devBps, clientBps, rulingEvidenceHash));
        arbiterVoteHashes[milestoneId][msg.sender] = voteHash;

        emit ArbiterVoteCast(milestoneId, msg.sender, devBps, clientBps, rulingEvidenceHash);

        (uint256 matchCount, address[2] memory concurring) = _countMatchingVotes(milestoneId, voteHash);
        if (matchCount < ARBITER_QUORUM) {
            return;
        }

        emit DisputeResolved(milestoneId, devBps, clientBps, rulingEvidenceHash);

        _completeAndDistribute(milestoneId, devBps);
        _distributeArbitrationDeposits(milestoneId, devBps, concurring);
    }

    // -------------------------------------------------------------------------
    // Admin Timelocked Governance (Zero User-Fund Custody Rights)
    // -------------------------------------------------------------------------

    function initiateAdminTransfer(address newAdmin) external onlyAdmin {
        if (newAdmin == address(0)) revert ZeroAddress();
        pendingAdmin = newAdmin;
        emit AdminTransferInitiated(admin, newAdmin);
    }

    function acceptAdminTransfer() external {
        if (msg.sender != pendingAdmin) revert UnauthorizedCaller();
        address previous = admin;
        admin = pendingAdmin;
        pendingAdmin = address(0);
        emit AdminTransferAccepted(previous, admin);
    }

    function queueRefereeUpdate(address newReferee) external onlyAdmin {
        if (newReferee == address(0)) revert ZeroAddress();
        uint256 executeAfter = block.timestamp + ADMIN_TIMELOCK_DELAY;
        pendingRefereeUpdate = TimelockAddressUpdate({
            pendingValue: newReferee,
            executeAfter: executeAfter,
            active: true
        });
        emit RefereeUpdateQueued(newReferee, executeAfter);
    }

    function executeRefereeUpdate() external onlyAdmin {
        TimelockAddressUpdate memory upd = pendingRefereeUpdate;
        if (!upd.active) revert TimelockNotActive();
        if (block.timestamp < upd.executeAfter) revert TimelockNotReady(upd.executeAfter);

        address oldReferee = refereeSigner;
        refereeSigner = upd.pendingValue;
        delete pendingRefereeUpdate;
        emit RefereeUpdated(oldReferee, refereeSigner);
    }

    function cancelRefereeUpdate() external onlyAdmin {
        TimelockAddressUpdate memory upd = pendingRefereeUpdate;
        if (!upd.active) revert TimelockNotActive();
        delete pendingRefereeUpdate;
        emit RefereeUpdateCancelled(upd.pendingValue);
    }

    function queueTreasuryUpdate(address newTreasury) external onlyAdmin {
        if (newTreasury == address(0)) revert ZeroAddress();
        uint256 executeAfter = block.timestamp + ADMIN_TIMELOCK_DELAY;
        pendingTreasuryUpdate = TimelockAddressUpdate({
            pendingValue: newTreasury,
            executeAfter: executeAfter,
            active: true
        });
        emit TreasuryUpdateQueued(newTreasury, executeAfter);
    }

    function executeTreasuryUpdate() external onlyAdmin {
        TimelockAddressUpdate memory upd = pendingTreasuryUpdate;
        if (!upd.active) revert TimelockNotActive();
        if (block.timestamp < upd.executeAfter) revert TimelockNotReady(upd.executeAfter);

        address oldTreasury = feeTreasury;
        feeTreasury = upd.pendingValue;
        delete pendingTreasuryUpdate;
        emit TreasuryUpdated(oldTreasury, feeTreasury);
    }

    function cancelTreasuryUpdate() external onlyAdmin {
        TimelockAddressUpdate memory upd = pendingTreasuryUpdate;
        if (!upd.active) revert TimelockNotActive();
        delete pendingTreasuryUpdate;
        emit TreasuryUpdateCancelled(upd.pendingValue);
    }

    function queueArbitersUpdate(address[3] calldata newArbiters) external onlyAdmin {
        _validateArbiters(newArbiters);
        uint256 executeAfter = block.timestamp + ADMIN_TIMELOCK_DELAY;
        pendingArbitersUpdate = TimelockArbitersUpdate({
            pendingArbiters: newArbiters,
            executeAfter: executeAfter,
            active: true
        });
        emit ArbitersUpdateQueued(newArbiters, executeAfter);
    }

    function executeArbitersUpdate() external onlyAdmin {
        TimelockArbitersUpdate memory upd = pendingArbitersUpdate;
        if (!upd.active) revert TimelockNotActive();
        if (block.timestamp < upd.executeAfter) revert TimelockNotReady(upd.executeAfter);

        arbiters = upd.pendingArbiters;
        delete pendingArbitersUpdate;
        emit ArbitersUpdated(arbiters);
    }

    function cancelArbitersUpdate() external onlyAdmin {
        TimelockArbitersUpdate memory upd = pendingArbitersUpdate;
        if (!upd.active) revert TimelockNotActive();
        delete pendingArbitersUpdate;
        emit ArbitersUpdateCancelled(upd.pendingArbiters);
    }

    // -------------------------------------------------------------------------
    // View Helpers & Pure Math
    // -------------------------------------------------------------------------

    function getMilestone(uint256 milestoneId)
        external
        view
        milestoneExists(milestoneId)
        returns (Milestone memory)
    {
        return _milestones[milestoneId];
    }

    function getSplitProposal(uint256 milestoneId)
        external
        view
        milestoneExists(milestoneId)
        returns (SplitProposal memory)
    {
        return _splitProposals[milestoneId];
    }

    function getArbitrationState(uint256 milestoneId)
        external
        view
        milestoneExists(milestoneId)
        returns (ArbitrationState memory)
    {
        return _arbitrations[milestoneId];
    }

    function getArbiters() external view returns (address[3] memory) {
        return arbiters;
    }

    /**
     * @notice Computes exact integer basis-point payout breakdown per PRD Section 12.2.
     */
    function previewPayout(uint256 lockedAmount, uint256 devBps)
        public
        pure
        returns (uint256 netDevPayout, uint256 platformFee, uint256 clientRefund)
    {
        if (devBps > BPS_DENOMINATOR) revert ScoreOutOfRange();
        uint256 grossDevShare = (lockedAmount * devBps) / BPS_DENOMINATOR;
        platformFee = (grossDevShare * PLATFORM_FEE_BPS) / BPS_DENOMINATOR;
        netDevPayout = grossDevShare - platformFee;
        clientRefund = lockedAmount - grossDevShare;
    }

    /**
     * @notice Computes arbitration stake: clamp(5% of lockedAmount, 25 USDC, 250 USDC).
     */
    function calculateArbitrationDeposit(uint256 lockedAmount) public pure returns (uint256) {
        uint256 deposit = (lockedAmount * ARB_DEPOSIT_BPS) / BPS_DENOMINATOR;
        if (deposit < MIN_ARB_DEPOSIT) return MIN_ARB_DEPOSIT;
        if (deposit > MAX_ARB_DEPOSIT) return MAX_ARB_DEPOSIT;
        return deposit;
    }

    // -------------------------------------------------------------------------
    // Internal Helpers
    // -------------------------------------------------------------------------

    function _createMilestone(
        address client,
        address developer,
        uint256 amount,
        uint256 minFloorBps,
        uint256 challengeWindowSec,
        uint256 deadline,
        bytes32 specHash,
        bytes32 publicTestsHash,
        bytes32 hiddenTestsHash
    ) internal returns (uint256 milestoneId) {
        if (developer == address(0)) revert ZeroAddress();
        if (developer == client) revert SamePartyNotAllowed();
        if (amount < MIN_MILESTONE_AMOUNT) revert InvalidAmount();
        if (minFloorBps < MIN_FLOOR_LOWER_BOUND || minFloorBps > BPS_DENOMINATOR) {
            revert InvalidFloorBps();
        }

        uint256 resolvedWindow =
            challengeWindowSec == 0 ? DEFAULT_CHALLENGE_WINDOW : challengeWindowSec;
        if (resolvedWindow < MIN_CHALLENGE_WINDOW || resolvedWindow > MAX_CHALLENGE_WINDOW) {
            revert InvalidChallengeWindow();
        }
        if (deadline <= block.timestamp) revert InvalidDeadline();
        if (specHash == bytes32(0) || publicTestsHash == bytes32(0) || hiddenTestsHash == bytes32(0)) {
            revert ZeroHash();
        }

        milestoneId = nextMilestoneId++;
        _milestones[milestoneId] = Milestone({
            client: client,
            developer: developer,
            amount: amount,
            minFloorBps: minFloorBps,
            challengeWindowSec: resolvedWindow,
            deadline: deadline,
            specHash: specHash,
            publicTestsHash: publicTestsHash,
            hiddenTestsHash: hiddenTestsHash,
            status: MilestoneStatus.DRAFT,
            verifiedScoreBps: 0,
            verifiedCommitHash: bytes32(0),
            challengeDeadline: 0,
            negotiationDeadline: 0,
            amendmentNonce: 0
        });

        emit MilestoneCreated(
            milestoneId,
            client,
            developer,
            amount,
            minFloorBps,
            resolvedWindow,
            deadline,
            specHash,
            publicTestsHash,
            hiddenTestsHash
        );
    }

    function _fundMilestone(uint256 milestoneId, address caller) internal {
        Milestone storage m = _milestones[milestoneId];
        if (caller != m.client) revert UnauthorizedCaller();
        if (m.status != MilestoneStatus.DRAFT) {
            revert InvalidMilestoneStatus(m.status, MilestoneStatus.DRAFT);
        }
        if (block.timestamp >= m.deadline) revert DeadlineExpired();

        m.status = MilestoneStatus.FUNDED;

        emit MilestoneFunded(milestoneId, caller, m.amount);

        usdc.safeTransferFrom(caller, address(this), m.amount);
    }

    function _completeAndDistribute(uint256 milestoneId, uint256 devBps) internal {
        Milestone storage m = _milestones[milestoneId];
        m.status = MilestoneStatus.COMPLETED;
        delete _splitProposals[milestoneId];

        (uint256 netDevPayout, uint256 platformFee, uint256 clientRefund) =
            previewPayout(m.amount, devBps);

        emit MilestoneCompleted(milestoneId, netDevPayout, platformFee, clientRefund);

        if (netDevPayout > 0) {
            usdc.safeTransfer(m.developer, netDevPayout);
        }
        if (platformFee > 0) {
            usdc.safeTransfer(feeTreasury, platformFee);
        }
        if (clientRefund > 0) {
            usdc.safeTransfer(m.client, clientRefund);
        }
    }

    function _distributeArbitrationDeposits(
        uint256 milestoneId,
        uint256 devBps,
        address[2] memory concurringArbiters
    ) internal {
        Milestone storage m = _milestones[milestoneId];
        ArbitrationState storage arb = _arbitrations[milestoneId];
        uint256 dep = arb.requiredDeposit;
        uint256 arbiterPool;

        if (devBps > TIE_SPLIT_BPS) {
            arbiterPool = dep;
            usdc.safeTransfer(m.developer, dep);
        } else if (devBps < TIE_SPLIT_BPS) {
            arbiterPool = dep;
            usdc.safeTransfer(m.client, dep);
        } else {
            uint256 halfDep = dep / 2;
            arbiterPool = (2 * dep) - (2 * halfDep);
            if (halfDep > 0) {
                usdc.safeTransfer(m.client, halfDep);
                usdc.safeTransfer(m.developer, halfDep);
            }
        }

        uint256 firstShare = arbiterPool / 2;
        uint256 secondShare = arbiterPool - firstShare;
        if (firstShare > 0) {
            usdc.safeTransfer(concurringArbiters[0], firstShare);
        }
        if (secondShare > 0) {
            usdc.safeTransfer(concurringArbiters[1], secondShare);
        }
    }

    function _checkAdmin() internal view {
        if (msg.sender != admin) revert UnauthorizedCaller();
    }

    function _checkMilestoneExists(uint256 milestoneId) internal view {
        if (_milestones[milestoneId].client == address(0)) revert MilestoneNotFound();
    }

    function _isArbiter(address account) internal view returns (bool) {
        return account == arbiters[0] || account == arbiters[1] || account == arbiters[2];
    }

    function _countMatchingVotes(uint256 milestoneId, bytes32 voteHash)
        internal
        view
        returns (uint256 count, address[2] memory matched)
    {
        for (uint256 i = 0; i < 3; i++) {
            address arbAddr = arbiters[i];
            if (arbiterVoteHashes[milestoneId][arbAddr] == voteHash) {
                if (count < ARBITER_QUORUM) {
                    matched[count] = arbAddr;
                }
                count++;
            }
        }
    }

    function _validateArbiters(address[3] memory candidates) internal pure {
        if (
            candidates[0] == address(0) ||
            candidates[1] == address(0) ||
            candidates[2] == address(0)
        ) {
            revert ZeroAddress();
        }
        if (
            candidates[0] == candidates[1] ||
            candidates[0] == candidates[2] ||
            candidates[1] == candidates[2]
        ) {
            revert DuplicateArbiter();
        }
    }
}
