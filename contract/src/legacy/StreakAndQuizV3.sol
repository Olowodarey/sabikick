// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {StreakAndQuizV2} from "./StreakAndQuizV2.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";

/// @title StreakAndQuizV3
/// @notice Adds the fantasy **squad-budget boost**. A manager's effective budget
///         is a base (set off-chain per format) plus a boost, in basis points,
///         held here on-chain. The boost is **hard-capped at +15%** and earnable
///         two ways that SHARE that one cap:
///           - FREE: auto-granted at daily-streak milestones (14 / 30 / 60 days),
///             +5% each, alongside the existing shield/voucher rewards.
///           - PAID: `buyBudgetBoost()` pays cUSD to the treasury for +5%.
///         Because both paths top out at +15%, paying only buys speed, never a
///         higher ceiling than a committed free player reaches. Values move in
///         fixed 5% steps, so `budgetBoostBps` is always a multiple of 500.
/// @dev    Upgrade of {StreakAndQuizV2}. Streak/quiz/emergency logic inherited
///         unchanged; this only adds budget-boost state + entry points and hooks
///         the (now-virtual) `_applyMilestones` for the free grants.
/// @custom:oz-upgrades-from StreakAndQuizV2
contract StreakAndQuizV3 is StreakAndQuizV2 {
    using SafeERC20 for IERC20;

    /// @notice Boost granted per milestone / purchase (5% in basis points).
    uint256 public constant BOOST_STEP_BPS = 500;
    /// @notice Hard cap on total budget boost (+15%), shared by both paths.
    uint256 public constant MAX_BUDGET_BOOST_BPS = 1_500;
    /// @notice Streak length that grants the final (third) budget step.
    uint256 public constant MILESTONE_BUDGET_MAX = 60;

    /// @notice Per-user budget boost in basis points (0..MAX_BUDGET_BOOST_BPS).
    ///         The off-chain fantasy app reads this to size a manager's budget:
    ///         effective = base * (10000 + budgetBoostBps) / 10000.
    mapping(address user => uint256 bps) public budgetBoostBps;
    /// @notice cUSD price of one +5% budget step when bought.
    uint256 public budgetBoostStepPrice;

    /// @dev Storage gap for future V3+ upgrades.
    uint256[48] private __gapV3;

    event BudgetBoostGranted(address indexed user, uint256 addedBps, uint256 totalBps);
    event BudgetBoostPurchased(address indexed user, uint256 addedBps, uint256 totalBps);
    event BudgetBoostStepPriceUpdated(uint256 price);

    error BudgetBoostAtCap();

    /// @notice One-time initializer for the V3 upgrade — sets the step price.
    /// @dev    Ownable/EIP712/UUPS were initialized in V1/V2, so no parent
    ///         initializer is called here (intentionally allowed).
    /// @custom:oz-upgrades-validate-as-initializer
    /// @custom:oz-upgrades-unsafe-allow missing-initializer-call
    function initializeV3(uint256 budgetBoostStepPrice_) external reinitializer(3) {
        budgetBoostStepPrice = budgetBoostStepPrice_;
        emit BudgetBoostStepPriceUpdated(budgetBoostStepPrice_);
    }

    /// @notice Buy one +5% budget step with cUSD (to the treasury). Reverts at
    ///         the +15% cap. Steps are fixed, so this always adds exactly 5%.
    /// @dev    `public virtual` (was external) so a later upgrade can wrap it with
    ///         a sale gate and still `super.buyBudgetBoost()` — same extension
    ///         pattern as V1's virtual `submitDailyQuiz` / `_applyMilestones`. No
    ///         storage impact; the deployed layout is unchanged.
    function buyBudgetBoost() public virtual nonReentrant {
        uint256 cur = budgetBoostBps[msg.sender];
        if (cur >= MAX_BUDGET_BOOST_BPS) revert BudgetBoostAtCap();

        uint256 next = cur + BOOST_STEP_BPS;
        if (next > MAX_BUDGET_BOOST_BPS) next = MAX_BUDGET_BOOST_BPS;

        // Effects
        budgetBoostBps[msg.sender] = next;

        // Interaction
        if (budgetBoostStepPrice > 0) {
            cusd.safeTransferFrom(msg.sender, treasury, budgetBoostStepPrice);
        }

        emit BudgetBoostPurchased(msg.sender, next - cur, next);
    }

    /// @notice Update the cUSD price of a budget step. Owner only.
    function setBudgetBoostStepPrice(uint256 price) external onlyOwner {
        budgetBoostStepPrice = price;
        emit BudgetBoostStepPriceUpdated(price);
    }

    /// @dev Adds the free budget grants on top of V2's milestone rewards. The
    ///      grant is idempotent against the cap, so re-hitting a milestone after
    ///      a broken streak can never push the boost past +15%.
    function _applyMilestones(
        address user,
        UserData storage u
    ) internal override {
        super._applyMilestones(user, u);

        uint256 streak = u.currentStreak;
        if (
            streak == MILESTONE_SHIELD || // 14
            streak == MILESTONE_VOUCHERS || // 30
            streak == MILESTONE_BUDGET_MAX // 60
        ) {
            _grantBudgetBoost(user, BOOST_STEP_BPS);
        }
    }

    /// @dev Credit a free budget boost, clamped to the cap.
    function _grantBudgetBoost(address user, uint256 addBps) internal {
        uint256 cur = budgetBoostBps[user];
        if (cur >= MAX_BUDGET_BOOST_BPS) return;

        uint256 next = cur + addBps;
        if (next > MAX_BUDGET_BOOST_BPS) next = MAX_BUDGET_BOOST_BPS;

        budgetBoostBps[user] = next;
        emit BudgetBoostGranted(user, next - cur, next);
    }
}
