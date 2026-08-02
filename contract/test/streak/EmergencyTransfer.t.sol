// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {StreakTestBase} from "./StreakTestBase.sol";
import {StreakAndQuiz} from "../../src/legacy/StreakAndQuiz.sol";

/// @notice Tests for useEmergencyTransfer() — the out-of-window player-transfer
///         purchase the fantasy app spends. Covers each path separately:
///         voucher spend, cUSD payment, the 2-per-gameweek cap, and gameweek
///         reset.
contract EmergencyTransferTest is StreakTestBase {
    /// @dev Earn 2 vouchers via a 30-day streak (used by voucher-path tests).
    function _earnTwoVouchers(address user) internal {
        _consecutive(user, BASE_DAY, 30);
        assertEq(_vouchers(user), 2);
    }

    // ------------------------------------------------------------------
    // Voucher path
    // ------------------------------------------------------------------

    function test_SpendsVoucher_WhenAvailable() public {
        _earnTwoVouchers(alice);
        uint256 treasuryBefore = cusd.balanceOf(treasury);

        vm.expectEmit(true, true, true, true);
        emit EmergencyTransferUsed(alice, true);
        vm.prank(alice);
        streak.useEmergencyTransfer();

        assertEq(_vouchers(alice), 1, "one voucher spent");
        assertEq(streak.emergencyUsedThisGameweek(alice), 1);
        assertEq(cusd.balanceOf(treasury), treasuryBefore, "no cUSD charged");
    }

    // ------------------------------------------------------------------
    // Payment path
    // ------------------------------------------------------------------

    function test_ChargesCusd_WhenNoVoucher() public {
        // No streak vouchers earned; user pays in cUSD instead.
        _fund(alice, EMERGENCY_PRICE);
        uint256 treasuryBefore = cusd.balanceOf(treasury);

        vm.expectEmit(true, true, true, true);
        emit EmergencyTransferUsed(alice, false);
        vm.prank(alice);
        streak.useEmergencyTransfer();

        assertEq(_vouchers(alice), 0);
        assertEq(streak.emergencyUsedThisGameweek(alice), 1);
        assertEq(
            cusd.balanceOf(treasury) - treasuryBefore,
            EMERGENCY_PRICE,
            "cUSD paid to treasury"
        );
    }

    function test_PaymentReverts_WhenNotFunded() public {
        // No voucher and no cUSD balance/approval -> SafeERC20 pull fails.
        vm.prank(alice);
        vm.expectRevert();
        streak.useEmergencyTransfer();
    }

    // ------------------------------------------------------------------
    // 2-per-gameweek cap
    // ------------------------------------------------------------------

    function test_ThirdUseInSameGameweek_Reverts() public {
        _fund(alice, EMERGENCY_PRICE * 2);

        vm.prank(alice);
        streak.useEmergencyTransfer();
        vm.prank(alice);
        streak.useEmergencyTransfer();
        assertEq(streak.emergencyUsedThisGameweek(alice), 2);

        vm.prank(alice);
        vm.expectRevert(StreakAndQuiz.EmergencyLimitReached.selector);
        streak.useEmergencyTransfer();
    }

    function test_CapIsPerUser() public {
        // Alice hitting her cap does not affect Bob's allowance.
        _fund(alice, EMERGENCY_PRICE * 2);
        _fund(bob, EMERGENCY_PRICE);

        vm.prank(alice);
        streak.useEmergencyTransfer();
        vm.prank(alice);
        streak.useEmergencyTransfer();

        vm.prank(bob);
        streak.useEmergencyTransfer();
        assertEq(streak.emergencyUsedThisGameweek(bob), 1);
    }

    // ------------------------------------------------------------------
    // Gameweek reset
    // ------------------------------------------------------------------

    function test_AdvanceGameweek_ResetsAllowance() public {
        _fund(alice, EMERGENCY_PRICE * 3);

        vm.prank(alice);
        streak.useEmergencyTransfer();
        vm.prank(alice);
        streak.useEmergencyTransfer();
        assertEq(streak.emergencyUsedThisGameweek(alice), 2);

        // Owner rolls the gameweek -> allowance resets.
        streak.advanceGameweek();
        assertEq(streak.currentGameweek(), 2);
        assertEq(streak.emergencyUsedThisGameweek(alice), 0);

        // A use in the new gameweek succeeds again.
        vm.prank(alice);
        streak.useEmergencyTransfer();
        assertEq(streak.emergencyUsedThisGameweek(alice), 1);
    }
}
