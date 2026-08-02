// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {StreakTestBase} from "./StreakTestBase.sol";
import {StreakAndQuizV2} from "../../src/legacy/StreakAndQuizV2.sol";
import {StreakAndQuizV3} from "../../src/legacy/StreakAndQuizV3.sol";
import {StreakAndQuizV4} from "../../src/legacy/StreakAndQuizV4.sol";
import {StreakAndQuizV5} from "../../src/legacy/StreakAndQuizV5.sol";
import {Upgrades} from "openzeppelin-foundry-upgrades/Upgrades.sol";
import {OwnableUpgradeable} from "@openzeppelin/contracts-upgradeable/access/OwnableUpgradeable.sol";

/// @notice Tests the V5 season-scoped Triple Captain: free claim at a 30-day
///         streak, paid cUSD buy, the shared 2-per-season cap, and season reset.
contract TripleCaptainTest is StreakTestBase {
    StreakAndQuizV5 internal v5;

    uint256 internal constant SIGNER_PK = 0xB0B;
    address internal signerAddr;
    uint256 internal constant BOOST_PRICE = 0.5e18;
    uint256 internal constant TC_PRICE = 1e18;
    uint256 internal constant SEASON_1 = 1;

    bytes32 internal constant CHECKIN_TYPEHASH =
        keccak256('CheckIn(address user,uint256 day,uint256 deadline)');
    bytes32 internal constant DOMAIN_TYPEHASH =
        keccak256(
            'EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)'
        );

    event TripleCaptainClaimed(address indexed user, uint256 total, uint256 season);
    event TripleCaptainPurchased(address indexed user, uint256 total, uint256 season);

    function setUp() public override {
        super.setUp();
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
        Upgrades.upgradeProxy(
            address(streak),
            'StreakAndQuizV4.sol',
            abi.encodeCall(StreakAndQuizV4.initializeV4, ())
        );
        Upgrades.upgradeProxy(
            address(streak),
            'StreakAndQuizV5.sol',
            abi.encodeCall(StreakAndQuizV5.initializeV5, (TC_PRICE, SEASON_1))
        );
        v5 = StreakAndQuizV5(address(streak));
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
                address(v5)
            )
        );
    }

    function _sign(address user, uint256 day, uint256 deadline) internal view returns (bytes memory) {
        bytes32 structHash = keccak256(abi.encode(CHECKIN_TYPEHASH, user, day, deadline));
        bytes32 digest = keccak256(abi.encodePacked('\x19\x01', _domainSeparator(), structHash));
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(SIGNER_PK, digest);
        return abi.encodePacked(r, s, v);
    }

    /// @dev A `count`-day signed streak from BASE_DAY, leaving longestStreak == count.
    function _streakTo(address user, uint256 count) internal {
        for (uint256 i = 0; i < count; i++) {
            vm.warp(_dayTs(BASE_DAY + i));
            uint256 day = block.timestamp / 1 days;
            uint256 deadline = block.timestamp + 15 minutes;
            bytes memory sig = _sign(user, day, deadline);
            vm.prank(user);
            v5.submitDailyQuiz(day, deadline, sig);
        }
    }

    // ---- free (streak) claim ---------------------------------------------

    function test_Claim_RequiresThirtyDayStreak() public {
        _streakTo(alice, 29);
        vm.prank(alice);
        vm.expectRevert(StreakAndQuizV5.StreakTooShort.selector);
        v5.claimStreakTripleCaptain();
    }

    function test_Claim_GrantsOneAtThirty() public {
        _streakTo(alice, 30);
        vm.expectEmit(true, false, false, true);
        emit TripleCaptainClaimed(alice, 1, SEASON_1);
        vm.prank(alice);
        v5.claimStreakTripleCaptain();
        assertEq(v5.tripleCaptainCredits(alice), 1);
        assertTrue(v5.tripleCaptainFreeClaimed(alice));
    }

    function test_Claim_OncePerSeason() public {
        _streakTo(alice, 30);
        vm.startPrank(alice);
        v5.claimStreakTripleCaptain();
        vm.expectRevert(StreakAndQuizV5.FreeTripleCaptainAlreadyClaimed.selector);
        v5.claimStreakTripleCaptain();
        vm.stopPrank();
    }

    // ---- paid buy --------------------------------------------------------

    function test_Buy_ChargesTreasuryAndCredits() public {
        _fund(alice, 10e18);
        uint256 t0 = cusd.balanceOf(treasury);
        vm.expectEmit(true, false, false, true);
        emit TripleCaptainPurchased(alice, 1, SEASON_1);
        vm.prank(alice);
        v5.buyTripleCaptain();
        assertEq(v5.tripleCaptainCredits(alice), 1);
        assertEq(cusd.balanceOf(treasury) - t0, TC_PRICE);
    }

    // ---- shared cap (never more than 2) ----------------------------------

    function test_Cap_ClaimThenBuyReachesTwo() public {
        _fund(alice, 10e18);
        _streakTo(alice, 30);
        vm.startPrank(alice);
        v5.claimStreakTripleCaptain(); // 1 (free)
        v5.buyTripleCaptain(); // 2 (paid)
        assertEq(v5.tripleCaptainCredits(alice), 2);
        vm.expectRevert(StreakAndQuizV5.TripleCaptainAtCap.selector);
        v5.buyTripleCaptain(); // would be 3 -> revert
        vm.stopPrank();
    }

    function test_Cap_BuyTwiceThenClaimBlocked() public {
        _fund(alice, 10e18);
        _streakTo(alice, 30);
        vm.startPrank(alice);
        v5.buyTripleCaptain(); // 1
        v5.buyTripleCaptain(); // 2 (cap)
        vm.expectRevert(StreakAndQuizV5.TripleCaptainAtCap.selector);
        v5.claimStreakTripleCaptain(); // no room for the free one
        vm.stopPrank();
        assertEq(v5.tripleCaptainCredits(alice), 2);
    }

    // ---- season reset ----------------------------------------------------

    function test_SeasonReset_ClearsCreditsAndClaim() public {
        _fund(alice, 10e18);
        _streakTo(alice, 30);
        vm.startPrank(alice);
        v5.claimStreakTripleCaptain();
        v5.buyTripleCaptain();
        vm.stopPrank();
        assertEq(v5.tripleCaptainCredits(alice), 2);

        // Owner opens season 2.
        v5.setTripleCaptainSeason(2);
        assertEq(v5.tripleCaptainCredits(alice), 0, 'credits reset');
        assertFalse(v5.tripleCaptainFreeClaimed(alice), 'free-claim flag reset');

        // Can claim + buy fresh in the new season (streak still >= 30).
        vm.startPrank(alice);
        v5.claimStreakTripleCaptain();
        v5.buyTripleCaptain();
        vm.stopPrank();
        assertEq(v5.tripleCaptainCredits(alice), 2, 'fresh allowance in season 2');
    }

    // ---- admin ----------------------------------------------------------

    function test_SetPrice_OnlyOwner() public {
        vm.prank(bob);
        vm.expectRevert(
            abi.encodeWithSelector(OwnableUpgradeable.OwnableUnauthorizedAccount.selector, bob)
        );
        v5.setTripleCaptainPrice(2e18);
        v5.setTripleCaptainPrice(2e18);
        assertEq(v5.tripleCaptainPrice(), 2e18);
    }

    function test_SetSeason_OnlyOwner() public {
        vm.prank(bob);
        vm.expectRevert(
            abi.encodeWithSelector(OwnableUpgradeable.OwnableUnauthorizedAccount.selector, bob)
        );
        v5.setTripleCaptainSeason(2);
    }

    // ---- upgrade preserved prior state -----------------------------------

    function test_Upgrade_PreservedPriorState() public view {
        assertEq(v5.quizSigner(), signerAddr, 'V2 signer preserved');
        assertEq(v5.budgetBoostStepPrice(), BOOST_PRICE, 'V3 price preserved');
        assertEq(v5.tripleCaptainPrice(), TC_PRICE, 'V5 price set');
        assertEq(v5.tripleCaptainSeason(), SEASON_1);
        assertEq(v5.owner(), owner);
    }
}
