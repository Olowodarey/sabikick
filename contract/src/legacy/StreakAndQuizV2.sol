// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {StreakAndQuiz} from "./StreakAndQuiz.sol";
import {EIP712Upgradeable} from "@openzeppelin/contracts-upgradeable/utils/cryptography/EIP712Upgradeable.sol";
import {ECDSA} from "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";

/// @title StreakAndQuizV2
/// @notice Adds quiz-gated daily check-ins. The bare `submitDailyQuiz()` is
///         disabled — a streak can only be stamped by presenting an EIP-712
///         signature from the trusted `quizSigner` (the SabiKick backend), which
///         it issues only after a real quiz submission. This binds the on-chain
///         streak to genuine quiz participation, so it can't be farmed by
///         tapping the contract directly.
/// @dev    Upgrade of {StreakAndQuiz}. All streak/milestone/recovery/emergency
///         logic is inherited unchanged; only the check-in entry point changes.
/// @custom:oz-upgrades-from StreakAndQuiz
contract StreakAndQuizV2 is StreakAndQuiz, EIP712Upgradeable {
    /// @notice Backend address whose signature authorizes a daily check-in.
    address public quizSigner;

    /// @dev keccak256("CheckIn(address user,uint256 day,uint256 deadline)")
    bytes32 public constant CHECKIN_TYPEHASH =
        keccak256('CheckIn(address user,uint256 day,uint256 deadline)');

    /// @dev Storage gap for future V2+ upgrades (V1 keeps its own gap).
    uint256[49] private __gapV2;

    event QuizSignerUpdated(address indexed quizSigner);

    error UseSignedCheckIn();
    error InvalidQuizSignature();
    error SignatureExpired();
    error WrongDay();

    /// @notice One-time initializer for the V2 upgrade. Sets up the EIP-712
    ///         domain and the backend signer. Called atomically during upgrade.
    /// @dev    Only initializes the newly-added EIP-712 parent; Ownable/UUPS were
    ///         already initialized in V1's `initialize`, so re-calling them would
    ///         be wrong — hence `missing-initializer-call` is intentionally allowed.
    /// @custom:oz-upgrades-validate-as-initializer
    /// @custom:oz-upgrades-unsafe-allow missing-initializer-call
    function initializeV2(address quizSigner_) external reinitializer(2) {
        if (quizSigner_ == address(0)) revert ZeroAddress();
        __EIP712_init('SabiKick StreakAndQuiz', '1');
        quizSigner = quizSigner_;
        emit QuizSignerUpdated(quizSigner_);
    }

    /// @notice Update the trusted backend signer. Owner only.
    function setQuizSigner(address quizSigner_) external onlyOwner {
        if (quizSigner_ == address(0)) revert ZeroAddress();
        quizSigner = quizSigner_;
        emit QuizSignerUpdated(quizSigner_);
    }

    /// @notice The open self-check-in is disabled in V2 — use the signed path.
    function submitDailyQuiz() external pure override {
        revert UseSignedCheckIn();
    }

    /// @notice Stamp today's participation, authorized by a backend signature.
    /// @param day       UTC day index the signature is for; must equal today.
    /// @param deadline  Unix time after which the signature is no longer valid.
    /// @param signature EIP-712 signature over (msg.sender, day, deadline) by
    ///                  `quizSigner`, issued by the backend after a real quiz.
    function submitDailyQuiz(
        uint256 day,
        uint256 deadline,
        bytes calldata signature
    ) external {
        if (block.timestamp > deadline) revert SignatureExpired();
        if (day != block.timestamp / 1 days) revert WrongDay();

        bytes32 digest = _hashTypedDataV4(
            keccak256(abi.encode(CHECKIN_TYPEHASH, msg.sender, day, deadline))
        );
        address signer = ECDSA.recover(digest, signature);
        if (signer == address(0) || signer != quizSigner) {
            revert InvalidQuizSignature();
        }

        _checkIn(msg.sender);
    }
}
