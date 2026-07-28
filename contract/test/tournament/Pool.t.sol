// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {TournamentTestBase} from "./TournamentTestBase.sol";
import {TournamentPool} from "../../src/TournamentPool.sol";
import {OwnableUpgradeable} from "@openzeppelin/contracts-upgradeable/access/OwnableUpgradeable.sol";

/// @notice Pool creation, entering, and sponsor funding.
contract PoolTest is TournamentTestBase {
    function test_CreatePool_SetsFieldsAndIncrementsId() public {
        vm.expectEmit(true, false, false, true);
        emit PoolCreated(1, ENTRY_FEE, uint64(block.timestamp + LOCK_DELAY), RAKE_BPS);
        uint256 id = _createPaidPool();

        assertEq(id, 1);
        assertEq(pool.poolCount(), 1);
        TournamentPool.Pool memory p = pool.getPool(id);
        assertEq(p.entryFee, ENTRY_FEE);
        assertEq(p.rakeBps, RAKE_BPS);
        assertEq(uint8(p.status), uint8(TournamentPool.PoolStatus.Open));
    }

    function test_CreatePool_OnlyOwner() public {
        vm.prank(alice);
        vm.expectRevert(
            abi.encodeWithSelector(
                OwnableUpgradeable.OwnableUnauthorizedAccount.selector,
                alice
            )
        );
        _createPaidPool();
    }

    function test_CreatePool_RevertsOnPastLockTime() public {
        vm.expectRevert(TournamentPool.InvalidLockTime.selector);
        pool.createPool(ENTRY_FEE, uint64(block.timestamp), RAKE_BPS);
    }

    function test_CreatePool_RevertsWhenRakeTooHigh() public {
        vm.expectRevert(TournamentPool.RakeTooHigh.selector);
        pool.createPool(ENTRY_FEE, uint64(block.timestamp + 1), 1_001);
    }

    function test_CreatePool_RevertsFreePoolWithRake() public {
        vm.expectRevert(TournamentPool.FreePoolNoRake.selector);
        pool.createPool(0, uint64(block.timestamp + 1), 1);
    }

    // ------------------------------------------------------------------
    // enter
    // ------------------------------------------------------------------

    function test_Enter_TransfersFeeAndRecords() public {
        uint256 id = _createPaidPool();

        vm.expectEmit(true, true, false, true);
        emit Entered(id, alice, ENTRY_FEE, keccak256(abi.encodePacked("squad", alice)));
        _enter(id, alice);

        assertEq(cusd.balanceOf(address(pool)), ENTRY_FEE);
        assertEq(pool.entryPaid(id, alice), ENTRY_FEE);
        TournamentPool.Pool memory p = pool.getPool(id);
        assertEq(p.entryTotal, ENTRY_FEE);
        assertEq(p.entrantCount, 1);
    }

    function test_Enter_RevertsOnSecondEntry() public {
        uint256 id = _createPaidPool();
        _enter(id, alice);
        vm.prank(alice);
        vm.expectRevert(TournamentPool.AlreadyEntered.selector);
        pool.enter(id, bytes32(0));
    }

    function test_Enter_RevertsAfterLock() public {
        uint256 id = _createPaidPool();
        _passLock();
        vm.prank(alice);
        vm.expectRevert(TournamentPool.EntriesClosed.selector);
        pool.enter(id, bytes32(0));
    }

    function test_Enter_RevertsOnFreePool() public {
        uint256 id = _createFreePool();
        vm.prank(alice);
        vm.expectRevert(TournamentPool.NotPaidPool.selector);
        pool.enter(id, bytes32(0));
    }

    function test_Enter_RevertsOnUnknownPool() public {
        vm.prank(alice);
        vm.expectRevert(TournamentPool.PoolNotFound.selector);
        pool.enter(99, bytes32(0));
    }

    // ------------------------------------------------------------------
    // fundPool
    // ------------------------------------------------------------------

    function test_FundPool_AddsSponsorTotal() public {
        uint256 id = _createPaidPool();

        vm.expectEmit(true, true, false, true);
        emit PoolFunded(id, sponsor, 5e18);
        vm.prank(sponsor);
        pool.fundPool(id, 5e18);

        assertEq(pool.sponsorPaid(id, sponsor), 5e18);
        assertEq(pool.getPool(id).sponsorTotal, 5e18);
        assertEq(cusd.balanceOf(address(pool)), 5e18);
    }

    function test_FundPool_WorksOnFreePool() public {
        uint256 id = _createFreePool();
        vm.prank(sponsor);
        pool.fundPool(id, 7e18);
        assertEq(pool.getPool(id).sponsorTotal, 7e18);
    }

    function test_FundPool_RevertsOnZeroAmount() public {
        uint256 id = _createPaidPool();
        vm.prank(sponsor);
        vm.expectRevert(TournamentPool.ZeroAmount.selector);
        pool.fundPool(id, 0);
    }

    // ------------------------------------------------------------------
    // admin access control
    // ------------------------------------------------------------------

    function test_SetOracle_OnlyOwnerAndNonZero() public {
        vm.prank(alice);
        vm.expectRevert(
            abi.encodeWithSelector(
                OwnableUpgradeable.OwnableUnauthorizedAccount.selector,
                alice
            )
        );
        pool.setOracle(bob);

        vm.expectRevert(TournamentPool.ZeroAddress.selector);
        pool.setOracle(address(0));

        pool.setOracle(bob);
        assertEq(pool.oracle(), bob);
    }

    function test_SetTreasury_OnlyOwner() public {
        pool.setTreasury(bob);
        assertEq(pool.treasury(), bob);
    }
}
