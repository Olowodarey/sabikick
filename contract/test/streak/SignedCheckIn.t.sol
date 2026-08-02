// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {StreakTestBase} from "./StreakTestBase.sol";
import {StreakAndQuizV2} from "../../src/legacy/StreakAndQuizV2.sol";
import {Upgrades} from "openzeppelin-foundry-upgrades/Upgrades.sol";

/// @notice Tests for the V2 signature-gated daily check-in.
contract SignedCheckInTest is StreakTestBase {
    StreakAndQuizV2 internal v2;

    uint256 internal constant SIGNER_PK = 0xB0B;
    address internal signerAddr;

    bytes32 internal constant CHECKIN_TYPEHASH =
        keccak256('CheckIn(address user,uint256 day,uint256 deadline)');
    bytes32 internal constant DOMAIN_TYPEHASH =
        keccak256(
            'EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)'
        );

    function setUp() public override {
        super.setUp(); // deploys V1 proxy
        signerAddr = vm.addr(SIGNER_PK);
        Upgrades.upgradeProxy(
            address(streak),
            'StreakAndQuizV2.sol',
            abi.encodeCall(StreakAndQuizV2.initializeV2, (signerAddr))
        );
        v2 = StreakAndQuizV2(address(streak));
        vm.warp(_dayTs(BASE_DAY));
    }

    // ---- signing helpers -------------------------------------------------

    function _domainSeparator() internal view returns (bytes32) {
        return
            keccak256(
                abi.encode(
                    DOMAIN_TYPEHASH,
                    keccak256(bytes('SabiKick StreakAndQuiz')),
                    keccak256(bytes('1')),
                    block.chainid,
                    address(v2)
                )
            );
    }

    function _sign(
        uint256 pk,
        address user,
        uint256 day,
        uint256 deadline
    ) internal view returns (bytes memory) {
        bytes32 structHash = keccak256(
            abi.encode(CHECKIN_TYPEHASH, user, day, deadline)
        );
        bytes32 digest = keccak256(
            abi.encodePacked('\x19\x01', _domainSeparator(), structHash)
        );
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(pk, digest);
        return abi.encodePacked(r, s, v);
    }

    function _today() internal view returns (uint256) {
        return block.timestamp / 1 days;
    }

    // ---- tests -----------------------------------------------------------

    function test_ValidSignature_ChecksIn() public {
        uint256 day = _today();
        uint256 deadline = block.timestamp + 15 minutes;
        bytes memory sig = _sign(SIGNER_PK, alice, day, deadline);

        vm.prank(alice);
        v2.submitDailyQuiz(day, deadline, sig);
        assertEq(_streak(alice), 1);
    }

    function test_OpenCheckIn_Disabled() public {
        vm.prank(alice);
        vm.expectRevert(StreakAndQuizV2.UseSignedCheckIn.selector);
        v2.submitDailyQuiz();
    }

    function test_WrongSigner_Reverts() public {
        uint256 day = _today();
        uint256 deadline = block.timestamp + 15 minutes;
        // Signed by an attacker key, not the quizSigner.
        bytes memory sig = _sign(0xBAD, alice, day, deadline);

        vm.prank(alice);
        vm.expectRevert(StreakAndQuizV2.InvalidQuizSignature.selector);
        v2.submitDailyQuiz(day, deadline, sig);
    }

    function test_SignatureForOtherUser_Reverts() public {
        // Signature is bound to bob; alice can't use it (recovers signer over
        // alice's address -> mismatch).
        uint256 day = _today();
        uint256 deadline = block.timestamp + 15 minutes;
        bytes memory sig = _sign(SIGNER_PK, bob, day, deadline);

        vm.prank(alice);
        vm.expectRevert(StreakAndQuizV2.InvalidQuizSignature.selector);
        v2.submitDailyQuiz(day, deadline, sig);
    }

    function test_Expired_Reverts() public {
        uint256 day = _today();
        uint256 deadline = block.timestamp - 1; // already past
        bytes memory sig = _sign(SIGNER_PK, alice, day, deadline);

        vm.prank(alice);
        vm.expectRevert(StreakAndQuizV2.SignatureExpired.selector);
        v2.submitDailyQuiz(day, deadline, sig);
    }

    function test_WrongDay_Reverts() public {
        uint256 day = _today() + 1; // not today
        uint256 deadline = block.timestamp + 15 minutes;
        bytes memory sig = _sign(SIGNER_PK, alice, day, deadline);

        vm.prank(alice);
        vm.expectRevert(StreakAndQuizV2.WrongDay.selector);
        v2.submitDailyQuiz(day, deadline, sig);
    }

    function test_CannotReplayNextDay() public {
        // Long deadline so the replay is blocked by day-binding, not expiry.
        uint256 day = _today();
        uint256 deadline = block.timestamp + 2 days;
        bytes memory sig = _sign(SIGNER_PK, alice, day, deadline);

        vm.prank(alice);
        v2.submitDailyQuiz(day, deadline, sig);
        assertEq(_streak(alice), 1);

        // Next day: yesterday's signature is still un-expired but is bound to
        // yesterday's day index, so it no longer matches today.
        vm.warp(_dayTs(BASE_DAY + 1));
        vm.prank(alice);
        vm.expectRevert(StreakAndQuizV2.WrongDay.selector);
        v2.submitDailyQuiz(day, deadline, sig);
    }

    function test_ConsecutiveSignedCheckIns_BuildStreak() public {
        for (uint256 i = 0; i < 3; i++) {
            vm.warp(_dayTs(BASE_DAY + i));
            uint256 day = _today();
            uint256 deadline = block.timestamp + 15 minutes;
            bytes memory sig = _sign(SIGNER_PK, alice, day, deadline);
            vm.prank(alice);
            v2.submitDailyQuiz(day, deadline, sig);
        }
        assertEq(_streak(alice), 3);
    }

    function test_SetQuizSigner_RotatesAuthority() public {
        uint256 newPk = 0xC0DE;
        address newSigner = vm.addr(newPk);
        v2.setQuizSigner(newSigner);
        assertEq(v2.quizSigner(), newSigner);

        uint256 day = _today();
        uint256 deadline = block.timestamp + 15 minutes;

        // Old signer no longer works.
        vm.prank(alice);
        vm.expectRevert(StreakAndQuizV2.InvalidQuizSignature.selector);
        v2.submitDailyQuiz(day, deadline, _sign(SIGNER_PK, alice, day, deadline));

        // New signer does.
        vm.prank(alice);
        v2.submitDailyQuiz(day, deadline, _sign(newPk, alice, day, deadline));
        assertEq(_streak(alice), 1);
    }

    function test_SetQuizSigner_OnlyOwner() public {
        vm.prank(bob);
        vm.expectRevert();
        v2.setQuizSigner(bob);
    }
}
