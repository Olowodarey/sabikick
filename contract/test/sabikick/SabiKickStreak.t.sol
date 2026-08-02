// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test} from "forge-std/Test.sol";
import {Upgrades} from "openzeppelin-foundry-upgrades/Upgrades.sol";
import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import {SabiKickStreak} from "../../src/SabiKickStreak.sol";
import {MockERC20} from "../mocks/MockERC20.sol";

/// @dev A 6-decimal stablecoin mock (USDC-like) to test decimal scaling.
contract MockUSDC is ERC20 {
    constructor() ERC20("Mock USDC", "mUSDC") {}
    function decimals() public pure override returns (uint8) {
        return 6;
    }
    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }
}

/// @notice End-to-end tests for the consolidated {SabiKickStreak} contract —
///         one clean fixture exercising every merged feature (signed check-in,
///         milestones, quiz-ack, budget boost + sale gate + voucher, triple
///         captain, emergency transfer, recovery, rescue, admin).
contract SabiKickStreakTest is Test {
    SabiKickStreak internal sk;
    MockERC20 internal cusd;
    MockUSDC internal usdc; // 6-decimal accepted token

    uint256 internal constant SIGNER_PK = 0xB0B;
    address internal signer;

    address internal owner = address(this);
    address internal treasury = makeAddr("treasury");
    address internal alice = makeAddr("alice");
    address internal stranger = makeAddr("stranger");

    uint256 internal constant EMERGENCY_PRICE = 0.4e18;
    uint256 internal constant PENALTY_FEE = 1e18;
    uint256 internal constant BOOST_PRICE = 0.5e18;
    uint256 internal constant TC_PRICE = 1e18;
    uint256 internal constant RECOVERY_WINDOW = 3;
    uint256 internal constant BASE_DAY = 19_000;

    bytes32 internal constant CHECKIN_TYPEHASH =
        keccak256('CheckIn(address user,uint256 day,uint256 deadline)');
    bytes32 internal constant QUIZACK_TYPEHASH =
        keccak256('QuizAck(address user,uint256 day,uint256 deadline)');
    bytes32 internal constant VOUCHER_TYPEHASH =
        keccak256('BudgetBoostVoucher(address user,uint256 nonce,uint256 deadline)');

    function setUp() public {
        cusd = new MockERC20();
        usdc = new MockUSDC();
        signer = vm.addr(SIGNER_PK);

        address[] memory tokens = new address[](2);
        uint8[] memory decs = new uint8[](2);
        tokens[0] = address(cusd); decs[0] = 18;
        tokens[1] = address(usdc); decs[1] = 6;

        SabiKickStreak.InitParams memory p = SabiKickStreak.InitParams({
            initialOwner: owner,
            treasury: treasury,
            quizSigner: signer,
            acceptedTokens: tokens,
            acceptedDecimals: decs,
            emergencyTransferPrice: EMERGENCY_PRICE,
            penaltyFee: PENALTY_FEE,
            recoveryWindowDays: RECOVERY_WINDOW,
            budgetBoostStepPrice: BOOST_PRICE,
            tripleCaptainPrice: TC_PRICE,
            tripleCaptainSeason: 1,
            boostSaleOpen: false
        });
        address proxy = Upgrades.deployUUPSProxy(
            "SabiKickStreak.sol",
            abi.encodeCall(SabiKickStreak.initialize, (p))
        );
        sk = SabiKickStreak(proxy);
        vm.warp(_dayTs(BASE_DAY));
    }

    // ---- check-in + streak -----------------------------------------------

    function test_SignedCheckIn_BuildsStreak() public {
        _checkIn(alice, BASE_DAY);
        assertEq(_streak(alice), 1);
        _checkIn(alice, BASE_DAY + 1);
        assertEq(_streak(alice), 2);
    }

    function test_CheckIn_WrongSigner_Reverts() public {
        uint256 deadline = block.timestamp + 15 minutes;
        bytes memory sig = _sign(0xBAD, CHECKIN_TYPEHASH, alice, BASE_DAY, deadline);
        vm.prank(alice);
        vm.expectRevert(SabiKickStreak.InvalidQuizSignature.selector);
        sk.submitDailyQuiz(BASE_DAY, deadline, sig);
    }

    function test_CheckIn_Twice_Reverts() public {
        _checkIn(alice, BASE_DAY);
        uint256 deadline = block.timestamp + 15 minutes;
        bytes memory sig = _sign(SIGNER_PK, CHECKIN_TYPEHASH, alice, BASE_DAY, deadline);
        vm.prank(alice);
        vm.expectRevert(SabiKickStreak.AlreadyCheckedInToday.selector);
        sk.submitDailyQuiz(BASE_DAY, deadline, sig);
    }

    function test_Milestone14_ShieldPlusBudgetStep() public {
        _consecutive(alice, BASE_DAY, 14);
        assertEq(_streak(alice), 14);
        assertEq(_shields(alice), 1);
        assertEq(sk.budgetBoostBps(alice), 500); // +5% at day 14
    }

    function test_Milestones_StackBudgetToCap() public {
        _consecutive(alice, BASE_DAY, 60); // 14 + 30 + 60 → +15%
        assertEq(sk.budgetBoostBps(alice), 1500);
        assertGe(_vouchers(alice), 1); // vouchers granted at 30
    }

    // ---- quiz acknowledgement --------------------------------------------

    function test_QuizAck_StampsAndBlocksRepeat() public {
        uint256 deadline = block.timestamp + 15 minutes;
        bytes memory sig = _sign(SIGNER_PK, QUIZACK_TYPEHASH, alice, BASE_DAY, deadline);
        vm.prank(alice);
        sk.submitQuiz(BASE_DAY, deadline, sig);
        assertTrue(sk.quizzedToday(alice));
        assertEq(sk.quizzesCompleted(alice), 1);

        vm.prank(alice);
        vm.expectRevert(SabiKickStreak.AlreadyQuizzedToday.selector);
        sk.submitQuiz(BASE_DAY, deadline, sig);
    }

    // ---- budget boost sale gate ------------------------------------------

    function test_BuyBudgetBoost_RevertsWhenSaleClosed() public {
        _fund(alice, 10e18);
        vm.prank(alice);
        vm.expectRevert(SabiKickStreak.BoostSaleClosed.selector);
        sk.buyBudgetBoost(address(cusd));
    }

    function test_BuyBudgetBoost_WorksWhenSaleOpen() public {
        sk.setBoostSaleOpen(true);
        _fund(alice, 10e18);
        vm.prank(alice);
        sk.buyBudgetBoost(address(cusd));
        assertEq(sk.budgetBoostBps(alice), 500);
        assertEq(cusd.balanceOf(treasury), BOOST_PRICE);
    }

    function test_Pay_ScalesToTokenDecimals() public {
        // Same $0.50 price, paid in 6-dec USDC → 500000 units, not 0.5e18.
        sk.setBoostSaleOpen(true);
        usdc.mint(alice, 100e6);
        vm.prank(alice);
        usdc.approve(address(sk), type(uint256).max);
        vm.prank(alice);
        sk.buyBudgetBoost(address(usdc));
        assertEq(usdc.balanceOf(treasury), 500_000); // 0.5 USDC (6-dec)
        assertEq(sk.budgetBoostBps(alice), 500);
    }

    function test_Pay_RevertsOnUnacceptedToken() public {
        sk.setBoostSaleOpen(true);
        _fund(alice, 10e18);
        vm.prank(alice);
        vm.expectRevert(SabiKickStreak.TokenNotAccepted.selector);
        sk.buyBudgetBoost(address(0xDEAD));
    }

    function test_RedeemVoucher_GrantsFreeStep() public {
        uint256 nonce = 42;
        uint256 deadline = block.timestamp + 1 days;
        bytes memory sig = _sign(SIGNER_PK, VOUCHER_TYPEHASH, alice, nonce, deadline);
        vm.prank(alice);
        sk.redeemBudgetBoost(nonce, deadline, sig);
        assertEq(sk.budgetBoostBps(alice), 500);
        assertTrue(sk.budgetVoucherSpent(alice, nonce));

        vm.prank(alice);
        vm.expectRevert(SabiKickStreak.VoucherAlreadyRedeemed.selector);
        sk.redeemBudgetBoost(nonce, deadline, sig);
    }

    // ---- triple captain ---------------------------------------------------

    function test_ClaimFreeTripleCaptain_After30DayStreak() public {
        _consecutive(alice, BASE_DAY, 30);
        vm.prank(alice);
        sk.claimStreakTripleCaptain();
        assertEq(sk.tripleCaptainCredits(alice), 1);
        assertTrue(sk.tripleCaptainFreeClaimed(alice));
    }

    function test_BuyTripleCaptain_ChargesTreasury() public {
        _fund(alice, 10e18);
        vm.prank(alice);
        sk.buyTripleCaptain(address(cusd));
        assertEq(sk.tripleCaptainCredits(alice), 1);
        assertEq(cusd.balanceOf(treasury), TC_PRICE);
    }

    // ---- emergency transfer ----------------------------------------------

    function test_EmergencyTransfer_ChargesWhenNoVoucher() public {
        _fund(alice, 10e18);
        vm.prank(alice);
        sk.useEmergencyTransfer(address(cusd));
        assertEq(cusd.balanceOf(treasury), EMERGENCY_PRICE);
        assertEq(sk.emergencyUsedThisGameweek(alice), 1);
    }

    // ---- recovery ---------------------------------------------------------

    function test_RecoverStreak_RestoresForfeitedDays() public {
        _consecutive(alice, BASE_DAY, 5); // streak 5
        _checkIn(alice, BASE_DAY + 7); // gap → forfeits, streak resets to 1
        assertEq(_forfeited(alice), 5);

        _fund(alice, 10e18);
        vm.prank(alice);
        sk.recoverStreak(address(cusd));
        assertEq(_streak(alice), 6); // 1 + 5 restored
        assertEq(cusd.balanceOf(treasury), PENALTY_FEE);
    }

    // ---- rescue + admin ---------------------------------------------------

    function test_RescueTokens_SweepsErc20() public {
        cusd.mint(address(sk), 5e18); // stray tokens
        sk.rescueTokens(address(cusd), treasury, 5e18);
        assertEq(cusd.balanceOf(treasury), 5e18);
    }

    function test_OnlyOwner_Setters() public {
        vm.prank(stranger);
        vm.expectRevert();
        sk.setBoostSaleOpen(true);

        vm.prank(stranger);
        vm.expectRevert();
        sk.setBudgetBoostStepPrice(2e18);

        sk.setBudgetBoostStepPrice(2e18); // owner ok
        assertEq(sk.budgetBoostStepPrice(), 2e18);
    }

    // ---- helpers ----------------------------------------------------------

    function _dayTs(uint256 day) internal pure returns (uint256) {
        return day * 1 days + 12 hours;
    }

    function _domainSeparator() internal view returns (bytes32) {
        return keccak256(
            abi.encode(
                keccak256('EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)'),
                keccak256(bytes('SabiKick StreakAndQuiz')),
                keccak256(bytes('1')),
                block.chainid,
                address(sk)
            )
        );
    }

    function _sign(uint256 pk, bytes32 typehash, address user, uint256 a, uint256 b)
        internal
        view
        returns (bytes memory)
    {
        bytes32 structHash = keccak256(abi.encode(typehash, user, a, b));
        bytes32 digest = keccak256(abi.encodePacked('\x19\x01', _domainSeparator(), structHash));
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(pk, digest);
        return abi.encodePacked(r, s, v);
    }

    function _checkIn(address user, uint256 day) internal {
        vm.warp(_dayTs(day));
        uint256 deadline = block.timestamp + 15 minutes;
        bytes memory sig = _sign(SIGNER_PK, CHECKIN_TYPEHASH, user, day, deadline);
        vm.prank(user);
        sk.submitDailyQuiz(day, deadline, sig);
    }

    function _consecutive(address user, uint256 fromDay, uint256 count) internal {
        for (uint256 i = 0; i < count; i++) _checkIn(user, fromDay + i);
    }

    function _fund(address user, uint256 amount) internal {
        cusd.mint(user, amount);
        vm.prank(user);
        cusd.approve(address(sk), type(uint256).max);
    }

    function _streak(address u) internal view returns (uint256 s) { (s,,,,,,) = sk.users(u); }
    function _vouchers(address u) internal view returns (uint256 v) { (,,,v,,,) = sk.users(u); }
    function _shields(address u) internal view returns (uint256 sh) { (,,,,sh,,) = sk.users(u); }
    function _forfeited(address u) internal view returns (uint256 f) { (,,,,,f,) = sk.users(u); }
}
