// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {StreakAndQuiz} from "../../src/StreakAndQuiz.sol";

/// @notice Trivial V2 used to exercise the upgrade path. Adds one function and
///         appends no new storage, so the existing layout is preserved and the
///         initializer inherited from {StreakAndQuiz} continues to apply.
/// @dev    `missing-initializer` is intentionally allowed: this upgrade adds no
///         new state or parents, so it reuses the V1 initializer rather than
///         declaring a fresh one.
/// @custom:oz-upgrades-from StreakAndQuiz
/// @custom:oz-upgrades-unsafe-allow missing-initializer
contract StreakAndQuizV2 is StreakAndQuiz {
    /// @notice Marker so tests can prove the upgrade took effect.
    function version() external pure returns (string memory) {
        return "v2";
    }
}
