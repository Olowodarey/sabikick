// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {StreakTestBase} from "./StreakTestBase.sol";
import {StreakAndQuiz} from "../../src/legacy/StreakAndQuiz.sol";
import {StreakAndQuizV2} from "../../src/legacy/StreakAndQuizV2.sol";
import {Upgrades} from "openzeppelin-foundry-upgrades/Upgrades.sol";
import {UUPSUpgradeable} from "@openzeppelin/contracts-upgradeable/proxy/utils/UUPSUpgradeable.sol";
import {OwnableUpgradeable} from "@openzeppelin/contracts-upgradeable/access/OwnableUpgradeable.sol";

/// @notice Tests the UUPS upgrade path: access control, and the real V1 -> V2
///         upgrade (signature-gated check-ins) preserving existing state.
contract UpgradeTest is StreakTestBase {
    address internal signer = makeAddr('quizSigner');

    function test_Upgrade_OnlyOwner() public {
        StreakAndQuizV2 newImpl = new StreakAndQuizV2();
        vm.prank(bob);
        vm.expectRevert(
            abi.encodeWithSelector(
                OwnableUpgradeable.OwnableUnauthorizedAccount.selector,
                bob
            )
        );
        UUPSUpgradeable(address(streak)).upgradeToAndCall(address(newImpl), '');
    }

    function test_UpgradeToV2_PreservesStateAndSetsSigner() public {
        // Build state on V1: a 30-day streak grants 2 vouchers.
        _consecutive(alice, BASE_DAY, 30);
        assertEq(_streak(alice), 30);
        assertEq(_vouchers(alice), 2);

        // Upgrade V1 -> V2, initializing the EIP-712 signer atomically.
        Upgrades.upgradeProxy(
            address(streak),
            'StreakAndQuizV2.sol',
            abi.encodeCall(StreakAndQuizV2.initializeV2, (signer))
        );

        StreakAndQuizV2 v2 = StreakAndQuizV2(address(streak));
        assertEq(v2.quizSigner(), signer, 'signer set');

        // Existing storage survived the upgrade.
        assertEq(_streak(alice), 30);
        assertEq(_vouchers(alice), 2);
        assertEq(streak.owner(), owner);

        // The open check-in is now disabled.
        vm.warp(_dayTs(BASE_DAY + 30));
        vm.prank(alice);
        vm.expectRevert(StreakAndQuizV2.UseSignedCheckIn.selector);
        v2.submitDailyQuiz();
    }
}
