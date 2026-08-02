// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test} from "forge-std/Test.sol";
import {Upgrades} from "openzeppelin-foundry-upgrades/Upgrades.sol";

import {StreakAndQuiz} from "../../src/legacy/StreakAndQuiz.sol";
import {MockERC20} from "../mocks/MockERC20.sol";

/// @notice Shared fixture for the StreakAndQuiz test suite: deploys the contract
///         behind a UUPS proxy and provides time/state helpers. Each concern
///         (check-in, milestones, emergency transfers, recovery, admin, upgrade)
///         lives in its own test contract that inherits this base.
abstract contract StreakTestBase is Test {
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

    function setUp() public virtual {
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
    // Time / action helpers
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
            streak.submitDailyQuiz();
        }
    }

    /// @dev Mint cUSD to `user` and approve the contract for the full balance.
    function _fund(address user, uint256 amount) internal {
        cusd.mint(user, amount);
        vm.prank(user);
        cusd.approve(address(streak), type(uint256).max);
    }

    // ------------------------------------------------------------------
    // UserData field accessors
    // ------------------------------------------------------------------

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
}
