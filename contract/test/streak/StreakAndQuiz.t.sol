// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test} from "forge-std/Test.sol";
import {Upgrades} from "openzeppelin-foundry-upgrades/Upgrades.sol";
import {UUPSUpgradeable} from "@openzeppelin/contracts-upgradeable/proxy/utils/UUPSUpgradeable.sol";
import {OwnableUpgradeable} from "@openzeppelin/contracts-upgradeable/access/OwnableUpgradeable.sol";
import {ERC1967Proxy} from "@openzeppelin/contracts/proxy/ERC1967/ERC1967Proxy.sol";

import {StreakAndQuiz} from "../../src/StreakAndQuiz.sol";
import {MockERC20} from "../mocks/MockERC20.sol";
import {StreakAndQuizV2} from "../mocks/StreakAndQuizV2.sol";

contract StreakAndQuizTest is Test {
    // Mirror of the contract events for vm.expectEmit.
    event DailyCheckIn(address indexed user, uint256 newStreak, uint256 day);
    event MilestoneReached(address indexed user, uint256 milestone);
    event VouchersGranted(address indexed user, uint256 amount);
    event StreakRecovered(address indexed user, uint256 daysRestored);
    event EmergencyTransferUsed(address indexed user, bool paidWithVoucher);

    StreakAndQuiz internal streak;
    MockERC20 internal cusd;

    address internal owner = address(this);
    address internal treasury = makeAddr("treasury");
    address internal alice = makeAddr("alice");
    address internal bob = makeAddr("bob");
    address internal relayer = makeAddr("relayer");

    uint256 internal constant EMERGENCY_PRICE = 0.4e18;
    uint256 internal constant PENALTY_FEE = 1e18;
    uint256 internal constant RECOVERY_WINDOW = 3; // days
    uint256 internal constant BASE_DAY = 19_000; // ~2022, non-zero day index

    bytes32 internal constant COMMIT = keccak256("answers");

    function setUp() public {
        cusd = new MockERC20();

        address proxy = Upgrades.deployUUPSProxy(
            "StreakAndQuiz.sol",
            abi.encodeCall(
                StreakAndQuiz.initialize,
                (
                    owner,
                    address(cusd),
                    treasury,
                    EMERGENCY_PRICE,
                    PENALTY_FEE,
                    RECOVERY_WINDOW
                )
            )
        );
        streak = StreakAndQuiz(proxy);

        // Start the clock on a real, non-zero day.
        vm.warp(_dayTs(BASE_DAY));
    }

    // ------------------------------------------------------------------
    // Helpers
    // ------------------------------------------------------------------

    /// @dev Midday of a given day-index, to avoid day-boundary ambiguity.
    function _dayTs(uint256 day) internal pure returns (uint256) {
        return day * 1 days + 12 hours;
    }

    /// @dev `count` consecutive daily check-ins for `user`, starting at `fromDay`.
    ///      A gap before `fromDay` resets any prior streak, so the resulting
    ///      streak length equals `count`.
    function _consecutive(
        address user,
        uint256 fromDay,
        uint256 count
    ) internal {
        for (uint256 i = 0; i < count; i++) {
            vm.warp(_dayTs(fromDay + i));
            vm.prank(user);
            streak.submitDailyQuiz(COMMIT);
        }
    }

    function _fund(address user, uint256 amount) internal {
        cusd.mint(user, amount);
        vm.prank(user);
        cusd.approve(address(streak), type(uint256).max);
    }

    function _streak(address user) internal view returns (uint256 s) {
        (s, , , , , , ) = streak.users(user);
    }

    function _vouchers(address user) internal view returns (uint256 v) {
        (, , , v, , , ) = streak.users(user);
    }

    function _longest(address user) internal view returns (uint256 l) {
        (, , l, , , , ) = streak.users(user);
    }

    function _forfeited(address user) internal view returns (uint256 f) {
        (, , , , , f, ) = streak.users(user);
    }

    function _shields(address user) internal view returns (uint256 sh) {
        (, , , , sh, , ) = streak.users(user);
    }

    // ------------------------------------------------------------------
    // Init / deploy
    // ------------------------------------------------------------------

    function test_InitializesCorrectly() public view {
        assertEq(streak.owner(), owner);
        assertEq(address(streak.cusd()), address(cusd));
        assertEq(streak.treasury(), treasury);
        assertEq(streak.emergencyTransferPrice(), EMERGENCY_PRICE);
        assertEq(streak.penaltyFee(), PENALTY_FEE);
        assertEq(streak.recoveryWindow(), RECOVERY_WINDOW);
        assertEq(streak.currentGameweek(), 1);
    }

    function test_Initialize_RevertsOnZeroAddress() public {
        // The implementation disables initializers in its constructor, so the
        // validation runs when initializing through a proxy.
        StreakAndQuiz impl = new StreakAndQuiz();
        bytes memory initData = abi.encodeCall(
            StreakAndQuiz.initialize,
            (owner, address(0), treasury, 0, 0, 0)
        );
        vm.expectRevert(StreakAndQuiz.ZeroAddress.selector);
        new ERC1967Proxy(address(impl), initData);
    }

    function test_CannotReinitialize() public {
        vm.expectRevert();
        streak.initialize(owner, address(cusd), treasury, 0, 0, 0);
    }

    // ------------------------------------------------------------------
    // Daily check-in / streaks
    // ------------------------------------------------------------------

    function test_FirstCheckIn_SetsStreakOne() public {
        vm.expectEmit(true, true, true, true);
        emit DailyCheckIn(alice, 1, BASE_DAY);

        vm.prank(alice);
        streak.submitDailyQuiz(COMMIT);

        assertEq(_streak(alice), 1);
        assertEq(_longest(alice), 1);
        assertEq(streak.dailyCommitment(alice, BASE_DAY), COMMIT);
    }

    function test_ConsecutiveDays_Increment() public {
        _consecutive(alice, BASE_DAY, 5);
        assertEq(_streak(alice), 5);
        assertEq(_longest(alice), 5);
    }

    function test_SameDaySecondCheckIn_Reverts() public {
        vm.prank(alice);
        streak.submitDailyQuiz(COMMIT);

        vm.prank(alice);
        vm.expectRevert(StreakAndQuiz.AlreadyCheckedInToday.selector);
        streak.submitDailyQuiz(COMMIT);
    }

    function test_MissedDay_ResetsAndRecordsForfeitCappedAt10() public {
        // Build a 12-day streak, then miss a day.
        _consecutive(alice, BASE_DAY, 12);
        assertEq(_streak(alice), 12);

        // Skip day BASE_DAY+12; check in on BASE_DAY+13.
        vm.warp(_dayTs(BASE_DAY + 13));
        vm.prank(alice);
        streak.submitDailyQuiz(COMMIT);

        assertEq(_streak(alice), 1, "streak resets to 1");
        assertEq(_forfeited(alice), 10, "recoverable capped at 10");
        assertEq(_longest(alice), 12, "longest preserved");
    }

    // ------------------------------------------------------------------
    // Milestones
    // ------------------------------------------------------------------

    function test_Milestone7_EmitsFreeEntry() public {
        _consecutive(alice, BASE_DAY, 6); // streak == 6

        vm.warp(_dayTs(BASE_DAY + 6));
        vm.expectEmit(true, true, true, true);
        emit MilestoneReached(alice, 7);
        vm.prank(alice);
        streak.submitDailyQuiz(COMMIT);

        assertEq(_streak(alice), 7);
    }

    function test_Milestone14_GrantsShield() public {
        _consecutive(alice, BASE_DAY, 13); // streak == 13

        vm.warp(_dayTs(BASE_DAY + 13));
        vm.expectEmit(true, true, true, true);
        emit MilestoneReached(alice, 14);
        vm.prank(alice);
        streak.submitDailyQuiz(COMMIT);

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
        streak.submitDailyQuiz(COMMIT);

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

    // ------------------------------------------------------------------
    // Emergency transfer
    // ------------------------------------------------------------------

    function test_EmergencyTransfer_VoucherPaymentCapAndReset() public {
        // Earn 2 vouchers via a 30-day streak.
        _consecutive(alice, BASE_DAY, 30);
        assertEq(_vouchers(alice), 2);

        // Use #1 — spends a voucher.
        vm.expectEmit(true, true, true, true);
        emit EmergencyTransferUsed(alice, true);
        vm.prank(alice);
        streak.useEmergencyTransfer();
        assertEq(_vouchers(alice), 1);

        // Use #2 — spends the last voucher. This reaches the 2/gameweek cap.
        vm.prank(alice);
        streak.useEmergencyTransfer();
        assertEq(_vouchers(alice), 0);
        assertEq(streak.emergencyUsedThisGameweek(alice), 2);

        // Use #3 in the same gameweek reverts.
        vm.prank(alice);
        vm.expectRevert(StreakAndQuiz.EmergencyLimitReached.selector);
        streak.useEmergencyTransfer();

        // Advancing the gameweek resets the allowance.
        streak.advanceGameweek();
        assertEq(streak.currentGameweek(), 2);
        assertEq(streak.emergencyUsedThisGameweek(alice), 0);

        // No vouchers left -> requires cUSD payment to treasury.
        _fund(alice, EMERGENCY_PRICE);
        uint256 treasuryBefore = cusd.balanceOf(treasury);

        vm.expectEmit(true, true, true, true);
        emit EmergencyTransferUsed(alice, false);
        vm.prank(alice);
        streak.useEmergencyTransfer();

        assertEq(cusd.balanceOf(treasury) - treasuryBefore, EMERGENCY_PRICE);
    }

    // ------------------------------------------------------------------
    // Streak recovery
    // ------------------------------------------------------------------

    function test_RecoverStreak_RestoresAndChargesFee() public {
        _consecutive(alice, BASE_DAY, 5); // streak 5

        // Miss a day -> reset, forfeited = 5.
        vm.warp(_dayTs(BASE_DAY + 6));
        vm.prank(alice);
        streak.submitDailyQuiz(COMMIT);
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

    function test_RecoverStreak_CapsRestoreAt10() public {
        _consecutive(alice, BASE_DAY, 15); // streak 15

        vm.warp(_dayTs(BASE_DAY + 16)); // miss one day
        vm.prank(alice);
        streak.submitDailyQuiz(COMMIT);
        assertEq(_forfeited(alice), 10);

        _fund(alice, PENALTY_FEE);
        vm.prank(alice);
        streak.recoverStreak();
        assertEq(_streak(alice), 11, "1 + capped 10");
    }

    function test_RecoverStreak_RevertsWhenNothingToRecover() public {
        _fund(alice, PENALTY_FEE);
        vm.prank(alice);
        vm.expectRevert(StreakAndQuiz.NothingToRecover.selector);
        streak.recoverStreak();
    }

    function test_RecoverStreak_RevertsOnStaleLapse() public {
        _consecutive(alice, BASE_DAY, 5);

        // Miss a day -> lapse recorded on day BASE_DAY+6.
        vm.warp(_dayTs(BASE_DAY + 6));
        vm.prank(alice);
        streak.submitDailyQuiz(COMMIT);

        // Move beyond the recovery window (3 days).
        vm.warp(_dayTs(BASE_DAY + 6 + RECOVERY_WINDOW + 1));
        _fund(alice, PENALTY_FEE);
        vm.prank(alice);
        vm.expectRevert(StreakAndQuiz.RecoveryWindowExpired.selector);
        streak.recoverStreak();
    }

    // ------------------------------------------------------------------
    // Relayer
    // ------------------------------------------------------------------

    function test_Relayer_CanCheckInForUser() public {
        streak.setRelayer(relayer);

        vm.prank(relayer);
        streak.submitDailyQuizFor(alice, COMMIT);
        assertEq(_streak(alice), 1);
    }

    function test_Relayer_UnauthorizedReverts() public {
        vm.prank(bob);
        vm.expectRevert(StreakAndQuiz.NotAuthorizedRelayer.selector);
        streak.submitDailyQuizFor(alice, COMMIT);
    }

    // ------------------------------------------------------------------
    // Access control
    // ------------------------------------------------------------------

    function test_Setters_OnlyOwner() public {
        bytes memory err = abi.encodeWithSelector(
            OwnableUpgradeable.OwnableUnauthorizedAccount.selector,
            bob
        );

        vm.startPrank(bob);
        vm.expectRevert(err);
        streak.setTreasury(bob);
        vm.expectRevert(err);
        streak.setCusdToken(address(cusd));
        vm.expectRevert(err);
        streak.setEmergencyTransferPrice(1);
        vm.expectRevert(err);
        streak.setPenaltyFee(1);
        vm.expectRevert(err);
        streak.setRecoveryWindow(1);
        vm.expectRevert(err);
        streak.setRelayer(bob);
        vm.expectRevert(err);
        streak.advanceGameweek();
        vm.stopPrank();
    }

    function test_Setters_OwnerSucceeds() public {
        streak.setTreasury(bob);
        assertEq(streak.treasury(), bob);
        streak.setEmergencyTransferPrice(123);
        assertEq(streak.emergencyTransferPrice(), 123);
        streak.setPenaltyFee(456);
        assertEq(streak.penaltyFee(), 456);
        streak.setRecoveryWindow(9);
        assertEq(streak.recoveryWindow(), 9);
    }

    function test_Upgrade_OnlyOwner() public {
        StreakAndQuizV2 newImpl = new StreakAndQuizV2();
        vm.prank(bob);
        vm.expectRevert(
            abi.encodeWithSelector(
                OwnableUpgradeable.OwnableUnauthorizedAccount.selector,
                bob
            )
        );
        UUPSUpgradeable(address(streak)).upgradeToAndCall(
            address(newImpl),
            ""
        );
    }

    // ------------------------------------------------------------------
    // Upgrade safety (via the plugin) + state preservation
    // ------------------------------------------------------------------

    function test_UpgradePreservesState() public {
        // Build state: 30-day streak grants 2 vouchers.
        _consecutive(alice, BASE_DAY, 30);
        assertEq(_streak(alice), 30);
        assertEq(_vouchers(alice), 2);

        Upgrades.upgradeProxy(address(streak), "StreakAndQuizV2.sol", "");

        StreakAndQuizV2 upgraded = StreakAndQuizV2(address(streak));
        assertEq(upgraded.version(), "v2");
        // Existing storage survives the upgrade.
        assertEq(_streak(alice), 30);
        assertEq(_vouchers(alice), 2);
        assertEq(streak.owner(), owner);
    }

    // ------------------------------------------------------------------
    // Fuzz
    // ------------------------------------------------------------------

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
        streak.submitDailyQuiz(COMMIT);

        uint256 expected = streakLen > 10 ? 10 : streakLen;
        assertLe(_forfeited(alice), 10);
        assertEq(_forfeited(alice), expected);
        assertEq(_streak(alice), 1);
    }
}
