// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {StreakAndQuizV5} from "./StreakAndQuizV5.sol";
import {ECDSA} from "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";

/// @title StreakAndQuizV6
/// @notice Three additions on top of V5:
///           1. **On-chain quiz acknowledgement** — `submitQuiz` stamps that a
///              manager finished today's quiz, gated by the SAME backend
///              `quizSigner` (EIP-712), carrying NO question/answer/score data.
///              It's a second, independent signature from the streak check-in, so
///              the quiz can be proven on-chain without coupling to the streak.
///           2. **Budget-boost sale gate** — `boostSaleOpen` lets the owner run a
///              paid-boost "drop": `buyBudgetBoost` reverts while the sale is
///              closed, so managers can only buy when the team chooses. Free
///              streak/voucher grants are unaffected.
///           3. **Admin token rescue** — `rescueTokens` lets the owner sweep
///              funds accidentally sent to the contract (fees always go straight
///              to `treasury`, so nothing accrues here in normal operation).
/// @dev    Upgrade of {StreakAndQuizV5}. Reuses V2's EIP-712 domain + `quizSigner`
///         for the quiz-ack signature and V3's budget-boost path (now `virtual`)
///         for the gate. Adds only new state + entry points behind `__gapV6`.
/// @custom:oz-upgrades-from StreakAndQuizV5
contract StreakAndQuizV6 is StreakAndQuizV5 {
    using SafeERC20 for IERC20;

    /// @dev keccak256("QuizAck(address user,uint256 day,uint256 deadline)")
    bytes32 public constant QUIZACK_TYPEHASH =
        keccak256('QuizAck(address user,uint256 day,uint256 deadline)');

    /// @notice UTC day index of a user's last on-chain quiz acknowledgement.
    mapping(address user => uint256 day) public lastQuizDay;
    /// @notice Lifetime count of on-chain quiz acknowledgements per user.
    mapping(address user => uint256 count) public quizzesCompleted;

    /// @notice Whether the PAID budget-boost sale is currently open. When false,
    ///         `buyBudgetBoost` reverts (an admin-run "drop"). Free grants ignore this.
    bool public boostSaleOpen;

    /// @dev Storage gap for future V6+ upgrades (3 new slots used above).
    uint256[47] private __gapV6;

    event QuizCompleted(address indexed user, uint256 day, uint256 total);
    event BoostSaleUpdated(bool open);
    event TokensRescued(address indexed token, address indexed to, uint256 amount);

    error AlreadyQuizzedToday();
    error QuizAckExpired();
    error WrongQuizDay();
    error InvalidQuizAckSignature();
    error BoostSaleClosed();
    error RescueFailed();

    /// @notice One-time initializer for the V6 upgrade — sets the opening state of
    ///         the budget-boost sale. Quiz-ack mappings default to empty (no seed).
    /// @custom:oz-upgrades-validate-as-initializer
    /// @custom:oz-upgrades-unsafe-allow missing-initializer-call
    function initializeV6(bool boostSaleOpen_) external reinitializer(6) {
        boostSaleOpen = boostSaleOpen_;
        emit BoostSaleUpdated(boostSaleOpen_);
    }

    // ---------------------------------------------------------------------
    // On-chain quiz acknowledgement
    // ---------------------------------------------------------------------

    /// @notice Stamp that the caller finished today's quiz — a second, independent
    ///         signature from the streak check-in. Authorized by a backend
    ///         `quizSigner` EIP-712 signature over (msg.sender, day, deadline),
    ///         issued after a real quiz submission. Carries NO answer/score data;
    ///         those stay off-chain in the backend.
    /// @param day       UTC day index the signature is for; must equal today.
    /// @param deadline  Unix time after which the signature is void.
    /// @param signature EIP-712 signature by `quizSigner`.
    function submitQuiz(
        uint256 day,
        uint256 deadline,
        bytes calldata signature
    ) external {
        if (block.timestamp > deadline) revert QuizAckExpired();
        if (day != block.timestamp / 1 days) revert WrongQuizDay();
        if (lastQuizDay[msg.sender] == day) revert AlreadyQuizzedToday();

        bytes32 digest = _hashTypedDataV4(
            keccak256(abi.encode(QUIZACK_TYPEHASH, msg.sender, day, deadline))
        );
        address signer = ECDSA.recover(digest, signature);
        if (signer == address(0) || signer != quizSigner) {
            revert InvalidQuizAckSignature();
        }

        lastQuizDay[msg.sender] = day;
        uint256 total = ++quizzesCompleted[msg.sender];
        emit QuizCompleted(msg.sender, day, total);
    }

    /// @notice Whether `user` has acknowledged today's quiz on-chain.
    function quizzedToday(address user) external view returns (bool) {
        return lastQuizDay[user] == block.timestamp / 1 days;
    }

    // ---------------------------------------------------------------------
    // Budget-boost sale gate
    // ---------------------------------------------------------------------

    /// @notice Open or close the paid budget-boost sale. Owner only.
    function setBoostSaleOpen(bool open) external onlyOwner {
        boostSaleOpen = open;
        emit BoostSaleUpdated(open);
    }

    /// @notice Buy one +5% budget step — only while the sale is open. Reverts with
    ///         {BoostSaleClosed} otherwise; the rest of the logic (cap, cUSD
    ///         charge) runs in V3's implementation.
    function buyBudgetBoost() public virtual override {
        if (!boostSaleOpen) revert BoostSaleClosed();
        super.buyBudgetBoost();
    }

    // ---------------------------------------------------------------------
    // Admin rescue
    // ---------------------------------------------------------------------

    /// @notice Sweep tokens (or native CELO) accidentally sent to this contract.
    ///         Owner only. Fees route straight to `treasury`, so nothing accrues
    ///         here in normal use — this is a safety valve for stray transfers.
    /// @param token ERC-20 to rescue, or `address(0)` for native CELO. NOTE: CELO
    ///        also exists as an ERC-20 (0x471E…); to rescue ERC-20-CELO pass that
    ///        token address, not `address(0)`.
    /// @param to    Recipient (e.g. the treasury).
    /// @param amount Amount to sweep.
    function rescueTokens(
        address token,
        address to,
        uint256 amount
    ) external onlyOwner {
        if (to == address(0)) revert ZeroAddress();
        if (token == address(0)) {
            (bool ok, ) = to.call{value: amount}('');
            if (!ok) revert RescueFailed();
        } else {
            IERC20(token).safeTransfer(to, amount);
        }
        emit TokensRescued(token, to, amount);
    }
}
