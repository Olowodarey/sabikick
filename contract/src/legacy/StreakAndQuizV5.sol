// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {StreakAndQuizV4} from "./StreakAndQuizV4.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";

/// @title StreakAndQuizV5
/// @notice Adds season-scoped **Triple Captain** entitlements. Each season a
///         manager may hold at most **2** Triple Captain credits, obtained two
///         ways that share that one cap:
///           - FREE: claim one by completing a **30-day streak** (proven on-chain
///             via `users[].longestStreak`). One free claim per season.
///           - PAID: `buyTripleCaptain()` pays cUSD to the treasury for one.
///         Because both funnel through the same season-scoped counter capped at
///         2, nobody can ever hold more than two in a season, however they got
///         them. The off-chain app reads `tripleCaptainCredits(user)` as the
///         allowance and enforces how many times the chip may actually be played.
///
///         Seasons reset via `setTripleCaptainSeason(epoch)` (owner): bumping the
///         epoch makes every user's prior credits and free-claim flag stale, so
///         the allowance is fresh next season without touching per-user storage.
/// @dev    Upgrade of {StreakAndQuizV4}. Reads V1's `users` streak + `cusd`/
///         `treasury`; adds only Triple Captain state + entry points.
/// @custom:oz-upgrades-from StreakAndQuizV4
contract StreakAndQuizV5 is StreakAndQuizV4 {
    using SafeERC20 for IERC20;

    /// @notice Max Triple Captain credits a manager may hold in one season.
    uint256 public constant MAX_TRIPLE_CAPTAIN = 2;
    /// @notice Streak length that entitles a free Triple Captain claim.
    uint256 public constant TRIPLE_CAPTAIN_STREAK = 30;

    /// @notice cUSD price of one bought Triple Captain.
    uint256 public tripleCaptainPrice;
    /// @notice Current season epoch. Credits/flags below only count when their
    ///         stored epoch equals this. Owner bumps it to reset everyone.
    uint256 public tripleCaptainSeason;

    /// @dev Season an address's credit count belongs to.
    mapping(address user => uint256 season) private tcSeasonOf;
    /// @dev Raw credit count (valid only if tcSeasonOf[user] == season).
    mapping(address user => uint256 count) private tcCount;
    /// @dev Season in which the user claimed their free (streak) Triple Captain.
    mapping(address user => uint256 season) private tcFreeClaimedSeason;

    /// @dev Storage gap for future V5+ upgrades.
    uint256[45] private __gapV5;

    event TripleCaptainClaimed(address indexed user, uint256 total, uint256 season);
    event TripleCaptainPurchased(address indexed user, uint256 total, uint256 season);
    event TripleCaptainPriceUpdated(uint256 price);
    event TripleCaptainSeasonUpdated(uint256 season);

    error TripleCaptainAtCap();
    error StreakTooShort();
    error FreeTripleCaptainAlreadyClaimed();

    /// @notice One-time initializer for the V5 upgrade — sets the price and the
    ///         opening season epoch (forced to >= 1 so a zeroed flag never reads
    ///         as "claimed").
    /// @custom:oz-upgrades-validate-as-initializer
    /// @custom:oz-upgrades-unsafe-allow missing-initializer-call
    function initializeV5(
        uint256 tripleCaptainPrice_,
        uint256 tripleCaptainSeason_
    ) external reinitializer(5) {
        tripleCaptainPrice = tripleCaptainPrice_;
        tripleCaptainSeason = tripleCaptainSeason_ == 0 ? 1 : tripleCaptainSeason_;
        emit TripleCaptainPriceUpdated(tripleCaptainPrice_);
        emit TripleCaptainSeasonUpdated(tripleCaptainSeason);
    }

    /// @notice Triple Captain credits `user` holds this season (0..2).
    function tripleCaptainCredits(address user) public view returns (uint256) {
        return tcSeasonOf[user] == tripleCaptainSeason ? tcCount[user] : 0;
    }

    /// @notice Whether `user` has already claimed their free (streak) Triple
    ///         Captain this season.
    function tripleCaptainFreeClaimed(address user) public view returns (bool) {
        return tcFreeClaimedSeason[user] == tripleCaptainSeason;
    }

    /// @notice Claim your FREE Triple Captain for the season — earned by reaching
    ///         a 30-day streak (proven by `users[you].longestStreak`). Once per
    ///         season, and only while below the shared 2-credit cap.
    function claimStreakTripleCaptain() external {
        if (users[msg.sender].longestStreak < TRIPLE_CAPTAIN_STREAK) {
            revert StreakTooShort();
        }
        if (tripleCaptainFreeClaimed(msg.sender)) {
            revert FreeTripleCaptainAlreadyClaimed();
        }
        uint256 cur = tripleCaptainCredits(msg.sender);
        if (cur >= MAX_TRIPLE_CAPTAIN) revert TripleCaptainAtCap();

        tcFreeClaimedSeason[msg.sender] = tripleCaptainSeason;
        _creditTripleCaptain(msg.sender, cur + 1);
        emit TripleCaptainClaimed(msg.sender, cur + 1, tripleCaptainSeason);
    }

    /// @notice Buy one Triple Captain with cUSD (to the treasury). Reverts at the
    ///         2-credit season cap, so a user who already claimed the free one can
    ///         only buy one more.
    function buyTripleCaptain() external nonReentrant {
        uint256 cur = tripleCaptainCredits(msg.sender);
        if (cur >= MAX_TRIPLE_CAPTAIN) revert TripleCaptainAtCap();

        // Effects
        _creditTripleCaptain(msg.sender, cur + 1);

        // Interaction
        if (tripleCaptainPrice > 0) {
            cusd.safeTransferFrom(msg.sender, treasury, tripleCaptainPrice);
        }
        emit TripleCaptainPurchased(msg.sender, cur + 1, tripleCaptainSeason);
    }

    /// @notice Update the cUSD price of a bought Triple Captain. Owner only.
    function setTripleCaptainPrice(uint256 price) external onlyOwner {
        tripleCaptainPrice = price;
        emit TripleCaptainPriceUpdated(price);
    }

    /// @notice Open a new Triple Captain season — resets everyone's credits and
    ///         free-claim flags by advancing the epoch. Owner only. Bump this in
    ///         lockstep with the backend season window.
    function setTripleCaptainSeason(uint256 season) external onlyOwner {
        tripleCaptainSeason = season == 0 ? 1 : season;
        emit TripleCaptainSeasonUpdated(tripleCaptainSeason);
    }

    /// @dev Store `count` credits for `user` against the current season epoch.
    function _creditTripleCaptain(address user, uint256 count) private {
        tcCount[user] = count;
        tcSeasonOf[user] = tripleCaptainSeason;
    }
}
