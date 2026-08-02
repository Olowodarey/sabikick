// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {StreakTestBase} from "./StreakTestBase.sol";
import {StreakAndQuiz} from "../../src/legacy/StreakAndQuiz.sol";

/// @notice Tests for the daily check-in path: submitDailyQuiz / submitDailyQuizFor
///         and the streak-counting logic in _checkIn.
contract CheckInTest is StreakTestBase {
    function test_FirstCheckIn_SetsStreakOne() public {
        vm.expectEmit(true, true, true, true);
        emit DailyCheckIn(alice, 1, BASE_DAY);

        vm.prank(alice);
        streak.submitDailyQuiz();

        assertEq(_streak(alice), 1);
        assertEq(_longest(alice), 1);
    }

    function test_ConsecutiveDays_Increment() public {
        _consecutive(alice, BASE_DAY, 5);
        assertEq(_streak(alice), 5);
        assertEq(_longest(alice), 5);
    }

    function test_SameDaySecondCheckIn_Reverts() public {
        vm.prank(alice);
        streak.submitDailyQuiz();

        vm.prank(alice);
        vm.expectRevert(StreakAndQuiz.AlreadyCheckedInToday.selector);
        streak.submitDailyQuiz();
    }

    function test_MissedDay_ResetsAndRecordsForfeitCappedAt10() public {
        // Build a 12-day streak, then miss a day.
        _consecutive(alice, BASE_DAY, 12);
        assertEq(_streak(alice), 12);

        // Skip day BASE_DAY+12; check in on BASE_DAY+13.
        vm.warp(_dayTs(BASE_DAY + 13));
        vm.prank(alice);
        streak.submitDailyQuiz();

        assertEq(_streak(alice), 1, "streak resets to 1");
        assertEq(_forfeited(alice), 10, "recoverable capped at 10");
        assertEq(_longest(alice), 12, "longest preserved");
    }

    // ------------------------------------------------------------------
    // Relayer (gasless check-in on behalf of a user)
    // ------------------------------------------------------------------

    function test_Relayer_CanCheckInForUser() public {
        streak.setRelayer(relayer);

        vm.prank(relayer);
        streak.submitDailyQuizFor(alice);
        assertEq(_streak(alice), 1);
    }

    function test_Relayer_UnauthorizedReverts() public {
        vm.prank(bob);
        vm.expectRevert(StreakAndQuiz.NotAuthorizedRelayer.selector);
        streak.submitDailyQuizFor(alice);
    }
}
