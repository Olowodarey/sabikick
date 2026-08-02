// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {StreakAndQuizV3} from "./StreakAndQuizV3.sol";
import {ECDSA} from "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";

/// @title StreakAndQuizV4
/// @notice Adds REDEEMABLE budget-boost vouchers — the on-chain half of the
///         Season-Pass / streak-reward "free boost" grants.
///
///         A reward milestone (e.g. a Pass tier, or a daily-streak ladder step)
///         entitles a manager to a FREE +5% budget step. Granting must be
///         authorized off-chain (only the backend knows you earned it) yet
///         executed on-chain (so it can't be forged). A voucher is therefore an
///         EIP-712 signature from the trusted `quizSigner` — the SAME backend
///         signer that authorizes daily check-ins — over (user, nonce, deadline).
///         The user redeems it with {redeemBudgetBoost}, crediting one +5% step
///         through V3's shared, hard-capped budget-boost path.
///
///         Because redemption routes through the same `_grantBudgetBoost` used by
///         the free-streak and paid paths, vouchers obey the one +15% cap — they
///         buy speed, never a higher ceiling. Each `nonce` is single-use per user.
/// @dev    Upgrade of {StreakAndQuizV3}. Reuses V2's EIP-712 domain + `quizSigner`
///         and V3's `_grantBudgetBoost`; only adds the voucher typehash, the
///         spent-nonce mapping, and the redeem entry point. No new initializer is
///         needed (no state to seed — the mapping defaults to empty).
/// @custom:oz-upgrades-from StreakAndQuizV3
contract StreakAndQuizV4 is StreakAndQuizV3 {
    /// @dev keccak256("BudgetBoostVoucher(address user,uint256 nonce,uint256 deadline)")
    bytes32 public constant BUDGET_VOUCHER_TYPEHASH =
        keccak256('BudgetBoostVoucher(address user,uint256 nonce,uint256 deadline)');

    /// @notice Spent voucher nonces per user — single-use replay guard.
    mapping(address user => mapping(uint256 nonce => bool spent))
        public budgetVoucherSpent;

    /// @dev Storage gap for future V4+ upgrades.
    uint256[49] private __gapV4;

    event BudgetBoostRedeemed(
        address indexed user,
        uint256 indexed nonce,
        uint256 addedBps,
        uint256 totalBps
    );

    error VoucherExpired();
    error VoucherAlreadyRedeemed();
    error InvalidVoucherSignature();

    /// @notice One-time initializer for the V4 upgrade. There is no new state to
    ///         seed (the spent-nonce mapping defaults to empty), so this only
    ///         bumps the initialized-version marker.
    /// @dev    Ownable/EIP712/UUPS were initialized in V1/V2, so no parent
    ///         initializer is called here (intentionally allowed).
    /// @custom:oz-upgrades-validate-as-initializer
    /// @custom:oz-upgrades-unsafe-allow missing-initializer-call
    function initializeV4() external reinitializer(4) {
        // no-op: nothing to initialize beyond the version marker.
    }

    /// @notice Redeem a backend-signed voucher for one FREE +5% budget step.
    /// @param nonce     Unique per-user voucher id (single-use).
    /// @param deadline  Unix time after which the voucher is void.
    /// @param signature EIP-712 signature over (msg.sender, nonce, deadline) by
    ///                  the trusted `quizSigner`, issued after you earn a reward.
    function redeemBudgetBoost(
        uint256 nonce,
        uint256 deadline,
        bytes calldata signature
    ) external nonReentrant {
        if (block.timestamp > deadline) revert VoucherExpired();
        if (budgetVoucherSpent[msg.sender][nonce]) revert VoucherAlreadyRedeemed();
        // Don't let a voucher be burned for nothing at the cap.
        if (budgetBoostBps[msg.sender] >= MAX_BUDGET_BOOST_BPS) {
            revert BudgetBoostAtCap();
        }

        bytes32 digest = _hashTypedDataV4(
            keccak256(
                abi.encode(BUDGET_VOUCHER_TYPEHASH, msg.sender, nonce, deadline)
            )
        );
        address signer = ECDSA.recover(digest, signature);
        if (signer == address(0) || signer != quizSigner) {
            revert InvalidVoucherSignature();
        }

        // Effects: mark spent BEFORE granting (belt-and-suspenders vs. reentry).
        budgetVoucherSpent[msg.sender][nonce] = true;
        uint256 before = budgetBoostBps[msg.sender];
        _grantBudgetBoost(msg.sender, BOOST_STEP_BPS);
        emit BudgetBoostRedeemed(
            msg.sender,
            nonce,
            budgetBoostBps[msg.sender] - before,
            budgetBoostBps[msg.sender]
        );
    }
}
