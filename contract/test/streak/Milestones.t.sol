// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {StreakTestBase} from "./StreakTestBase.sol";

/// @notice Tests for the auto streak milestones (day 7 / 14 / 30) and the
///         4-voucher hold cap.
contract MilestonesTest is StreakTestBase {
    function test_Milestone7_EmitsFreeEntry() public {
        _consecutive(alice, BASE_DAY, 6); // streak == 6

        vm.warp(_dayTs(BASE_DAY + 6));
        vm.expectEmit(true, true, true, true);
        emit MilestoneReached(alice, 7);
        vm.prank(alice);
        streak.submitDailyQuiz();

        assertEq(_streak(alice), 7);
    }

    function test_Milestone14_GrantsShield() public {
        _consecutive(alice, BASE_DAY, 13); // streak == 13

        vm.warp(_dayTs(BASE_DAY + 13));
        vm.expectEmit(true, true, true, true);
        emit MilestoneReached(alice, 14);
        vm.prank(alice);
        streak.submitDailyQuiz();

        assertEq(_streak(alice), 14);
        assertEq(_shields(alice), 1);
    }

    function test_Milestone30_Grants2Vouchers() public {
        _consecutive(alice, BASE_DAY, 29); // streak == 29

        vm.warp(_dayTs(BASE_DAY + 29));
        vm.expectEmit(true, true, true, true);
        emit MilestoneReached(alice, 30);
        vm.expectEmit(true, true, true, true);
        emit VouchersGranted(alice, 2);
        vm.prank(alice);
        streak.submitDailyQuiz();

        assertEq(_streak(alice), 30);
        assertEq(_vouchers(alice), 2);
    }

    function test_VoucherHoldCapIs4() public {
        // First 30-day run: 0 -> 2.
        _consecutive(alice, BASE_DAY, 30);
        assertEq(_vouchers(alice), 2);

        // Second run (after a gap): 2 -> 4.
        _consecutive(alice, BASE_DAY + 40, 30);
        assertEq(_vouchers(alice), 4);

        // Third run: stays capped at 4.
        _consecutive(alice, BASE_DAY + 80, 30);
        assertEq(_vouchers(alice), 4);
    }

    function test_VoucherGrant_EmitsActualDeltaWhenCapped() public {
        // Reach the 4-voucher cap via two 30-day runs.
        _consecutive(alice, BASE_DAY, 30);
        _consecutive(alice, BASE_DAY + 40, 30);
        assertEq(_vouchers(alice), 4);

        // Spend one emergency transfer (voucher path) -> 3 held.
        vm.prank(alice);
        streak.useEmergencyTransfer();
        assertEq(_vouchers(alice), 3);

        // Third 30-day run: 3 + 2 = 5 clipped to 4, so only 1 is actually added.
        // The event must report 1, not the nominal 2.
        _consecutive(alice, BASE_DAY + 80, 29); // streak 29
        vm.warp(_dayTs(BASE_DAY + 80 + 29)); // the 30th day
        vm.expectEmit(true, true, true, true);
        emit VouchersGranted(alice, 1);
        vm.prank(alice);
        streak.submitDailyQuiz();

        assertEq(_vouchers(alice), 4);
    }
}
