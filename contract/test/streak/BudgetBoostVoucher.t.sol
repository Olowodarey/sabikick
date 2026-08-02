// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {StreakTestBase} from "./StreakTestBase.sol";
import {StreakAndQuizV2} from "../../src/legacy/StreakAndQuizV2.sol";
import {StreakAndQuizV3} from "../../src/legacy/StreakAndQuizV3.sol";
import {StreakAndQuizV4} from "../../src/legacy/StreakAndQuizV4.sol";
import {Upgrades} from "openzeppelin-foundry-upgrades/Upgrades.sol";

/// @notice Tests the V4 redeemable budget-boost voucher: a backend-signed voucher
///         grants one FREE +5% step, is single-use, expiry-bound, signer-checked,
///         and obeys the shared +15% cap.
contract BudgetBoostVoucherTest is StreakTestBase {
    StreakAndQuizV4 internal v4;

    uint256 internal constant SIGNER_PK = 0xB0B;
    address internal signerAddr;
    uint256 internal constant BOOST_PRICE = 0.5e18;

    bytes32 internal constant VOUCHER_TYPEHASH =
        keccak256('BudgetBoostVoucher(address user,uint256 nonce,uint256 deadline)');
    bytes32 internal constant DOMAIN_TYPEHASH =
        keccak256(
            'EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)'
        );

    event BudgetBoostRedeemed(
        address indexed user,
        uint256 indexed nonce,
        uint256 addedBps,
        uint256 totalBps
    );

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
        Upgrades.upgradeProxy(
            address(streak),
            'StreakAndQuizV4.sol',
            abi.encodeCall(StreakAndQuizV4.initializeV4, ())
        );
        v4 = StreakAndQuizV4(address(streak));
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
                address(v4)
            )
        );
    }

    function _signVoucher(
        uint256 pk,
        address user,
        uint256 nonce,
        uint256 deadline
    ) internal view returns (bytes memory) {
        bytes32 structHash = keccak256(abi.encode(VOUCHER_TYPEHASH, user, nonce, deadline));
        bytes32 digest = keccak256(abi.encodePacked('\x19\x01', _domainSeparator(), structHash));
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(pk, digest);
        return abi.encodePacked(r, s, v);
    }

    function _boost(address user) internal view returns (uint256) {
        return v4.budgetBoostBps(user);
    }

    // ---- happy path ------------------------------------------------------

    function test_Redeem_GrantsFivePercent() public {
        uint256 deadline = block.timestamp + 15 minutes;
        bytes memory sig = _signVoucher(SIGNER_PK, alice, 1, deadline);

        vm.expectEmit(true, true, false, true);
        emit BudgetBoostRedeemed(alice, 1, 500, 500);
        vm.prank(alice);
        v4.redeemBudgetBoost(1, deadline, sig);

        assertEq(_boost(alice), 500, '+5% from voucher');
        assertTrue(v4.budgetVoucherSpent(alice, 1), 'nonce marked spent');
    }

    function test_Redeem_MultipleNoncesStack() public {
        uint256 deadline = block.timestamp + 1 hours;
        vm.startPrank(alice);
        v4.redeemBudgetBoost(1, deadline, _signVoucher(SIGNER_PK, alice, 1, deadline));
        v4.redeemBudgetBoost(2, deadline, _signVoucher(SIGNER_PK, alice, 2, deadline));
        vm.stopPrank();
        assertEq(_boost(alice), 1000, 'two vouchers -> +10%');
    }

    // ---- guards ----------------------------------------------------------

    function test_Redeem_RevertsWhenExpired() public {
        uint256 deadline = block.timestamp + 10;
        bytes memory sig = _signVoucher(SIGNER_PK, alice, 1, deadline);
        vm.warp(deadline + 1);
        vm.prank(alice);
        vm.expectRevert(StreakAndQuizV4.VoucherExpired.selector);
        v4.redeemBudgetBoost(1, deadline, sig);
    }

    function test_Redeem_RevertsOnReusedNonce() public {
        uint256 deadline = block.timestamp + 1 hours;
        bytes memory sig = _signVoucher(SIGNER_PK, alice, 1, deadline);
        vm.startPrank(alice);
        v4.redeemBudgetBoost(1, deadline, sig);
        vm.expectRevert(StreakAndQuizV4.VoucherAlreadyRedeemed.selector);
        v4.redeemBudgetBoost(1, deadline, sig);
        vm.stopPrank();
    }

    function test_Redeem_RevertsOnBadSigner() public {
        uint256 attackerPk = 0xBAD;
        uint256 deadline = block.timestamp + 1 hours;
        bytes memory sig = _signVoucher(attackerPk, alice, 1, deadline);
        vm.prank(alice);
        vm.expectRevert(StreakAndQuizV4.InvalidVoucherSignature.selector);
        v4.redeemBudgetBoost(1, deadline, sig);
    }

    function test_Redeem_VoucherBoundToUser() public {
        // A voucher signed for alice can't be redeemed by bob (digest binds user).
        uint256 deadline = block.timestamp + 1 hours;
        bytes memory sig = _signVoucher(SIGNER_PK, alice, 1, deadline);
        vm.prank(bob);
        vm.expectRevert(StreakAndQuizV4.InvalidVoucherSignature.selector);
        v4.redeemBudgetBoost(1, deadline, sig);
    }

    // ---- shared cap ------------------------------------------------------

    function test_Redeem_RevertsAtCap() public {
        _fund(alice, 10e18);
        vm.startPrank(alice);
        v4.buyBudgetBoost();
        v4.buyBudgetBoost();
        v4.buyBudgetBoost(); // now at 1500 (cap)
        uint256 deadline = block.timestamp + 1 hours;
        vm.expectRevert(StreakAndQuizV3.BudgetBoostAtCap.selector);
        v4.redeemBudgetBoost(1, deadline, _signVoucher(SIGNER_PK, alice, 1, deadline));
        vm.stopPrank();
        assertFalse(v4.budgetVoucherSpent(alice, 1), 'voucher not burned at cap');
    }

    function test_Redeem_SharesCapWithBuy() public {
        _fund(alice, 10e18);
        uint256 deadline = block.timestamp + 1 hours;
        vm.startPrank(alice);
        v4.buyBudgetBoost(); // 500
        v4.buyBudgetBoost(); // 1000
        v4.redeemBudgetBoost(1, deadline, _signVoucher(SIGNER_PK, alice, 1, deadline)); // 1500 (cap)
        vm.stopPrank();
        assertEq(_boost(alice), 1500, 'voucher tops out at the shared cap');
    }

    // ---- upgrade preserved prior state -----------------------------------

    function test_Upgrade_PreservedV2V3State() public view {
        assertEq(v4.quizSigner(), signerAddr, 'V2 signer preserved');
        assertEq(v4.budgetBoostStepPrice(), BOOST_PRICE, 'V3 price preserved');
        assertEq(v4.owner(), owner);
    }
}
