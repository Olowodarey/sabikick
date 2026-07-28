// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {TournamentPool} from "../../src/TournamentPool.sol";

/// @notice Minimal upgrade target used only to prove the UUPS upgrade path
///         preserves existing pool state and adds new storage safely. Adds a
///         new variable (drawn from the reserved gap) via a plain setter — no
///         reinitializer is needed since V1 already initialized every parent.
/// @custom:oz-upgrades-from TournamentPool
/// @custom:oz-upgrades-unsafe-allow missing-initializer
contract TournamentPoolV2 is TournamentPool {
    /// @notice New state added by the upgrade.
    uint256 public extra;

    uint256[49] private __gapV2;

    function setExtra(uint256 extra_) external onlyOwner {
        extra = extra_;
    }

    function version() external pure returns (string memory) {
        return "v2";
    }
}
