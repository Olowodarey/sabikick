// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {StreakTestBase} from "./StreakTestBase.sol";
import {StreakAndQuizV2} from "../../src/legacy/StreakAndQuizV2.sol";
import {StreakAndQuizV3} from "../../src/legacy/StreakAndQuizV3.sol";
import {Upgrades} from "openzeppelin-foundry-upgrades/Upgrades.sol";
import {OwnableUpgradeable} from "@openzeppelin/contracts-upgradeable/access/OwnableUpgradeable.sol";

/// @notice Tests the V3 squad-budget boost: free streak milestones (14/30/60),
///         paid cUSD steps, and the shared +15% cap.
contract BudgetBoostTest is StreakTestBase {
    StreakAndQuizV3 internal v3;

    uint256 internal constant SIGNER_PK = 0xB0B;
    address internal signerAddr;
    uint256 internal constant BOOST_PRICE = 0.5e18;

    bytes32 internal constant CHECKIN_TYPEHASH =
        keccak256('CheckIn(address user,uint256 day,uint256 deadline)');
    bytes32 internal constant DOMAIN_TYPEHASH =
        keccak256(
            'EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)'
        );

    event BudgetBoostGranted(address indexed user, uint256 addedBps, uint256 totalBps);
    event BudgetBoostPurchased(address indexed user, uint256 addedBps, uint256 totalBps);

    function setUp() public override {
        super.setUp(); // deploys V1 proxy as `streak`
        signerAddr = vm.addr(SIGNER_PK);
        Upgrades.upgradeProxy(
            address(streak),
            'StreakAndQuizV2.sol',
            abi.encodeCall(StreakAndQuizV2.initializeV2, (signerAddr))
        );
        Upgrades.upgradeProxy(
            address(streak),
            'StreakAndQuizV3.sol',
            abi.encodeCall(StreakAndQuizV3.initializeV3, (BOOST_PRICE))
        );
        v3 = StreakAndQuizV3(address(streak));
        vm.warp(_dayTs(BASE_DAY));
    }

    // ---- helpers ---------------------------------------------------------

    function _domainSeparator() internal view returns (bytes32) {
        return keccak256(
            abi.encode(
                DOMAIN_TYPEHASH,
                keccak256(bytes('SabiKick StreakAndQuiz')),
                keccak256(bytes('1')),
                block.chainid,
                address(v3)
            )
        );
    }

    function _sign(address user, uint256 day, uint256 deadline) internal view returns (bytes memory) {
        bytes32 structHash = keccak256(abi.encode(CHECKIN_TYPEHASH, user, day, deadline));
        bytes32 digest = keccak256(abi.encodePacked('\x19\x01', _domainSeparator(), structHash));
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(SIGNER_PK, digest);
        return abi.encodePacked(r, s, v);
    }

    /// @dev Signed check-ins for days [from, to) (relative to BASE_DAY). Pranks
    ///      each call as `user`. Call with contiguous intervals to keep one
    ///      unbroken streak (restarting from 0 would warp backward and reset it).
    function _streakInterval(address user, uint256 from, uint256 to) internal {
        for (uint256 i = from; i < to; i++) {
            vm.warp(_dayTs(BASE_DAY + i));
            uint256 day = block.timestamp / 1 days;
            uint256 deadline = block.timestamp + 15 minutes;
            bytes memory sig = _sign(user, day, deadline);
            vm.prank(user);
            v3.submitDailyQuiz(day, deadline, sig);
        }
    }

    /// @dev A fresh `count`-day streak from BASE_DAY.
    function _streakTo(address user, uint256 count) internal {
        _streakInterval(user, 0, count);
    }

    function _boost(address user) internal view returns (uint256) {
        return v3.budgetBoostBps(user);
    }

    // ---- free path (streak milestones) -----------------------------------

    function test_Free_GrantsAt14_30_60() public {
        _streakInterval(alice, 0, 14);
        assertEq(_boost(alice), 500, '+5% at 14 days');
        _streakInterval(alice, 14, 30);
        assertEq(_boost(alice), 1000, '+10% at 30 days');
        _streakInterval(alice, 30, 60);
        assertEq(_boost(alice), 1500, '+15% at 60 days (cap)');
    }

    function test_Free_NeverExceedsCap() public {
        _streakInterval(alice, 0, 65); // passes 14/30/60, then no more milestones
        assertEq(_boost(alice), 1500);
    }

    // ---- paid path -------------------------------------------------------

    function test_Buy_AddsStepsAndChargesTreasury() public {
        _fund(alice, 10e18);
        uint256 t0 = cusd.balanceOf(treasury);

        vm.expectEmit(true, false, false, true);
        emit BudgetBoostPurchased(alice, 500, 500);
        vm.prank(alice);
        v3.buyBudgetBoost();
        assertEq(_boost(alice), 500);
        assertEq(cusd.balanceOf(treasury) - t0, BOOST_PRICE);

        vm.prank(alice);
        v3.buyBudgetBoost();
        vm.prank(alice);
        v3.buyBudgetBoost();
        assertEq(_boost(alice), 1500, 'three steps to the cap');
        assertEq(cusd.balanceOf(treasury) - t0, 3 * BOOST_PRICE);
    }

    function test_Buy_RevertsAtCap() public {
        _fund(alice, 10e18);
        vm.startPrank(alice);
        v3.buyBudgetBoost();
        v3.buyBudgetBoost();
        v3.buyBudgetBoost(); // now at 1500
        vm.expectRevert(StreakAndQuizV3.BudgetBoostAtCap.selector);
        v3.buyBudgetBoost();
        vm.stopPrank();
    }

    // ---- shared cap across both paths ------------------------------------

    function test_SharedCap_BuyThenStreakStaysCapped() public {
        _fund(alice, 10e18);
        vm.prank(alice);
        v3.buyBudgetBoost(); // 500
        vm.prank(alice);
        v3.buyBudgetBoost(); // 1000
        _streakTo(alice, 60); // milestones would add 3×500, but capped at 1500
        assertEq(_boost(alice), 1500);
    }

    function test_StreakThenBuy_RevertsWhenAlreadyMaxed() public {
        _fund(alice, 10e18);
        _streakTo(alice, 60); // free -> 1500
        vm.prank(alice);
        vm.expectRevert(StreakAndQuizV3.BudgetBoostAtCap.selector);
        v3.buyBudgetBoost();
    }

    // ---- admin / upgrade -------------------------------------------------

    function test_SetStepPrice_OnlyOwner() public {
        vm.prank(bob);
        vm.expectRevert(
            abi.encodeWithSelector(OwnableUpgradeable.OwnableUnauthorizedAccount.selector, bob)
        );
        v3.setBudgetBoostStepPrice(1e18);

        v3.setBudgetBoostStepPrice(1e18);
        assertEq(v3.budgetBoostStepPrice(), 1e18);
    }

    function test_Upgrade_PreservedV2StateAndSetPrice() public {
        assertEq(v3.quizSigner(), signerAddr, 'V2 signer preserved');
        assertEq(v3.budgetBoostStepPrice(), BOOST_PRICE, 'V3 price set');
        assertEq(v3.owner(), owner);
        // Open check-in still disabled (V2 behavior intact).
        vm.prank(alice);
        vm.expectRevert(StreakAndQuizV2.UseSignedCheckIn.selector);
        v3.submitDailyQuiz();
    }
}
