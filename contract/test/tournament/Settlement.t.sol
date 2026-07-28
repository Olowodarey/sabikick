// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {TournamentTestBase} from "./TournamentTestBase.sol";
import {TournamentPool} from "../../src/TournamentPool.sol";

/// @notice Finalization (rake + root) and claiming (pull-payment).
contract SettlementTest is TournamentTestBase {
    /// @dev A finalized 2-entrant paid pool. entryTotal 20, rake 1.6, prize 18.4.
    ///      Winners: index0 alice 12e18, index1 bob 6.4e18 (sums to prize).
    function _finalizedPaidPool()
        internal
        returns (uint256 id, bytes32[] memory leaves)
    {
        id = _createPaidPool();
        _enter(id, alice);
        _enter(id, bob);
        _passLock();

        leaves = new bytes32[](2);
        leaves[0] = _leaf(0, alice, 12e18);
        leaves[1] = _leaf(1, bob, 6.4e18);
        (bytes32 root, ) = _rootAndProof(leaves, 0);

        vm.prank(oracle);
        pool.finalize(id, root);
    }

    // ------------------------------------------------------------------
    // finalize
    // ------------------------------------------------------------------

    function test_Finalize_TakesRakeAndSetsPrizePool() public {
        uint256 id = _createPaidPool();
        _enter(id, alice);
        _enter(id, bob);
        _passLock();

        (bytes32 root, ) = _rootAndProof(_twoLeaves(id), 0);

        uint256 expectedRake = (uint256(20e18) * RAKE_BPS) / 10_000; // 1.6e18
        uint256 expectedPrize = 20e18 - expectedRake; // 18.4e18

        vm.expectEmit(true, false, false, true);
        emit PoolFinalized(id, root, expectedPrize, expectedRake);
        vm.prank(oracle);
        pool.finalize(id, root);

        assertEq(cusd.balanceOf(treasury), expectedRake, "rake to treasury");
        TournamentPool.Pool memory p = pool.getPool(id);
        assertEq(p.prizePool, expectedPrize);
        assertEq(uint8(p.status), uint8(TournamentPool.PoolStatus.Finalized));
    }

    function test_Finalize_SponsorMoneyIsNotRaked() public {
        uint256 id = _createPaidPool();
        _enter(id, alice); // entryTotal 10
        vm.prank(sponsor);
        pool.fundPool(id, 5e18); // sponsor 5, never raked
        _passLock();

        uint256 expectedRake = (uint256(10e18) * RAKE_BPS) / 10_000; // 0.8e18 (on entry only)
        uint256 expectedPrize = 10e18 - expectedRake + 5e18; // 14.2e18

        vm.prank(oracle);
        pool.finalize(id, keccak256("root"));

        assertEq(cusd.balanceOf(treasury), expectedRake);
        assertEq(pool.getPool(id).prizePool, expectedPrize);
    }

    function test_Finalize_FreePoolTakesNoRake() public {
        uint256 id = _createFreePool();
        vm.prank(sponsor);
        pool.fundPool(id, 30e18);
        _passLock();

        vm.prank(oracle);
        pool.finalize(id, keccak256("root"));

        assertEq(cusd.balanceOf(treasury), 0);
        assertEq(pool.getPool(id).prizePool, 30e18);
    }

    function test_Finalize_OnlyOracle() public {
        uint256 id = _createPaidPool();
        _passLock();
        vm.expectRevert(TournamentPool.NotOracle.selector);
        pool.finalize(id, keccak256("root"));
    }

    function test_Finalize_RevertsBeforeLock() public {
        uint256 id = _createPaidPool();
        vm.prank(oracle);
        vm.expectRevert(TournamentPool.PoolNotLocked.selector);
        pool.finalize(id, keccak256("root"));
    }

    function test_Finalize_RevertsOnZeroRoot() public {
        uint256 id = _createPaidPool();
        _passLock();
        vm.prank(oracle);
        vm.expectRevert(TournamentPool.InvalidRoot.selector);
        pool.finalize(id, bytes32(0));
    }

    function test_Finalize_RevertsIfAlreadyFinalized() public {
        (uint256 id, ) = _finalizedPaidPool();
        _passLock();
        vm.prank(oracle);
        vm.expectRevert(TournamentPool.PoolNotOpen.selector);
        pool.finalize(id, keccak256("root2"));
    }

    // ------------------------------------------------------------------
    // claim
    // ------------------------------------------------------------------

    function test_Claim_PaysWinnerAndPreventsDoubleClaim() public {
        (uint256 id, bytes32[] memory leaves) = _finalizedPaidPool();
        (, bytes32[] memory proof0) = _rootAndProof(leaves, 0);

        uint256 before = cusd.balanceOf(alice);
        vm.expectEmit(true, true, false, true);
        emit Claimed(id, 0, alice, 12e18);
        pool.claim(id, 0, alice, 12e18, proof0);

        assertEq(cusd.balanceOf(alice) - before, 12e18);
        assertTrue(pool.isClaimed(id, 0));

        vm.expectRevert(TournamentPool.AlreadyClaimed.selector);
        pool.claim(id, 0, alice, 12e18, proof0);
    }

    function test_Claim_BothWinnersDrainExactlyThePrizePool() public {
        (uint256 id, bytes32[] memory leaves) = _finalizedPaidPool();
        (, bytes32[] memory p0) = _rootAndProof(leaves, 0);
        (, bytes32[] memory p1) = _rootAndProof(leaves, 1);

        pool.claim(id, 0, alice, 12e18, p0);
        pool.claim(id, 1, bob, 6.4e18, p1);

        TournamentPool.Pool memory p = pool.getPool(id);
        assertEq(p.claimedTotal, p.prizePool, "fully paid out");
        // Only the rake remains unaccounted-for and it already left the contract.
        assertEq(cusd.balanceOf(address(pool)), 0);
    }

    function test_Claim_RevertsOnWrongAmount() public {
        (uint256 id, bytes32[] memory leaves) = _finalizedPaidPool();
        (, bytes32[] memory proof0) = _rootAndProof(leaves, 0);
        vm.expectRevert(TournamentPool.InvalidProof.selector);
        pool.claim(id, 0, alice, 12e18 + 1, proof0); // amount not in the leaf
    }

    function test_Claim_RevertsWhenNotFinalized() public {
        uint256 id = _createPaidPool();
        _enter(id, alice);
        bytes32[] memory empty = new bytes32[](0);
        vm.expectRevert(TournamentPool.NotFinalized.selector);
        pool.claim(id, 0, alice, 1, empty);
    }

    /// @dev A malformed root that promises more than the prize pool can never
    ///      pay out beyond it — the second over-claim reverts, protecting funds.
    function test_Claim_CannotExceedPrizePool() public {
        uint256 id = _createPaidPool();
        _enter(id, alice);
        _enter(id, bob); // entryTotal 20, prize 18.4e18
        _passLock();

        // Bad root: two leaves of 12e18 each = 24e18 > 18.4e18 prize.
        bytes32[] memory leaves = new bytes32[](2);
        leaves[0] = _leaf(0, alice, 12e18);
        leaves[1] = _leaf(1, bob, 12e18);
        (bytes32 root, ) = _rootAndProof(leaves, 0);
        vm.prank(oracle);
        pool.finalize(id, root);

        (, bytes32[] memory p0) = _rootAndProof(leaves, 0);
        (, bytes32[] memory p1) = _rootAndProof(leaves, 1);
        pool.claim(id, 0, alice, 12e18, p0); // ok, claimed 12 of 18.4
        vm.expectRevert(TournamentPool.ExceedsPrizePool.selector);
        pool.claim(id, 1, bob, 12e18, p1); // would push to 24 > 18.4
    }

    // ------------------------------------------------------------------
    // fuzz: rake math holds for any fee / rake / entrant count
    // ------------------------------------------------------------------

    function testFuzz_RakeMath(
        uint256 fee,
        uint16 rakeBps,
        uint8 entrants
    ) public {
        fee = bound(fee, 1e6, 1_000e18);
        rakeBps = uint16(bound(rakeBps, 0, 1_000));
        uint256 n = bound(entrants, 1, 20);

        uint256 id = pool.createPool(
            fee,
            uint64(block.timestamp + LOCK_DELAY),
            rakeBps
        );
        for (uint256 i = 0; i < n; i++) {
            address who = address(uint160(0xC0FFEE + i));
            _fund(who, fee);
            vm.prank(who);
            pool.enter(id, bytes32(0));
        }
        _passLock();

        uint256 entryTotal = fee * n;
        uint256 expectedRake = (entryTotal * rakeBps) / 10_000;

        vm.prank(oracle);
        pool.finalize(id, keccak256("root"));

        assertEq(cusd.balanceOf(treasury), expectedRake);
        assertEq(pool.getPool(id).prizePool, entryTotal - expectedRake);
    }

    // ------------------------------------------------------------------

    function _twoLeaves(uint256 /*id*/) private view returns (bytes32[] memory leaves) {
        leaves = new bytes32[](2);
        leaves[0] = _leaf(0, alice, 12e18);
        leaves[1] = _leaf(1, bob, 6.4e18);
    }
}
