// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {TournamentTestBase} from "./TournamentTestBase.sol";
import {TournamentPool} from "../../src/TournamentPool.sol";
import {OwnableUpgradeable} from "@openzeppelin/contracts-upgradeable/access/OwnableUpgradeable.sol";

/// @notice Cancellation and full refunds of entries + sponsor deposits.
contract CancelRefundTest is TournamentTestBase {
    function test_Cancel_ThenEntrantAndSponsorRefundInFull() public {
        uint256 id = _createPaidPool();
        _enter(id, alice);
        vm.prank(sponsor);
        pool.fundPool(id, 5e18);

        uint256 aliceBefore = cusd.balanceOf(alice);
        uint256 sponsorBefore = cusd.balanceOf(sponsor);

        vm.expectEmit(true, false, false, false);
        emit PoolCancelled(id);
        pool.cancelPool(id);

        vm.prank(alice);
        pool.refund(id);
        vm.prank(sponsor);
        pool.refund(id);

        assertEq(cusd.balanceOf(alice), aliceBefore + ENTRY_FEE, "entry refunded");
        assertEq(cusd.balanceOf(sponsor), sponsorBefore + 5e18, "sponsor refunded");
        assertEq(cusd.balanceOf(address(pool)), 0, "contract emptied");
    }

    function test_Cancel_OnlyOwner() public {
        uint256 id = _createPaidPool();
        vm.prank(alice);
        vm.expectRevert(
            abi.encodeWithSelector(
                OwnableUpgradeable.OwnableUnauthorizedAccount.selector,
                alice
            )
        );
        pool.cancelPool(id);
    }

    function test_Cancel_RevertsAfterFinalize() public {
        uint256 id = _createPaidPool();
        _enter(id, alice);
        _passLock();
        vm.prank(oracle);
        pool.finalize(id, keccak256("root"));

        vm.expectRevert(TournamentPool.PoolNotOpen.selector);
        pool.cancelPool(id);
    }

    function test_Refund_RevertsWhenNotCancelled() public {
        uint256 id = _createPaidPool();
        _enter(id, alice);
        vm.prank(alice);
        vm.expectRevert(TournamentPool.NotCancelled.selector);
        pool.refund(id);
    }

    function test_Refund_RevertsOnDoubleRefund() public {
        uint256 id = _createPaidPool();
        _enter(id, alice);
        pool.cancelPool(id);

        vm.prank(alice);
        pool.refund(id);
        vm.prank(alice);
        vm.expectRevert(TournamentPool.NothingToRefund.selector);
        pool.refund(id);
    }

    function test_Refund_RevertsForNonParticipant() public {
        uint256 id = _createPaidPool();
        _enter(id, alice);
        pool.cancelPool(id);
        vm.prank(bob);
        vm.expectRevert(TournamentPool.NothingToRefund.selector);
        pool.refund(id);
    }
}
