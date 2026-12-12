// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/**
 * @title IArbitrator
 * @notice Minimal arbitration interface for NEXORA v1.0 (2-of-3 Technical Arbiter Multisig)
 *         and future v2.0 external arbitration adapters (e.g., Kleros Court).
 */
interface IArbitrator {
    /**
     * @notice Emitted when an arbiter casts a ruling vote for a disputed milestone.
     * @param milestoneId On-chain milestone identifier.
     * @param arbiter Address of the arbiter casting the vote.
     * @param devBps Proposed developer share in basis points (0..10000).
     * @param clientBps Proposed client share in basis points (0..10000).
     * @param rulingEvidenceHash Content-addressed hash of the ruling rationale/evidence.
     */
    event ArbiterVoteCast(
        uint256 indexed milestoneId,
        address indexed arbiter,
        uint256 devBps,
        uint256 clientBps,
        bytes32 rulingEvidenceHash
    );

    /**
     * @notice Emitted when an arbitration ruling achieves quorum and settles a milestone.
     * @param milestoneId On-chain milestone identifier.
     * @param devBps Final developer share in basis points.
     * @param clientBps Final client share in basis points.
     * @param rulingEvidenceHash Content-addressed hash of the ruling evidence.
     */
    event DisputeResolved(
        uint256 indexed milestoneId,
        uint256 devBps,
        uint256 clientBps,
        bytes32 rulingEvidenceHash
    );

    /**
     * @notice Submits an arbiter's binding basis-point ruling for an active dispute.
     * @param milestoneId On-chain milestone identifier.
     * @param devBps Developer share in basis points (devBps + clientBps == 10000).
     * @param clientBps Client share in basis points.
     * @param rulingEvidenceHash Content-addressed hash of the ruling rationale.
     */
    function submitArbiterRuling(
        uint256 milestoneId,
        uint256 devBps,
        uint256 clientBps,
        bytes32 rulingEvidenceHash
    ) external;

    /**
     * @notice Computes the required arbitration stake for a given locked milestone amount.
     * @param lockedAmount Milestone principal in 6-decimal USDC units.
     * @return Required deposit in 6-decimal USDC units.
     */
    function calculateArbitrationDeposit(uint256 lockedAmount) external pure returns (uint256);
}
