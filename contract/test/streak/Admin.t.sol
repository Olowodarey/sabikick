// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {StreakTestBase} from "./StreakTestBase.sol";
import {StreakAndQuiz} from "../../src/legacy/StreakAndQuiz.sol";
import {OwnableUpgradeable} from "@openzeppelin/contracts-upgradeable/access/OwnableUpgradeable.sol";
import {ERC1967Proxy} from "@openzeppelin/contracts/proxy/ERC1967/ERC1967Proxy.sol";

/// @notice Tests for initialization and owner-only configuration setters.
contract AdminTest is StreakTestBase {
    function test_InitializesCorrectly() public view {
        assertEq(streak.owner(), owner);
        assertEq(address(streak.cusd()), address(cusd));
        assertEq(streak.treasury(), treasury);
        assertEq(streak.emergencyTransferPrice(), EMERGENCY_PRICE);
        assertEq(streak.penaltyFee(), PENALTY_FEE);
        assertEq(streak.recoveryWindow(), RECOVERY_WINDOW);
        assertEq(streak.currentGameweek(), 1);
    }

    function test_Initialize_RevertsOnZeroAddress() public {
        // The implementation disables initializers in its constructor, so the
        // validation runs when initializing through a proxy.
        StreakAndQuiz impl = new StreakAndQuiz();
        bytes memory initData = abi.encodeCall(
            StreakAndQuiz.initialize,
            (owner, address(0), treasury, 0, 0, 0)
        );
        vm.expectRevert(StreakAndQuiz.ZeroAddress.selector);
        new ERC1967Proxy(address(impl), initData);
    }

    function test_CannotReinitialize() public {
        vm.expectRevert();
        streak.initialize(owner, address(cusd), treasury, 0, 0, 0);
    }

    function test_Setters_OnlyOwner() public {
        bytes memory err = abi.encodeWithSelector(
            OwnableUpgradeable.OwnableUnauthorizedAccount.selector,
            bob
        );

        vm.startPrank(bob);
        vm.expectRevert(err);
        streak.setTreasury(bob);
        vm.expectRevert(err);
        streak.setCusdToken(address(cusd));
        vm.expectRevert(err);
        streak.setEmergencyTransferPrice(1);
        vm.expectRevert(err);
        streak.setPenaltyFee(1);
        vm.expectRevert(err);
        streak.setRecoveryWindow(1);
        vm.expectRevert(err);
        streak.setRelayer(bob);
        vm.expectRevert(err);
        streak.advanceGameweek();
        vm.stopPrank();
    }

    function test_Setters_OwnerSucceeds() public {
        streak.setTreasury(bob);
        assertEq(streak.treasury(), bob);
        streak.setEmergencyTransferPrice(123);
        assertEq(streak.emergencyTransferPrice(), 123);
        streak.setPenaltyFee(456);
        assertEq(streak.penaltyFee(), 456);
        streak.setRecoveryWindow(9);
        assertEq(streak.recoveryWindow(), 9);
        streak.setRelayer(relayer);
        assertEq(streak.relayer(), relayer);
    }

    function test_Setters_RevertOnZeroAddress() public {
        vm.expectRevert(StreakAndQuiz.ZeroAddress.selector);
        streak.setTreasury(address(0));
        vm.expectRevert(StreakAndQuiz.ZeroAddress.selector);
        streak.setCusdToken(address(0));
    }
}
