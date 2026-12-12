// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {NexoraEscrow} from "../src/NexoraEscrow.sol";
import {MockUSDC} from "./MockUSDC.sol";

contract NexoraEscrowTest is Test {
    NexoraEscrow public escrow;
    MockUSDC public usdc;

    uint256 internal constant REFEREE_PK = 0xA11CE;
    uint256 internal constant CLIENT_PK = 0xB0B;
    uint256 internal constant DEV_PK = 0xDE11;

    address internal admin = makeAddr("admin");
    address internal treasury = makeAddr("treasury");
    address internal refereeSigner;
    address internal client;
    address internal developer;
    address internal stranger = makeAddr("stranger");

    address internal arbiter1 = makeAddr("arbiter1");
    address internal arbiter2 = makeAddr("arbiter2");
    address internal arbiter3 = makeAddr("arbiter3");
    address[3] internal arbiters;

    bytes32 internal constant SPEC_HASH = keccak256("spec-v1");
    bytes32 internal constant PUBLIC_HASH = keccak256("public-tests-v1");
    bytes32 internal constant HIDDEN_HASH = keccak256("hidden-tests-v1");
    bytes32 internal constant COMMIT_HASH = keccak256("commit-sha-abc123");
    bytes32 internal constant RULING_HASH = keccak256("ruling-evidence-v1");

    uint256 internal constant MILESTONE_AMOUNT = 1_000e6; // 1,000 USDC
    uint256 internal constant MIN_FLOOR_BPS = 7_000; // 70%

    function setUp() public {
        refereeSigner = vm.addr(REFEREE_PK);
        client = vm.addr(CLIENT_PK);
        developer = vm.addr(DEV_PK);
        arbiters = [arbiter1, arbiter2, arbiter3];

        usdc = new MockUSDC();
        escrow = new NexoraEscrow(address(usdc), admin, treasury, refereeSigner, arbiters);

        usdc.mint(client, 100_000e6);
        usdc.mint(developer, 100_000e6);

        vm.prank(client);
        usdc.approve(address(escrow), type(uint256).max);
        vm.prank(developer);
        usdc.approve(address(escrow), type(uint256).max);
    }

    // -------------------------------------------------------------------------
    // Helpers
    // -------------------------------------------------------------------------

    function _domainSeparator() internal view returns (bytes32) {
        return keccak256(
            abi.encode(
                keccak256(
                    "EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)"
                ),
                keccak256("NexoraEscrow"),
                keccak256("1"),
                block.chainid,
                address(escrow)
            )
        );
    }

    function _signReceipt(
        uint256 pk,
        uint256 milestoneId,
        bytes32 commitHash,
        uint256 scoreBps,
        uint256 nonce
    ) internal view returns (bytes memory) {
        bytes32 structHash = keccak256(
            abi.encode(
                escrow.VERIFICATION_RECEIPT_TYPEHASH(),
                milestoneId,
                commitHash,
                scoreBps,
                nonce
            )
        );
        bytes32 digest = keccak256(abi.encodePacked("\x19\x01", _domainSeparator(), structHash));
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(pk, digest);
        return abi.encodePacked(r, s, v);
    }

    function _signAmendment(
        uint256 pk,
        uint256 milestoneId,
        bytes32 specHash,
        bytes32 publicHash,
        bytes32 hiddenHash,
        uint256 amendmentNonce
    ) internal view returns (bytes memory) {
        bytes32 structHash = keccak256(
            abi.encode(
                escrow.MUTUAL_AMENDMENT_TYPEHASH(),
                milestoneId,
                specHash,
                publicHash,
                hiddenHash,
                amendmentNonce
            )
        );
        bytes32 digest = keccak256(abi.encodePacked("\x19\x01", _domainSeparator(), structHash));
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(pk, digest);
        return abi.encodePacked(r, s, v);
    }

    function _createDefaultFundedMilestone() internal returns (uint256) {
        vm.prank(client);
        return escrow.createAndFundMilestone(
            developer,
            MILESTONE_AMOUNT,
            MIN_FLOOR_BPS,
            0, // defaults to 48h
            block.timestamp + 14 days,
            SPEC_HASH,
            PUBLIC_HASH,
            HIDDEN_HASH
        );
    }

    // -------------------------------------------------------------------------
    // Constructor Tests
    // -------------------------------------------------------------------------

    function test_ConstructorRevertsOnZeroAddressOrDuplicateArbiters() public {
        vm.expectRevert(NexoraEscrow.ZeroAddress.selector);
        new NexoraEscrow(address(0), admin, treasury, refereeSigner, arbiters);

        vm.expectRevert(NexoraEscrow.ZeroAddress.selector);
        new NexoraEscrow(address(usdc), address(0), treasury, refereeSigner, arbiters);

        vm.expectRevert(NexoraEscrow.ZeroAddress.selector);
        new NexoraEscrow(address(usdc), admin, address(0), refereeSigner, arbiters);

        vm.expectRevert(NexoraEscrow.ZeroAddress.selector);
        new NexoraEscrow(address(usdc), admin, treasury, address(0), arbiters);

        vm.expectRevert(NexoraEscrow.ZeroAddress.selector);
        new NexoraEscrow(
            address(usdc), admin, treasury, refereeSigner, [address(0), arbiter2, arbiter3]
        );

        vm.expectRevert(NexoraEscrow.ZeroAddress.selector);
        new NexoraEscrow(
            address(usdc), admin, treasury, refereeSigner, [arbiter1, address(0), arbiter3]
        );

        vm.expectRevert(NexoraEscrow.ZeroAddress.selector);
        new NexoraEscrow(
            address(usdc), admin, treasury, refereeSigner, [arbiter1, arbiter2, address(0)]
        );

        vm.expectRevert(NexoraEscrow.DuplicateArbiter.selector);
        new NexoraEscrow(
            address(usdc), admin, treasury, refereeSigner, [arbiter1, arbiter1, arbiter3]
        );

        vm.expectRevert(NexoraEscrow.DuplicateArbiter.selector);
        new NexoraEscrow(
            address(usdc), admin, treasury, refereeSigner, [arbiter1, arbiter2, arbiter1]
        );

        vm.expectRevert(NexoraEscrow.DuplicateArbiter.selector);
        new NexoraEscrow(
            address(usdc), admin, treasury, refereeSigner, [arbiter1, arbiter2, arbiter2]
        );
    }

    function test_GetArbitersReturnsConfiguredSet() public view {
        address[3] memory stored = escrow.getArbiters();
        assertEq(stored[0], arbiter1);
        assertEq(stored[1], arbiter2);
        assertEq(stored[2], arbiter3);
    }

    // -------------------------------------------------------------------------
    // Milestone Creation, Draft Updates, Funding & Amendments
    // -------------------------------------------------------------------------

    function test_CreateDraftUpdateAndFundMilestone() public {
        uint256 deadline = block.timestamp + 7 days;
        vm.startPrank(client);
        uint256 id = escrow.createMilestone(
            developer,
            MILESTONE_AMOUNT,
            MIN_FLOOR_BPS,
            3 days,
            deadline,
            SPEC_HASH,
            PUBLIC_HASH,
            HIDDEN_HASH
        );

        NexoraEscrow.Milestone memory m = escrow.getMilestone(id);
        assertEq(uint8(m.status), uint8(NexoraEscrow.MilestoneStatus.DRAFT));
        assertEq(m.challengeWindowSec, 3 days);

        bytes32 newSpec = keccak256("spec-v2");
        bytes32 newPub = keccak256("pub-v2");
        bytes32 newHid = keccak256("hid-v2");
        escrow.updateDraftHashes(id, newSpec, newPub, newHid);

        m = escrow.getMilestone(id);
        assertEq(m.specHash, newSpec);
        assertEq(m.publicTestsHash, newPub);
        assertEq(m.hiddenTestsHash, newHid);

        escrow.fundMilestone(id);
        vm.stopPrank();

        m = escrow.getMilestone(id);
        assertEq(uint8(m.status), uint8(NexoraEscrow.MilestoneStatus.FUNDED));
        assertEq(usdc.balanceOf(address(escrow)), MILESTONE_AMOUNT);
    }

    function test_CreateMilestoneValidationReverts() public {
        uint256 deadline = block.timestamp + 7 days;
        vm.startPrank(client);

        vm.expectRevert(NexoraEscrow.ZeroAddress.selector);
        escrow.createMilestone(
            address(0), MILESTONE_AMOUNT, MIN_FLOOR_BPS, 0, deadline, SPEC_HASH, PUBLIC_HASH, HIDDEN_HASH
        );

        vm.expectRevert(NexoraEscrow.SamePartyNotAllowed.selector);
        escrow.createMilestone(
            client, MILESTONE_AMOUNT, MIN_FLOOR_BPS, 0, deadline, SPEC_HASH, PUBLIC_HASH, HIDDEN_HASH
        );

        vm.expectRevert(NexoraEscrow.InvalidAmount.selector);
        escrow.createMilestone(
            developer, 49e6, MIN_FLOOR_BPS, 0, deadline, SPEC_HASH, PUBLIC_HASH, HIDDEN_HASH
        );

        vm.expectRevert(NexoraEscrow.InvalidFloorBps.selector);
        escrow.createMilestone(
            developer, MILESTONE_AMOUNT, 4_999, 0, deadline, SPEC_HASH, PUBLIC_HASH, HIDDEN_HASH
        );

        vm.expectRevert(NexoraEscrow.InvalidFloorBps.selector);
        escrow.createMilestone(
            developer, MILESTONE_AMOUNT, 10_001, 0, deadline, SPEC_HASH, PUBLIC_HASH, HIDDEN_HASH
        );

        vm.expectRevert(NexoraEscrow.InvalidChallengeWindow.selector);
        escrow.createMilestone(
            developer, MILESTONE_AMOUNT, MIN_FLOOR_BPS, 1 hours, deadline, SPEC_HASH, PUBLIC_HASH, HIDDEN_HASH
        );

        vm.expectRevert(NexoraEscrow.InvalidChallengeWindow.selector);
        escrow.createMilestone(
            developer, MILESTONE_AMOUNT, MIN_FLOOR_BPS, 8 days, deadline, SPEC_HASH, PUBLIC_HASH, HIDDEN_HASH
        );

        vm.expectRevert(NexoraEscrow.InvalidDeadline.selector);
        escrow.createMilestone(
            developer, MILESTONE_AMOUNT, MIN_FLOOR_BPS, 0, block.timestamp, SPEC_HASH, PUBLIC_HASH, HIDDEN_HASH
        );

        vm.expectRevert(NexoraEscrow.ZeroHash.selector);
        escrow.createMilestone(
            developer, MILESTONE_AMOUNT, MIN_FLOOR_BPS, 0, deadline, bytes32(0), PUBLIC_HASH, HIDDEN_HASH
        );

        vm.expectRevert(NexoraEscrow.ZeroHash.selector);
        escrow.createMilestone(
            developer, MILESTONE_AMOUNT, MIN_FLOOR_BPS, 0, deadline, SPEC_HASH, bytes32(0), HIDDEN_HASH
        );

        vm.expectRevert(NexoraEscrow.ZeroHash.selector);
        escrow.createMilestone(
            developer, MILESTONE_AMOUNT, MIN_FLOOR_BPS, 0, deadline, SPEC_HASH, PUBLIC_HASH, bytes32(0)
        );

        vm.stopPrank();
    }

    function test_DraftAndFundingEdgeReverts() public {
        vm.prank(client);
        uint256 id = escrow.createMilestone(
            developer,
            MILESTONE_AMOUNT,
            MIN_FLOOR_BPS,
            0,
            block.timestamp + 1 days,
            SPEC_HASH,
            PUBLIC_HASH,
            HIDDEN_HASH
        );

        vm.expectRevert(NexoraEscrow.MilestoneNotFound.selector);
        escrow.getMilestone(999);

        vm.prank(stranger);
        vm.expectRevert(NexoraEscrow.UnauthorizedCaller.selector);
        escrow.updateDraftHashes(id, SPEC_HASH, PUBLIC_HASH, HIDDEN_HASH);

        vm.prank(client);
        vm.expectRevert(NexoraEscrow.ZeroHash.selector);
        escrow.updateDraftHashes(id, bytes32(0), PUBLIC_HASH, HIDDEN_HASH);

        vm.prank(stranger);
        vm.expectRevert(NexoraEscrow.UnauthorizedCaller.selector);
        escrow.fundMilestone(id);

        vm.warp(block.timestamp + 1 days);
        vm.prank(client);
        vm.expectRevert(NexoraEscrow.DeadlineExpired.selector);
        escrow.fundMilestone(id);

        // Fresh milestone funded, then draft ops must revert
        uint256 fundedId = _createDefaultFundedMilestone();
        vm.startPrank(client);
        vm.expectRevert(
            abi.encodeWithSelector(
                NexoraEscrow.InvalidMilestoneStatus.selector,
                NexoraEscrow.MilestoneStatus.FUNDED,
                NexoraEscrow.MilestoneStatus.DRAFT
            )
        );
        escrow.updateDraftHashes(fundedId, SPEC_HASH, PUBLIC_HASH, HIDDEN_HASH);

        vm.expectRevert(
            abi.encodeWithSelector(
                NexoraEscrow.InvalidMilestoneStatus.selector,
                NexoraEscrow.MilestoneStatus.FUNDED,
                NexoraEscrow.MilestoneStatus.DRAFT
            )
        );
        escrow.fundMilestone(fundedId);
        vm.stopPrank();
    }

    function test_MutualAmendmentCoSignedEIP712() public {
        uint256 id = _createDefaultFundedMilestone();
        bytes32 spec2 = keccak256("amended-spec");
        bytes32 pub2 = keccak256("amended-pub");
        bytes32 hid2 = keccak256("amended-hid");

        bytes memory clientSig = _signAmendment(CLIENT_PK, id, spec2, pub2, hid2, 0);
        bytes memory devSig = _signAmendment(DEV_PK, id, spec2, pub2, hid2, 0);

        // Unauthorized caller rejected
        vm.prank(stranger);
        vm.expectRevert(NexoraEscrow.UnauthorizedCaller.selector);
        escrow.amendMilestoneHashes(id, spec2, pub2, hid2, clientSig, devSig);

        // Wrong signer rejected
        bytes memory badSig = _signAmendment(REFEREE_PK, id, spec2, pub2, hid2, 0);
        vm.prank(client);
        vm.expectRevert(NexoraEscrow.InvalidSignature.selector);
        escrow.amendMilestoneHashes(id, spec2, pub2, hid2, badSig, devSig);

        vm.prank(client);
        vm.expectRevert(NexoraEscrow.InvalidSignature.selector);
        escrow.amendMilestoneHashes(id, spec2, pub2, hid2, clientSig, badSig);

        // Zero hash rejected
        vm.prank(client);
        vm.expectRevert(NexoraEscrow.ZeroHash.selector);
        escrow.amendMilestoneHashes(id, bytes32(0), pub2, hid2, clientSig, devSig);

        // Valid mutual amendment succeeds and increments amendmentNonce
        vm.prank(developer);
        escrow.amendMilestoneHashes(id, spec2, pub2, hid2, clientSig, devSig);

        NexoraEscrow.Milestone memory m = escrow.getMilestone(id);
        assertEq(m.specHash, spec2);
        assertEq(m.publicTestsHash, pub2);
        assertEq(m.hiddenTestsHash, hid2);
        assertEq(m.amendmentNonce, 1);

        // Replaying nonce 0 fails
        vm.prank(client);
        vm.expectRevert(NexoraEscrow.InvalidSignature.selector);
        escrow.amendMilestoneHashes(id, spec2, pub2, hid2, clientSig, devSig);

        // Expired deadline blocks amendment
        vm.warp(m.deadline + 1);
        vm.prank(client);
        vm.expectRevert(NexoraEscrow.DeadlineExpired.selector);
        escrow.amendMilestoneHashes(id, spec2, pub2, hid2, clientSig, devSig);
    }

    // -------------------------------------------------------------------------
    // Verification Receipt, Partial Payout & Early/Timer Finalization
    // -------------------------------------------------------------------------

    function test_FullPassAndFinalizeAfterChallengeWindow() public {
        uint256 id = _createDefaultFundedMilestone();
        bytes memory sig = _signReceipt(REFEREE_PK, id, COMMIT_HASH, 10_000, 1);

        escrow.submitVerificationReceipt(id, COMMIT_HASH, 10_000, 1, sig);
        NexoraEscrow.Milestone memory m = escrow.getMilestone(id);
        assertEq(uint8(m.status), uint8(NexoraEscrow.MilestoneStatus.VERIFYING));
        assertEq(m.verifiedScoreBps, 10_000);
        assertEq(m.verifiedCommitHash, COMMIT_HASH);

        // Cannot finalize before challenge window expires
        vm.expectRevert(NexoraEscrow.ChallengeWindowActive.selector);
        escrow.finalizePayout(id);

        uint256 devBefore = usdc.balanceOf(developer);
        uint256 treasuryBefore = usdc.balanceOf(treasury);
        uint256 clientBefore = usdc.balanceOf(client);

        // Permissionless finalize after 48h
        vm.warp(m.challengeDeadline);
        vm.prank(stranger);
        escrow.finalizePayout(id);

        // 1000 USDC: 1.5% fee = 15 USDC; net dev = 985 USDC; refund = 0
        assertEq(usdc.balanceOf(developer) - devBefore, 985e6);
        assertEq(usdc.balanceOf(treasury) - treasuryBefore, 15e6);
        assertEq(usdc.balanceOf(client) - clientBefore, 0);
        assertEq(usdc.balanceOf(address(escrow)), 0);
        assertEq(uint8(escrow.getMilestone(id).status), uint8(NexoraEscrow.MilestoneStatus.COMPLETED));
    }

    function test_PartialPayoutAndApproveEarly() public {
        uint256 id = _createDefaultFundedMilestone();
        // 80% score (8000 bps >= 7000 floor)
        bytes memory sig = _signReceipt(REFEREE_PK, id, COMMIT_HASH, 8_000, 7);
        escrow.submitVerificationReceipt(id, COMMIT_HASH, 8_000, 7, sig);

        // Stranger cannot approve early
        vm.prank(stranger);
        vm.expectRevert(NexoraEscrow.UnauthorizedCaller.selector);
        escrow.approveEarly(id);

        uint256 devBefore = usdc.balanceOf(developer);
        uint256 treasuryBefore = usdc.balanceOf(treasury);
        uint256 clientBefore = usdc.balanceOf(client);

        vm.prank(client);
        escrow.approveEarly(id);

        // Gross dev = 800 USDC; Fee = 12 USDC; Net dev = 788 USDC; Client refund = 200 USDC
        assertEq(usdc.balanceOf(developer) - devBefore, 788e6);
        assertEq(usdc.balanceOf(treasury) - treasuryBefore, 12e6);
        assertEq(usdc.balanceOf(client) - clientBefore, 200e6);
        assertEq(usdc.balanceOf(address(escrow)), 0);
    }

    function test_VerificationReceiptValidationAndReplayChecks() public {
        uint256 id = _createDefaultFundedMilestone();

        // Zero commitHash
        bytes memory sig0 = _signReceipt(REFEREE_PK, id, bytes32(0), 8_000, 1);
        vm.expectRevert(NexoraEscrow.ZeroHash.selector);
        escrow.submitVerificationReceipt(id, bytes32(0), 8_000, 1, sig0);

        // Score > 10000
        bytes memory sigHigh = _signReceipt(REFEREE_PK, id, COMMIT_HASH, 10_001, 1);
        vm.expectRevert(NexoraEscrow.ScoreOutOfRange.selector);
        escrow.submitVerificationReceipt(id, COMMIT_HASH, 10_001, 1, sigHigh);

        // Score below min floor
        bytes memory sigLow = _signReceipt(REFEREE_PK, id, COMMIT_HASH, 6_999, 1);
        vm.expectRevert(
            abi.encodeWithSelector(NexoraEscrow.ScoreBelowFloor.selector, 6_999, MIN_FLOOR_BPS)
        );
        escrow.submitVerificationReceipt(id, COMMIT_HASH, 6_999, 1, sigLow);

        // Wrong signer
        bytes memory sigBadSigner = _signReceipt(CLIENT_PK, id, COMMIT_HASH, 9_000, 1);
        vm.expectRevert(NexoraEscrow.InvalidSignature.selector);
        escrow.submitVerificationReceipt(id, COMMIT_HASH, 9_000, 1, sigBadSigner);

        // Cross-chain replay fails
        bytes memory sigValid = _signReceipt(REFEREE_PK, id, COMMIT_HASH, 9_000, 1);
        vm.chainId(8453);
        vm.expectRevert(NexoraEscrow.InvalidSignature.selector);
        escrow.submitVerificationReceipt(id, COMMIT_HASH, 9_000, 1, sigValid);
        vm.chainId(31337);

        // Nonce replay / post-verifying submission blocked
        bytes memory sig42 = _signReceipt(REFEREE_PK, id, COMMIT_HASH, 9_000, 42);
        escrow.submitVerificationReceipt(id, COMMIT_HASH, 9_000, 42, sig42);
        assertTrue(escrow.usedNonces(id, 42));

        // Replaying the same nonce explicitly reverts with NonceAlreadyUsed
        vm.expectRevert(NexoraEscrow.NonceAlreadyUsed.selector);
        escrow.submitVerificationReceipt(id, COMMIT_HASH, 9_000, 42, sig42);

        // Submitting a fresh nonce when already VERIFYING reverts with InvalidMilestoneStatus
        bytes memory sig43 = _signReceipt(REFEREE_PK, id, COMMIT_HASH, 9_000, 43);
        vm.expectRevert(
            abi.encodeWithSelector(
                NexoraEscrow.InvalidMilestoneStatus.selector,
                NexoraEscrow.MilestoneStatus.VERIFYING,
                NexoraEscrow.MilestoneStatus.FUNDED
            )
        );
        escrow.submitVerificationReceipt(id, COMMIT_HASH, 9_000, 43, sig43);

        // Expired deadline rejects receipt submission
        uint256 id2 = _createDefaultFundedMilestone();
        NexoraEscrow.Milestone memory m2 = escrow.getMilestone(id2);
        bytes memory sig2 = _signReceipt(REFEREE_PK, id2, COMMIT_HASH, 9_000, 1);
        vm.warp(m2.deadline + 1);
        vm.expectRevert(NexoraEscrow.DeadlineExpired.selector);
        escrow.submitVerificationReceipt(id2, COMMIT_HASH, 9_000, 1, sig2);
    }

    function test_DeadlineRefund() public {
        uint256 id = _createDefaultFundedMilestone();
        NexoraEscrow.Milestone memory m = escrow.getMilestone(id);

        vm.prank(client);
        vm.expectRevert(NexoraEscrow.DeadlineNotReached.selector);
        escrow.claimDeadlineRefund(id);

        vm.warp(m.deadline + 1);

        vm.prank(stranger);
        vm.expectRevert(NexoraEscrow.UnauthorizedCaller.selector);
        escrow.claimDeadlineRefund(id);

        uint256 clientBefore = usdc.balanceOf(client);
        vm.prank(client);
        escrow.claimDeadlineRefund(id);

        assertEq(usdc.balanceOf(client) - clientBefore, MILESTONE_AMOUNT);
        assertEq(usdc.balanceOf(address(escrow)), 0);
        assertEq(uint8(escrow.getMilestone(id).status), uint8(NexoraEscrow.MilestoneStatus.REFUNDED));
    }

    // -------------------------------------------------------------------------
    // Dispute Ladder: Layers 1 -> 2 -> 3 -> 4
    // -------------------------------------------------------------------------

    function test_Layer2MutualSplitNegotiation() public {
        uint256 id = _createDefaultFundedMilestone();
        escrow.submitVerificationReceipt(
            id, COMMIT_HASH, 9_000, 1, _signReceipt(REFEREE_PK, id, COMMIT_HASH, 9_000, 1)
        );

        // Stranger cannot raise challenge
        vm.prank(stranger);
        vm.expectRevert(NexoraEscrow.UnauthorizedCaller.selector);
        escrow.raiseChallenge(id);

        // Client raises challenge inside 48h window
        vm.prank(client);
        escrow.raiseChallenge(id);
        assertEq(
            uint8(escrow.getMilestone(id).status),
            uint8(NexoraEscrow.MilestoneStatus.DISPUTED_NEGOTIATION)
        );

        // No active proposal cannot be accepted
        vm.prank(developer);
        vm.expectRevert(NexoraEscrow.NoActiveSplitProposal.selector);
        escrow.acceptSplit(id);

        // Invalid split sum reverts
        vm.prank(client);
        vm.expectRevert(NexoraEscrow.InvalidSplitBps.selector);
        escrow.proposeSplit(id, 6_000, 3_000);

        // Client proposes 60/40
        vm.prank(client);
        escrow.proposeSplit(id, 6_000, 4_000);

        // Proposer cannot accept own proposal
        vm.prank(client);
        vm.expectRevert(NexoraEscrow.CannotAcceptOwnProposal.selector);
        escrow.acceptSplit(id);

        // Developer counters with 75/25 (overwrites prior proposal)
        vm.prank(developer);
        escrow.proposeSplit(id, 7_500, 2_500);
        NexoraEscrow.SplitProposal memory prop = escrow.getSplitProposal(id);
        assertTrue(prop.active);
        assertEq(prop.proposer, developer);
        assertEq(prop.devBps, 7_500);

        uint256 devBefore = usdc.balanceOf(developer);
        uint256 treasuryBefore = usdc.balanceOf(treasury);
        uint256 clientBefore = usdc.balanceOf(client);

        // Client accepts -> 750 gross dev -> 11.25 fee -> 738.75 net dev; 250 client refund
        vm.prank(client);
        escrow.acceptSplit(id);

        assertEq(usdc.balanceOf(developer) - devBefore, 738_750_000);
        assertEq(usdc.balanceOf(treasury) - treasuryBefore, 11_250_000);
        assertEq(usdc.balanceOf(client) - clientBefore, 250_000_000);
        assertEq(usdc.balanceOf(address(escrow)), 0);
        assertEq(uint8(escrow.getMilestone(id).status), uint8(NexoraEscrow.MilestoneStatus.COMPLETED));
    }

    function test_RaiseChallengeRevertsAfterChallengeDeadline() public {
        uint256 id = _createDefaultFundedMilestone();
        escrow.submitVerificationReceipt(
            id, COMMIT_HASH, 9_000, 1, _signReceipt(REFEREE_PK, id, COMMIT_HASH, 9_000, 1)
        );
        NexoraEscrow.Milestone memory m = escrow.getMilestone(id);
        vm.warp(m.challengeDeadline);

        vm.prank(client);
        vm.expectRevert(NexoraEscrow.ChallengeWindowExpired.selector);
        escrow.raiseChallenge(id);
    }

    function test_Layer3ArbitrationDepositDefaultWinDevAndClient() public {
        // Case A: Developer escalates, client ghosts -> developer wins 100% + deposit refunded
        uint256 idA = _createDefaultFundedMilestone();
        escrow.submitVerificationReceipt(
            idA, COMMIT_HASH, 8_000, 1, _signReceipt(REFEREE_PK, idA, COMMIT_HASH, 8_000, 1)
        );
        vm.prank(client);
        escrow.raiseChallenge(idA);

        uint256 expectedDep = escrow.calculateArbitrationDeposit(MILESTONE_AMOUNT);
        assertEq(expectedDep, 50e6); // 5% of 1000 USDC = 50 USDC

        uint256 devBefore = usdc.balanceOf(developer);
        vm.prank(developer);
        escrow.escalateToArbitration(idA);
        assertEq(devBefore - usdc.balanceOf(developer), expectedDep);

        // First depositor cannot match own deposit
        vm.prank(developer);
        vm.expectRevert(NexoraEscrow.AlreadyDeposited.selector);
        escrow.matchArbitrationDeposit(idA);

        // Cannot claim default before 48h deposit deadline
        vm.expectRevert(NexoraEscrow.DepositWindowActive.selector);
        escrow.claimArbitrationDefaultWin(idA);

        // Warp past 48h -> permissionless default win
        vm.warp(block.timestamp + 48 hours + 1);
        uint256 treasuryBefore = usdc.balanceOf(treasury);
        escrow.claimArbitrationDefaultWin(idA);

        // Dev gets 985 USDC + 50 USDC deposit back = 1035 USDC; net change from devBefore = +985 USDC
        assertEq(usdc.balanceOf(developer) - devBefore, 985e6);
        assertEq(usdc.balanceOf(treasury) - treasuryBefore, 15e6);
        assertEq(usdc.balanceOf(address(escrow)), 0);

        // Case B: Client escalates, developer ghosts -> client gets 100% milestone + deposit
        uint256 idB = _createDefaultFundedMilestone();
        escrow.submitVerificationReceipt(
            idB, COMMIT_HASH, 8_000, 1, _signReceipt(REFEREE_PK, idB, COMMIT_HASH, 8_000, 1)
        );
        vm.prank(client);
        escrow.raiseChallenge(idB);

        uint256 clientBefore = usdc.balanceOf(client);
        vm.prank(client);
        escrow.escalateToArbitration(idB);

        vm.warp(block.timestamp + 48 hours + 1);
        // Late match fails
        vm.prank(developer);
        vm.expectRevert(NexoraEscrow.DepositWindowExpired.selector);
        escrow.matchArbitrationDeposit(idB);

        escrow.claimArbitrationDefaultWin(idB);
        // Client spent 50 deposit, got 1000 milestone + 50 deposit back -> net +1000 USDC
        assertEq(usdc.balanceOf(client) - clientBefore, MILESTONE_AMOUNT);
        assertEq(usdc.balanceOf(address(escrow)), 0);
    }

    function test_Layer4ArbiterRuling_DevPrevails() public {
        uint256 id = _createDefaultFundedMilestone();
        escrow.submitVerificationReceipt(
            id, COMMIT_HASH, 8_000, 1, _signReceipt(REFEREE_PK, id, COMMIT_HASH, 8_000, 1)
        );
        vm.prank(client);
        escrow.raiseChallenge(id);

        vm.prank(client);
        escrow.escalateToArbitration(id);
        vm.prank(developer);
        escrow.matchArbitrationDeposit(id);

        assertEq(
            uint8(escrow.getMilestone(id).status),
            uint8(NexoraEscrow.MilestoneStatus.ARBITRATION_ACTIVE)
        );

        // Non-arbiter rejected
        vm.prank(stranger);
        vm.expectRevert(NexoraEscrow.UnauthorizedCaller.selector);
        escrow.submitArbiterRuling(id, 7_000, 3_000, RULING_HASH);

        // Invalid split / zero hash rejected
        vm.prank(arbiter1);
        vm.expectRevert(NexoraEscrow.InvalidSplitBps.selector);
        escrow.submitArbiterRuling(id, 7_000, 2_000, RULING_HASH);

        vm.prank(arbiter1);
        vm.expectRevert(NexoraEscrow.ZeroHash.selector);
        escrow.submitArbiterRuling(id, 7_000, 3_000, bytes32(0));

        uint256 devBefore = usdc.balanceOf(developer);
        uint256 clientBefore = usdc.balanceOf(client);
        uint256 treasuryBefore = usdc.balanceOf(treasury);

        // Arbiter 1 votes 70/30, Arbiter 2 dissents 50/50, Arbiter 3 concurs 70/30 -> 2-of-3 reached
        vm.prank(arbiter1);
        escrow.submitArbiterRuling(id, 7_000, 3_000, RULING_HASH);
        assertEq(
            uint8(escrow.getMilestone(id).status),
            uint8(NexoraEscrow.MilestoneStatus.ARBITRATION_ACTIVE)
        );

        vm.prank(arbiter2);
        escrow.submitArbiterRuling(id, 5_000, 5_000, RULING_HASH);

        vm.prank(arbiter3);
        escrow.submitArbiterRuling(id, 7_000, 3_000, RULING_HASH);

        // Dev gets 700 - 10.5 fee = 689.5 USDC + 50 USDC deposit refund = 739.5 USDC
        // Client gets 300 USDC refund; loser's 50 USDC deposit split 25/25 to arbiter1 & arbiter3
        assertEq(usdc.balanceOf(developer) - devBefore, 739_500_000);
        assertEq(usdc.balanceOf(client) - clientBefore, 300_000_000);
        assertEq(usdc.balanceOf(treasury) - treasuryBefore, 10_500_000);
        assertEq(usdc.balanceOf(arbiter1), 25e6);
        assertEq(usdc.balanceOf(arbiter2), 0);
        assertEq(usdc.balanceOf(arbiter3), 25e6);
        assertEq(usdc.balanceOf(address(escrow)), 0);
    }

    function test_Layer4ArbiterRuling_ClientPrevailsAndExactTie() public {
        // Case 1: Client prevails (devBps = 3000 < 5000)
        uint256 id1 = _createDefaultFundedMilestone();
        escrow.submitVerificationReceipt(
            id1, COMMIT_HASH, 8_000, 1, _signReceipt(REFEREE_PK, id1, COMMIT_HASH, 8_000, 1)
        );
        vm.prank(client);
        escrow.raiseChallenge(id1);
        vm.prank(client);
        escrow.escalateToArbitration(id1);
        vm.prank(developer);
        escrow.matchArbitrationDeposit(id1);

        uint256 clientBefore = usdc.balanceOf(client);
        vm.prank(arbiter1);
        escrow.submitArbiterRuling(id1, 3_000, 7_000, RULING_HASH);
        vm.prank(arbiter2);
        escrow.submitArbiterRuling(id1, 3_000, 7_000, RULING_HASH);

        // Client gets 700 USDC milestone refund + 50 USDC deposit refund = 750 USDC
        assertEq(usdc.balanceOf(client) - clientBefore, 750e6);
        assertEq(usdc.balanceOf(arbiter1), 25e6);
        assertEq(usdc.balanceOf(arbiter2), 25e6);
        assertEq(usdc.balanceOf(address(escrow)), 0);

        // Case 2: Exact 50/50 tie -> both get 50% of their deposit (25 USDC each), arbiters split 50 USDC
        uint256 id2 = _createDefaultFundedMilestone();
        escrow.submitVerificationReceipt(
            id2, COMMIT_HASH, 8_000, 1, _signReceipt(REFEREE_PK, id2, COMMIT_HASH, 8_000, 1)
        );
        vm.prank(client);
        escrow.raiseChallenge(id2);
        vm.prank(client);
        escrow.escalateToArbitration(id2);
        vm.prank(developer);
        escrow.matchArbitrationDeposit(id2);

        uint256 clientBefore2 = usdc.balanceOf(client);
        uint256 devBefore2 = usdc.balanceOf(developer);

        vm.prank(arbiter1);
        escrow.submitArbiterRuling(id2, 5_000, 5_000, RULING_HASH);
        vm.prank(arbiter2);
        escrow.submitArbiterRuling(id2, 5_000, 5_000, RULING_HASH);

        // Client: 500 + 25 deposit = 525 USDC
        // Dev: (500 - 7.5 fee = 492.5) + 25 deposit = 517.5 USDC
        assertEq(usdc.balanceOf(client) - clientBefore2, 525e6);
        assertEq(usdc.balanceOf(developer) - devBefore2, 517_500_000);
        assertEq(usdc.balanceOf(arbiter1), 50e6);
        assertEq(usdc.balanceOf(arbiter2), 50e6);
        assertEq(usdc.balanceOf(address(escrow)), 0);
    }

    // -------------------------------------------------------------------------
    // Admin Timelock & Governance Safety
    // -------------------------------------------------------------------------

    function test_AdminTimelockUpdatesAndTransfer() public {
        address newReferee = makeAddr("newReferee");
        address newTreasury = makeAddr("newTreasury");
        address newAdmin = makeAddr("newAdmin");
        address[3] memory newArbiters = [makeAddr("a1"), makeAddr("a2"), makeAddr("a3")];

        // Non-admin blocked
        vm.prank(stranger);
        vm.expectRevert(NexoraEscrow.UnauthorizedCaller.selector);
        escrow.queueRefereeUpdate(newReferee);

        vm.startPrank(admin);

        // Execute without queue fails
        vm.expectRevert(NexoraEscrow.TimelockNotActive.selector);
        escrow.executeRefereeUpdate();
        vm.expectRevert(NexoraEscrow.TimelockNotActive.selector);
        escrow.executeTreasuryUpdate();
        vm.expectRevert(NexoraEscrow.TimelockNotActive.selector);
        escrow.executeArbitersUpdate();

        // Queue updates
        escrow.queueRefereeUpdate(newReferee);
        escrow.queueTreasuryUpdate(newTreasury);
        escrow.queueArbitersUpdate(newArbiters);

        // Early execution blocked
        vm.expectRevert();
        escrow.executeRefereeUpdate();
        vm.expectRevert();
        escrow.executeTreasuryUpdate();
        vm.expectRevert();
        escrow.executeArbitersUpdate();

        // Warp 48h and execute
        vm.warp(block.timestamp + 48 hours);
        escrow.executeRefereeUpdate();
        escrow.executeTreasuryUpdate();
        escrow.executeArbitersUpdate();

        assertEq(escrow.refereeSigner(), newReferee);
        assertEq(escrow.feeTreasury(), newTreasury);
        assertEq(escrow.arbiters(0), newArbiters[0]);

        // Cancel flows
        escrow.queueRefereeUpdate(stranger);
        escrow.cancelRefereeUpdate();
        vm.expectRevert(NexoraEscrow.TimelockNotActive.selector);
        escrow.executeRefereeUpdate();

        escrow.queueTreasuryUpdate(stranger);
        escrow.cancelTreasuryUpdate();
        vm.expectRevert(NexoraEscrow.TimelockNotActive.selector);
        escrow.executeTreasuryUpdate();

        escrow.queueArbitersUpdate([stranger, arbiter1, arbiter2]);
        escrow.cancelArbitersUpdate();
        vm.expectRevert(NexoraEscrow.TimelockNotActive.selector);
        escrow.executeArbitersUpdate();

        // Zero address / inactive cancel guards
        vm.expectRevert(NexoraEscrow.ZeroAddress.selector);
        escrow.queueRefereeUpdate(address(0));
        vm.expectRevert(NexoraEscrow.ZeroAddress.selector);
        escrow.queueTreasuryUpdate(address(0));
        vm.expectRevert(NexoraEscrow.ZeroAddress.selector);
        escrow.initiateAdminTransfer(address(0));
        vm.expectRevert(NexoraEscrow.TimelockNotActive.selector);
        escrow.cancelRefereeUpdate();
        vm.expectRevert(NexoraEscrow.TimelockNotActive.selector);
        escrow.cancelTreasuryUpdate();
        vm.expectRevert(NexoraEscrow.TimelockNotActive.selector);
        escrow.cancelArbitersUpdate();

        // 2-step admin transfer
        escrow.initiateAdminTransfer(newAdmin);
        vm.stopPrank();

        vm.prank(stranger);
        vm.expectRevert(NexoraEscrow.UnauthorizedCaller.selector);
        escrow.acceptAdminTransfer();

        vm.prank(newAdmin);
        escrow.acceptAdminTransfer();
        assertEq(escrow.admin(), newAdmin);
    }

    function test_CalculateArbitrationDepositBounds() public view {
        // Below 500 USDC -> clamped to 25 USDC
        assertEq(escrow.calculateArbitrationDeposit(100e6), 25e6);
        // 2,000 USDC * 5% = 100 USDC
        assertEq(escrow.calculateArbitrationDeposit(2_000e6), 100e6);
        // Above 5,000 USDC -> clamped to 250 USDC
        assertEq(escrow.calculateArbitrationDeposit(50_000e6), 250e6);
    }

    function test_DevEscalatesClientMatchesAndViews() public {
        uint256 id = _createDefaultFundedMilestone();
        escrow.submitVerificationReceipt(
            id, COMMIT_HASH, 8_000, 1, _signReceipt(REFEREE_PK, id, COMMIT_HASH, 8_000, 1)
        );
        vm.prank(client);
        escrow.raiseChallenge(id);

        vm.prank(developer);
        escrow.escalateToArbitration(id);

        NexoraEscrow.ArbitrationState memory arbBefore = escrow.getArbitrationState(id);
        assertTrue(arbBefore.devDeposited);
        assertFalse(arbBefore.clientDeposited);

        vm.prank(client);
        escrow.matchArbitrationDeposit(id);

        NexoraEscrow.ArbitrationState memory arbAfter = escrow.getArbitrationState(id);
        assertTrue(arbAfter.clientDeposited);
        assertTrue(arbAfter.devDeposited);
    }

    function test_AllStateAndAccessGuards() public {
        // previewPayout > 10000 reverts
        vm.expectRevert(NexoraEscrow.ScoreOutOfRange.selector);
        escrow.previewPayout(100e6, 10_001);

        // DRAFT milestone guards
        vm.prank(client);
        uint256 draftId = escrow.createMilestone(
            developer, MILESTONE_AMOUNT, MIN_FLOOR_BPS, 0, block.timestamp + 7 days, SPEC_HASH, PUBLIC_HASH, HIDDEN_HASH
        );

        bytes memory cSig = _signAmendment(CLIENT_PK, draftId, SPEC_HASH, PUBLIC_HASH, HIDDEN_HASH, 0);
        bytes memory dSig = _signAmendment(DEV_PK, draftId, SPEC_HASH, PUBLIC_HASH, HIDDEN_HASH, 0);
        vm.prank(client);
        vm.expectRevert();
        escrow.amendMilestoneHashes(draftId, SPEC_HASH, PUBLIC_HASH, HIDDEN_HASH, cSig, dSig);

        vm.prank(client);
        vm.expectRevert();
        escrow.approveEarly(draftId);

        vm.expectRevert();
        escrow.finalizePayout(draftId);

        vm.prank(client);
        vm.expectRevert();
        escrow.claimDeadlineRefund(draftId);

        vm.prank(client);
        vm.expectRevert();
        escrow.raiseChallenge(draftId);

        vm.prank(client);
        vm.expectRevert();
        escrow.proposeSplit(draftId, 5_000, 5_000);

        vm.prank(client);
        vm.expectRevert();
        escrow.acceptSplit(draftId);

        vm.prank(client);
        vm.expectRevert();
        escrow.escalateToArbitration(draftId);

        vm.prank(client);
        vm.expectRevert();
        escrow.matchArbitrationDeposit(draftId);

        vm.expectRevert();
        escrow.claimArbitrationDefaultWin(draftId);

        vm.prank(arbiter1);
        vm.expectRevert();
        escrow.submitArbiterRuling(draftId, 5_000, 5_000, RULING_HASH);

        // FUNDED -> DISPUTED_NEGOTIATION unauthorized caller checks
        uint256 id = _createDefaultFundedMilestone();

        vm.prank(stranger);
        vm.expectRevert(NexoraEscrow.UnauthorizedCaller.selector);
        escrow.proposeSplit(id, 5_000, 5_000);

        vm.prank(stranger);
        vm.expectRevert(NexoraEscrow.UnauthorizedCaller.selector);
        escrow.acceptSplit(id);

        escrow.submitVerificationReceipt(
            id, COMMIT_HASH, 8_000, 1, _signReceipt(REFEREE_PK, id, COMMIT_HASH, 8_000, 1)
        );
        vm.prank(client);
        escrow.raiseChallenge(id);

        vm.prank(stranger);
        vm.expectRevert(NexoraEscrow.UnauthorizedCaller.selector);
        escrow.escalateToArbitration(id);

        vm.prank(client);
        escrow.escalateToArbitration(id);

        vm.prank(stranger);
        vm.expectRevert(NexoraEscrow.UnauthorizedCaller.selector);
        escrow.matchArbitrationDeposit(id);
    }
}
