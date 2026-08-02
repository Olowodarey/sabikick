// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {StreakTestBase} from "./StreakTestBase.sol";
import {StreakAndQuiz} from "../../src/legacy/StreakAndQuiz.sol";

/// @notice Tests for recoverStreak() — the fee-paid streak buy-back, the
///         per-lapse 10-day cap, and the rolling 30-day recovery budget.
contract RecoveryTest is StreakTestBase {
    function test_RestoresAndChargesFee() public {
        _consecutive(alice, BASE_DAY, 5); // streak 5

        // Miss a day -> reset, forfeited = 5.
        vm.warp(_dayTs(BASE_DAY + 6));
        vm.prank(alice);
        streak.submitDailyQuiz();
        assertEq(_streak(alice), 1);
        assertEq(_forfeited(alice), 5);

        _fund(alice, PENALTY_FEE);
        uint256 treasuryBefore = cusd.balanceOf(treasury);

        vm.expectEmit(true, true, true, true);
        emit StreakRecovered(alice, 5);
        vm.prank(alice);
        streak.recoverStreak();

        assertEq(_streak(alice), 6, "1 (fresh) + 5 restored");
        assertEq(_forfeited(alice), 0);
        assertEq(cusd.balanceOf(treasury) - treasuryBefore, PENALTY_FEE);
    }

    function test_CapsRestoreAt10() public {
        _consecutive(alice, BASE_DAY, 15); // streak 15

        vm.warp(_dayTs(BASE_DAY + 16)); // miss one day
        vm.prank(alice);
        streak.submitDailyQuiz();
        assertEq(_forfeited(alice), 10);

        _fund(alice, PENALTY_FEE);
        vm.prank(alice);
        streak.recoverStreak();
        assertEq(_streak(alice), 11, "1 + capped 10");
    }

    function test_RevertsWhenNothingToRecover() public {
        _fund(alice, PENALTY_FEE);
        vm.prank(alice);
        vm.expectRevert(StreakAndQuiz.NothingToRecover.selector);
        streak.recoverStreak();
    }

    function test_RevertsOnStaleLapse() public {
        _consecutive(alice, BASE_DAY, 5);

        // Miss a day -> lapse recorded on day BASE_DAY+6.
        vm.warp(_dayTs(BASE_DAY + 6));
        vm.prank(alice);
        streak.submitDailyQuiz();

        // Move beyond the recovery window (3 days).
        vm.warp(_dayTs(BASE_DAY + 6 + RECOVERY_WINDOW + 1));
        _fund(alice, PENALTY_FEE);
        vm.prank(alice);
        vm.expectRevert(StreakAndQuiz.RecoveryWindowExpired.selector);
        streak.recoverStreak();
    }

    function test_RollingCapPartialThenBlocks() public {
        _fund(alice, PENALTY_FEE * 5);

        // Lapse 1: 7-day streak, miss, recover all 7 (monthly budget -> 7 used).
        _consecutive(alice, BASE_DAY, 7);
        vm.warp(_dayTs(BASE_DAY + 8)); // skip BASE_DAY+7
        vm.prank(alice);
        streak.submitDailyQuiz();
        assertEq(_forfeited(alice), 7);

        vm.prank(alice);
        streak.recoverStreak();
        assertEq(streak.recoveryUsedInWindow(alice), 7);
        assertEq(_streak(alice), 8); // 1 fresh + 7

        // Lapse 2 within 30 days: streak 8 lost, forfeited capped at 10 -> 8,
        // but only 3 of the monthly budget remain, so recovery is partial.
        vm.warp(_dayTs(BASE_DAY + 10)); // skip BASE_DAY+9
        vm.prank(alice);
        streak.submitDailyQuiz();
        assertEq(_forfeited(alice), 8);

        vm.expectEmit(true, true, true, true);
        emit StreakRecovered(alice, 3); // only 3 left in the 30-day window
        vm.prank(alice);
        streak.recoverStreak();

        assertEq(streak.recoveryUsedInWindow(alice), 10);
        assertEq(streak.recoveryRemainingInWindow(alice), 0);
        assertEq(_streak(alice), 4, "1 fresh + 3 partial");
        assertEq(_forfeited(alice), 5, "8 forfeited - 3 granted");

        // Any further recovery this window is blocked, even with days forfeited.
        vm.prank(alice);
        vm.expectRevert(StreakAndQuiz.RecoveryMonthlyCapReached.selector);
        streak.recoverStreak();
    }

    function test_BudgetAgesOutAfter30Days() public {
        _fund(alice, PENALTY_FEE * 5);

        // Lapse 1: recover the full 10-day budget.
        _consecutive(alice, BASE_DAY, 10);
        vm.warp(_dayTs(BASE_DAY + 11)); // skip BASE_DAY+10
        vm.prank(alice);
        streak.submitDailyQuiz();
        vm.prank(alice);
        streak.recoverStreak();
        assertEq(streak.recoveryUsedInWindow(alice), 10);

        // Jump past the 30-day look-back, then incur a fresh lapse.
        vm.warp(_dayTs(BASE_DAY + 11 + 31));
        vm.prank(alice);
        streak.submitDailyQuiz(); // big gap -> miss, forfeited = min(11,10) = 10
        assertEq(_forfeited(alice), 10);

        // The earlier recovery has aged out, so the full budget is available.
        assertEq(streak.recoveryUsedInWindow(alice), 0);

        vm.expectEmit(true, true, true, true);
        emit StreakRecovered(alice, 10);
        vm.prank(alice);
        streak.recoverStreak();
        assertEq(_streak(alice), 11, "1 fresh + 10 restored");
    }

    /// @dev No matter how long the streak or how many days are skipped, the
    ///      recoverable amount is min(streakLen, 10) and never exceeds 10.
    function testFuzz_RecoverableCapNeverExceeds10(
        uint256 streakLen,
        uint256 skipDays
    ) public {
        streakLen = bound(streakLen, 1, 20);
        skipDays = bound(skipDays, 2, 60); // >= 2 guarantees a real gap

        _consecutive(alice, BASE_DAY, streakLen);
        assertEq(_streak(alice), streakLen);

        uint256 lastDay = BASE_DAY + streakLen - 1;
        vm.warp(_dayTs(lastDay + skipDays));
        vm.prank(alice);
        streak.submitDailyQuiz();

        uint256 expected = streakLen > 10 ? 10 : streakLen;
        assertLe(_forfeited(alice), 10);
        assertEq(_forfeited(alice), expected);
        assertEq(_streak(alice), 1);
    }
}
