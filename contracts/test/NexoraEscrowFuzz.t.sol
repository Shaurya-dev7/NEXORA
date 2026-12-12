// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {NexoraEscrow} from "../src/NexoraEscrow.sol";
import {MockUSDC} from "./MockUSDC.sol";

contract NexoraEscrowFuzzTest is Test {
    NexoraEscrow public escrow;
    MockUSDC public usdc;

    uint256 internal constant REFEREE_PK = 0xA11CE;
    address internal admin = makeAddr("admin");
    address internal treasury = makeAddr("treasury");
    address internal refereeSigner;
    address internal client = makeAddr("client");
    address internal developer = makeAddr("developer");
    address internal arbiter1 = makeAddr("arbiter1");
    address internal arbiter2 = makeAddr("arbiter2");
    address internal arbiter3 = makeAddr("arbiter3");

    bytes32 internal constant SPEC_HASH = keccak256("spec");
    bytes32 internal constant PUBLIC_HASH = keccak256("pub");
    bytes32 internal constant HIDDEN_HASH = keccak256("hid");
    bytes32 internal constant COMMIT_HASH = keccak256("commit");
    bytes32 internal constant RULING_HASH = keccak256("ruling");

    function setUp() public {
        refereeSigner = vm.addr(REFEREE_PK);
        usdc = new MockUSDC();
        escrow = new NexoraEscrow(
            address(usdc), admin, treasury, refereeSigner, [arbiter1, arbiter2, arbiter3]
        );
    }

    function _signReceipt(uint256 milestoneId, uint256 scoreBps, uint256 nonce)
        internal
        view
        returns (bytes memory)
    {
        bytes32 domainSeparator = keccak256(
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
        bytes32 structHash = keccak256(
            abi.encode(
                escrow.VERIFICATION_RECEIPT_TYPEHASH(),
                milestoneId,
                COMMIT_HASH,
                scoreBps,
                nonce
            )
        );
        bytes32 digest = keccak256(abi.encodePacked("\x19\x01", domainSeparator, structHash));
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(REFEREE_PK, digest);
        return abi.encodePacked(r, s, v);
    }

    function testFuzz_PayoutMathConservation(uint256 amount, uint256 devBps) public view {
        amount = bound(amount, escrow.MIN_MILESTONE_AMOUNT(), 1_000_000_000e6);
        devBps = bound(devBps, 0, 10_000);

        (uint256 netDevPayout, uint256 platformFee, uint256 clientRefund) =
            escrow.previewPayout(amount, devBps);

        // Exact conservation of wei: zero rounding dust lost
        assertEq(netDevPayout + platformFee + clientRefund, amount);

        // Platform fee must never be charged on client refund
        uint256 grossDev = (amount * devBps) / 10_000;
        assertEq(netDevPayout + platformFee, grossDev);
        assertEq(clientRefund, amount - grossDev);
    }

    function testFuzz_PartialPayoutLifecycle(
        uint256 amount,
        uint256 minFloorBps,
        uint256 scoreBps,
        uint256 challengeWindowSec
    ) public {
        amount = bound(amount, escrow.MIN_MILESTONE_AMOUNT(), 10_000_000e6);
        minFloorBps = bound(minFloorBps, 5_000, 10_000);
        scoreBps = bound(scoreBps, minFloorBps, 10_000);
        challengeWindowSec = bound(challengeWindowSec, 1 days, 7 days);

        usdc.mint(client, amount);
        vm.startPrank(client);
        usdc.approve(address(escrow), amount);
        uint256 id = escrow.createAndFundMilestone(
            developer,
            amount,
            minFloorBps,
            challengeWindowSec,
            block.timestamp + 30 days,
            SPEC_HASH,
            PUBLIC_HASH,
            HIDDEN_HASH
        );
        vm.stopPrank();

        bytes memory sig = _signReceipt(id, scoreBps, 1);
        escrow.submitVerificationReceipt(id, COMMIT_HASH, scoreBps, 1, sig);

        vm.warp(block.timestamp + challengeWindowSec);
        escrow.finalizePayout(id);

        uint256 totalDistributed =
            usdc.balanceOf(developer) + usdc.balanceOf(treasury) + usdc.balanceOf(client);
        assertEq(totalDistributed, amount);
        assertEq(usdc.balanceOf(address(escrow)), 0);
    }

    function testFuzz_ArbitrationResolutionConservation(uint256 amount, uint256 devBps) public {
        amount = bound(amount, escrow.MIN_MILESTONE_AMOUNT(), 10_000_000e6);
        devBps = bound(devBps, 0, 10_000);
        uint256 clientBps = 10_000 - devBps;

        uint256 dep = escrow.calculateArbitrationDeposit(amount);
        assertGe(dep, escrow.MIN_ARB_DEPOSIT());
        assertLe(dep, escrow.MAX_ARB_DEPOSIT());

        usdc.mint(client, amount + dep);
        usdc.mint(developer, dep);

        vm.startPrank(client);
        usdc.approve(address(escrow), amount + dep);
        uint256 id = escrow.createAndFundMilestone(
            developer, amount, 7_000, 1 days, block.timestamp + 14 days, SPEC_HASH, PUBLIC_HASH, HIDDEN_HASH
        );
        vm.stopPrank();

        escrow.submitVerificationReceipt(id, COMMIT_HASH, 8_000, 1, _signReceipt(id, 8_000, 1));

        vm.prank(client);
        escrow.raiseChallenge(id);

        vm.prank(client);
        escrow.escalateToArbitration(id);

        vm.startPrank(developer);
        usdc.approve(address(escrow), dep);
        escrow.matchArbitrationDeposit(id);
        vm.stopPrank();

        vm.prank(arbiter1);
        escrow.submitArbiterRuling(id, devBps, clientBps, RULING_HASH);
        vm.prank(arbiter2);
        escrow.submitArbiterRuling(id, devBps, clientBps, RULING_HASH);

        uint256 totalSystemOut = usdc.balanceOf(client) +
            usdc.balanceOf(developer) +
            usdc.balanceOf(treasury) +
            usdc.balanceOf(arbiter1) +
            usdc.balanceOf(arbiter2);

        assertEq(totalSystemOut, amount + (2 * dep));
        assertEq(usdc.balanceOf(address(escrow)), 0);
    }

    function testFuzz_ArbitrationDefaultWinConservation(uint256 amount, bool devFirst) public {
        amount = bound(amount, escrow.MIN_MILESTONE_AMOUNT(), 10_000_000e6);
        uint256 dep = escrow.calculateArbitrationDeposit(amount);

        usdc.mint(client, amount + dep);
        usdc.mint(developer, dep);

        vm.prank(client);
        usdc.approve(address(escrow), amount + dep);
        vm.prank(developer);
        usdc.approve(address(escrow), dep);

        vm.prank(client);
        uint256 id = escrow.createAndFundMilestone(
            developer, amount, 7_000, 1 days, block.timestamp + 14 days, SPEC_HASH, PUBLIC_HASH, HIDDEN_HASH
        );

        escrow.submitVerificationReceipt(id, COMMIT_HASH, 8_000, 1, _signReceipt(id, 8_000, 1));
        vm.prank(client);
        escrow.raiseChallenge(id);

        vm.prank(devFirst ? developer : client);
        escrow.escalateToArbitration(id);

        vm.warp(block.timestamp + 48 hours + 1);
        escrow.claimArbitrationDefaultWin(id);

        uint256 expectedIn = amount + dep + (devFirst ? 0 : dep) + (devFirst ? dep : 0);
        assertEq(
            usdc.balanceOf(client) + usdc.balanceOf(developer) + usdc.balanceOf(treasury),
            expectedIn
        );
        assertEq(usdc.balanceOf(address(escrow)), 0);
    }
}
