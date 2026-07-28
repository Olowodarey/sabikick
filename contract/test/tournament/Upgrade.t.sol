// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {TournamentTestBase} from "./TournamentTestBase.sol";
import {TournamentPool} from "../../src/TournamentPool.sol";
import {TournamentPoolV2} from "../mocks/TournamentPoolV2.sol";
import {Upgrades} from "openzeppelin-foundry-upgrades/Upgrades.sol";
import {UUPSUpgradeable} from "@openzeppelin/contracts-upgradeable/proxy/utils/UUPSUpgradeable.sol";
import {OwnableUpgradeable} from "@openzeppelin/contracts-upgradeable/access/OwnableUpgradeable.sol";

/// @notice UUPS upgrade access control and state preservation.
contract UpgradeTest is TournamentTestBase {
    function test_Upgrade_OnlyOwner() public {
        TournamentPoolV2 impl = new TournamentPoolV2();
        vm.prank(alice);
        vm.expectRevert(
            abi.encodeWithSelector(
                OwnableUpgradeable.OwnableUnauthorizedAccount.selector,
                alice
            )
        );
        UUPSUpgradeable(address(pool)).upgradeToAndCall(address(impl), "");
    }

    function test_UpgradeToV2_PreservesPoolState() public {
        // Build state on V1: a paid pool with one entrant.
        uint256 id = _createPaidPool();
        _enter(id, alice);
        assertEq(pool.getPool(id).entryTotal, ENTRY_FEE);

        Upgrades.upgradeProxy(address(pool), "TournamentPoolV2.sol", "");

        TournamentPoolV2 v2 = TournamentPoolV2(address(pool));
        v2.setExtra(42);
        assertEq(v2.extra(), 42, "new state usable");
        assertEq(v2.poolCount(), 1, "pool count preserved");
        assertEq(v2.getPool(id).entryTotal, ENTRY_FEE, "entry state preserved");
        assertEq(v2.entryPaid(id, alice), ENTRY_FEE, "entrant preserved");
        assertEq(v2.owner(), owner);
    }
}
