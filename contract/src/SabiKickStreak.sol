// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Initializable} from "@openzeppelin/contracts-upgradeable/proxy/utils/Initializable.sol";
import {UUPSUpgradeable} from "@openzeppelin/contracts-upgradeable/proxy/utils/UUPSUpgradeable.sol";
import {OwnableUpgradeable} from "@openzeppelin/contracts-upgradeable/access/OwnableUpgradeable.sol";
import {EIP712Upgradeable} from "@openzeppelin/contracts-upgradeable/utils/cryptography/EIP712Upgradeable.sol";
import {ReentrancyGuardTransient} from "@openzeppelin/contracts/utils/ReentrancyGuardTransient.sol";
import {ECDSA} from "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";

/// @title SabiKickStreak
/// @notice The single, flattened SabiKick streak/quiz/fantasy-economy contract —
///         the consolidation of the testnet's StreakAndQuiz V1→V6 upgrade chain
///         into one clean, fresh-deploy contract for mainnet. It records daily
///         quiz-gated streaks and their milestone rewards, streak recovery,
///         emergency transfers, an on-chain quiz acknowledgement, the fantasy
///         squad-budget boost (paid + voucher + free milestone, one +15% cap), a
///         season-scoped Triple Captain entitlement, an admin sale gate for the
///         paid boost, and an owner token-rescue.
///
/// @dev    TIME MODEL — one global UTC clock. A "day" is `block.timestamp / 1 days`
///         (a fixed 86_400s window rolling over at 00:00 UTC). Per-user state is
///         keyed by address, so users never affect one another.
/// @dev    Upgradeable via UUPS. Deploy behind an ERC1967 proxy and transfer
///         ownership to a multisig on mainnet. Quiz answers/scores are graded
///         off-chain; on-chain calls carry no answer data.
contract SabiKickStreak is
    Initializable,
    UUPSUpgradeable,
    OwnableUpgradeable,
    EIP712Upgradeable,
    ReentrancyGuardTransient
{
    using SafeERC20 for IERC20;

    // ---------------------------------------------------------------------
    // Constants
    // ---------------------------------------------------------------------

    /// @notice Maximum number of free transfer vouchers a user may hold.
    uint256 public constant MAX_VOUCHERS = 4;
    /// @notice Hard cap on forfeited days a single lapse can recover.
    uint256 public constant MAX_RECOVERABLE_DAYS = 10;
    /// @notice Hard cap on total streak-days recovered within any 30-day window.
    uint256 public constant MAX_RECOVERY_PER_30_DAYS = 10;
    /// @notice Rolling look-back window (days) over which the recovery cap applies.
    uint256 public constant RECOVERY_LOOKBACK_DAYS = 30;
    /// @notice Hard cap on emergency transfers per gameweek per user.
    uint256 public constant MAX_EMERGENCY_PER_GAMEWEEK = 2;

    /// @notice Streak that unlocks a free paid-pool entry (handled off-chain).
    uint256 public constant MILESTONE_FREE_ENTRY = 7;
    /// @notice Streak that grants a shield (+ a budget step).
    uint256 public constant MILESTONE_SHIELD = 14;
    /// @notice Streak that credits vouchers (+ a budget step).
    uint256 public constant MILESTONE_VOUCHERS = 30;
    /// @notice Vouchers credited at the 30-day milestone (subject to the cap).
    uint256 public constant VOUCHERS_PER_MILESTONE = 2;
    /// @notice Streak that grants the final (third) budget step.
    uint256 public constant MILESTONE_BUDGET_MAX = 60;

    /// @notice Budget boost granted per milestone / purchase (5% in bps).
    uint256 public constant BOOST_STEP_BPS = 500;
    /// @notice Hard cap on total budget boost (+15%), shared by all earn paths.
    uint256 public constant MAX_BUDGET_BOOST_BPS = 1_500;

    /// @notice Max Triple Captain credits a manager may hold in one season.
    uint256 public constant MAX_TRIPLE_CAPTAIN = 2;
    /// @notice Streak length that entitles a free Triple Captain claim.
    uint256 public constant TRIPLE_CAPTAIN_STREAK = 30;

    /// @dev keccak256("CheckIn(address user,uint256 day,uint256 deadline)")
    bytes32 public constant CHECKIN_TYPEHASH =
        keccak256('CheckIn(address user,uint256 day,uint256 deadline)');
    /// @dev keccak256("BudgetBoostVoucher(address user,uint256 nonce,uint256 deadline)")
    bytes32 public constant BUDGET_VOUCHER_TYPEHASH =
        keccak256('BudgetBoostVoucher(address user,uint256 nonce,uint256 deadline)');
    /// @dev keccak256("QuizAck(address user,uint256 day,uint256 deadline)")
    bytes32 public constant QUIZACK_TYPEHASH =
        keccak256('QuizAck(address user,uint256 day,uint256 deadline)');

    // ---------------------------------------------------------------------
    // Storage
    // ---------------------------------------------------------------------

    /// @notice Per-user streak and reward state.
    struct UserData {
        uint256 currentStreak; // 0 == never checked in
        uint256 lastCheckInDay; // day-index of last check-in
        uint256 longestStreak; // best streak ever reached
        uint256 vouchers; // free transfer vouchers held (<= MAX_VOUCHERS)
        uint256 shields; // streak shields held
        uint256 forfeitedDays; // days available for recovery (<= MAX_RECOVERABLE_DAYS)
        uint256 lastForfeitDay; // day-index the last lapse was recorded
    }

    mapping(address user => UserData data) public users;

    /// @notice Emergency transfers used, keyed by user then gameweek number.
    mapping(address user => mapping(uint256 gameweek => uint256 used)) public emergencyUsed;

    /// @notice Per-user rolling log of recent recoveries (30-day cap enforcement).
    ///         Each of 10 slots packs `(dayIndex << 8) | daysRecovered`; 0 == empty.
    mapping(address user => uint256[10] log) private recoveryLog;

    /// @notice A stablecoin accepted for payment, with its own decimals. Every
    ///         accepted token is treated as $1-pegged, so a USD price converts
    ///         1:1 into token units (adjusting for decimals).
    struct PayToken {
        bool accepted;
        uint8 decimals;
    }

    /// @notice Accepted payment stablecoins (e.g. cUSD 18-dec, USDC 6-dec). Users
    ///         pay with whichever whitelisted token they hold; the $ price is the
    ///         same. Prices below are denominated in USD (18-dec, `1e18 == $1`).
    mapping(address token => PayToken cfg) public payTokens;
    /// @notice Address that receives penalty and payment flows.
    address public treasury;
    /// @notice Backend address whose signature authorizes check-ins / vouchers.
    address public quizSigner;
    /// @notice Optional trusted relayer that may submit check-ins for users.
    address public relayer;

    /// @notice Price (USD, 18-dec) of an emergency transfer when paid, not vouchered.
    uint256 public emergencyTransferPrice;
    /// @notice Fee (USD, 18-dec) charged to recover a broken streak.
    uint256 public penaltyFee;
    /// @notice Recovery window, in days, after a lapse during which recovery is allowed.
    uint256 public recoveryWindow;
    /// @notice Current on-chain gameweek number (advanced by the owner).
    uint256 public currentGameweek;

    /// @notice Per-user budget boost in bps (0..MAX_BUDGET_BOOST_BPS). Off-chain:
    ///         effective budget = base * (10000 + budgetBoostBps) / 10000.
    mapping(address user => uint256 bps) public budgetBoostBps;
    /// @notice Price (USD, 18-dec) of one +5% budget step when bought.
    uint256 public budgetBoostStepPrice;
    /// @notice Whether the PAID budget-boost sale is open (an admin "drop"). Free
    ///         grants ignore this.
    bool public boostSaleOpen;

    /// @notice Spent budget-boost voucher nonces per user (single-use replay guard).
    mapping(address user => mapping(uint256 nonce => bool spent)) public budgetVoucherSpent;

    /// @notice Price (USD, 18-dec) of one bought Triple Captain.
    uint256 public tripleCaptainPrice;
    /// @notice Current Triple Captain season epoch. Credits/flags only count when
    ///         their stored epoch equals this; owner bumps it to reset everyone.
    uint256 public tripleCaptainSeason;
    mapping(address user => uint256 season) private tcSeasonOf;
    mapping(address user => uint256 count) private tcCount;
    mapping(address user => uint256 season) private tcFreeClaimedSeason;

    /// @notice UTC day index of a user's last on-chain quiz acknowledgement.
    mapping(address user => uint256 day) public lastQuizDay;
    /// @notice Lifetime count of on-chain quiz acknowledgements per user.
    mapping(address user => uint256 count) public quizzesCompleted;

    /// @dev Reserved storage for future upgrades (single gap — fresh layout).
    uint256[50] private __gap;

    // ---------------------------------------------------------------------
    // Events
    // ---------------------------------------------------------------------

    event DailyCheckIn(address indexed user, uint256 newStreak, uint256 day);
    event MilestoneReached(address indexed user, uint256 milestone);
    event VouchersGranted(address indexed user, uint256 amount);
    event StreakRecovered(address indexed user, uint256 daysRestored);
    event EmergencyTransferUsed(address indexed user, bool paidWithVoucher);
    event GameweekAdvanced(uint256 newGameweek);
    event QuizCompleted(address indexed user, uint256 day, uint256 total);
    event BudgetBoostGranted(address indexed user, uint256 addedBps, uint256 totalBps);
    event BudgetBoostPurchased(address indexed user, uint256 addedBps, uint256 totalBps);
    event BudgetBoostRedeemed(address indexed user, uint256 indexed nonce, uint256 addedBps, uint256 totalBps);
    event TripleCaptainClaimed(address indexed user, uint256 total, uint256 season);
    event TripleCaptainPurchased(address indexed user, uint256 total, uint256 season);
    event BoostSaleUpdated(bool open);
    event TokensRescued(address indexed token, address indexed to, uint256 amount);
    // Config
    event PayTokenUpdated(address indexed token, bool accepted, uint8 decimals);
    event TreasuryUpdated(address indexed treasury);
    event QuizSignerUpdated(address indexed quizSigner);
    event RelayerUpdated(address indexed relayer);
    event EmergencyTransferPriceUpdated(uint256 price);
    event PenaltyFeeUpdated(uint256 fee);
    event RecoveryWindowUpdated(uint256 windowDays);
    event BudgetBoostStepPriceUpdated(uint256 price);
    event TripleCaptainPriceUpdated(uint256 price);
    event TripleCaptainSeasonUpdated(uint256 season);

    // ---------------------------------------------------------------------
    // Errors
    // ---------------------------------------------------------------------

    error ZeroAddress();
    error TokenNotAccepted();
    error TokenArityMismatch();
    error AlreadyCheckedInToday();
    error NothingToRecover();
    error RecoveryWindowExpired();
    error RecoveryMonthlyCapReached();
    error EmergencyLimitReached();
    error NotAuthorizedRelayer();
    error InvalidQuizSignature();
    error SignatureExpired();
    error WrongDay();
    error AlreadyQuizzedToday();
    error QuizAckExpired();
    error WrongQuizDay();
    error InvalidQuizAckSignature();
    error BudgetBoostAtCap();
    error BoostSaleClosed();
    error VoucherExpired();
    error VoucherAlreadyRedeemed();
    error InvalidVoucherSignature();
    error TripleCaptainAtCap();
    error StreakTooShort();
    error FreeTripleCaptainAlreadyClaimed();
    error RescueFailed();

    // ---------------------------------------------------------------------
    // Initialization
    // ---------------------------------------------------------------------

    /// @dev All one-time init params, grouped to keep `initialize` tidy.
    ///      `acceptedTokens`/`acceptedDecimals` are parallel arrays of the
    ///      stablecoins to accept from day one (e.g. [cUSD, USDC], [18, 6]).
    ///      Prices are USD, 18-dec (`1e18 == $1`).
    struct InitParams {
        address initialOwner;
        address treasury;
        address quizSigner;
        address[] acceptedTokens;
        uint8[] acceptedDecimals;
        uint256 emergencyTransferPrice;
        uint256 penaltyFee;
        uint256 recoveryWindowDays;
        uint256 budgetBoostStepPrice;
        uint256 tripleCaptainPrice;
        uint256 tripleCaptainSeason;
        bool boostSaleOpen;
    }

    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() {
        _disableInitializers();
    }

    /// @notice Initializes the proxy (replaces the constructor). Sets every piece
    ///         of config in one call — this is a fresh deployment, not an upgrade.
    function initialize(InitParams calldata p) external initializer {
        if (
            p.initialOwner == address(0) ||
            p.treasury == address(0) ||
            p.quizSigner == address(0)
        ) {
            revert ZeroAddress();
        }
        if (
            p.acceptedTokens.length == 0 ||
            p.acceptedTokens.length != p.acceptedDecimals.length
        ) {
            revert TokenArityMismatch();
        }

        __Ownable_init(p.initialOwner);
        __EIP712_init('SabiKick StreakAndQuiz', '1');

        for (uint256 i = 0; i < p.acceptedTokens.length; i++) {
            address token = p.acceptedTokens[i];
            if (token == address(0)) revert ZeroAddress();
            payTokens[token] = PayToken(true, p.acceptedDecimals[i]);
            emit PayTokenUpdated(token, true, p.acceptedDecimals[i]);
        }

        treasury = p.treasury;
        quizSigner = p.quizSigner;
        emergencyTransferPrice = p.emergencyTransferPrice;
        penaltyFee = p.penaltyFee;
        recoveryWindow = p.recoveryWindowDays;
        currentGameweek = 1;
        budgetBoostStepPrice = p.budgetBoostStepPrice;
        tripleCaptainPrice = p.tripleCaptainPrice;
        // Force season >= 1 so a zeroed flag never reads as "claimed".
        tripleCaptainSeason = p.tripleCaptainSeason == 0 ? 1 : p.tripleCaptainSeason;
        boostSaleOpen = p.boostSaleOpen;
    }

    // ---------------------------------------------------------------------
    // Daily check-in (streak) + quiz acknowledgement
    // ---------------------------------------------------------------------

    /// @notice Stamp today's participation, authorized by a backend signature.
    /// @param day       UTC day index the signature is for; must equal today.
    /// @param deadline  Unix time after which the signature is no longer valid.
    /// @param signature EIP-712 signature over (msg.sender, day, deadline) by
    ///                  `quizSigner`, issued by the backend after a real quiz.
    function submitDailyQuiz(uint256 day, uint256 deadline, bytes calldata signature) external {
        if (block.timestamp > deadline) revert SignatureExpired();
        if (day != block.timestamp / 1 days) revert WrongDay();

        bytes32 digest = _hashTypedDataV4(
            keccak256(abi.encode(CHECKIN_TYPEHASH, msg.sender, day, deadline))
        );
        address signer = ECDSA.recover(digest, signature);
        if (signer == address(0) || signer != quizSigner) revert InvalidQuizSignature();

        _checkIn(msg.sender);
    }

    /// @notice Stamp participation on behalf of a user. Relayer-only (gasless UX).
    function submitDailyQuizFor(address user) external {
        if (msg.sender != relayer) revert NotAuthorizedRelayer();
        _checkIn(user);
    }

    /// @notice Stamp that the caller finished today's quiz — a second, independent
    ///         signature from the streak check-in. Carries NO answer/score data.
    function submitQuiz(uint256 day, uint256 deadline, bytes calldata signature) external {
        if (block.timestamp > deadline) revert QuizAckExpired();
        if (day != block.timestamp / 1 days) revert WrongQuizDay();
        if (lastQuizDay[msg.sender] == day) revert AlreadyQuizzedToday();

        bytes32 digest = _hashTypedDataV4(
            keccak256(abi.encode(QUIZACK_TYPEHASH, msg.sender, day, deadline))
        );
        address signer = ECDSA.recover(digest, signature);
        if (signer == address(0) || signer != quizSigner) revert InvalidQuizAckSignature();

        lastQuizDay[msg.sender] = day;
        uint256 total = ++quizzesCompleted[msg.sender];
        emit QuizCompleted(msg.sender, day, total);
    }

    /// @dev Core check-in logic. Derives the day from the contract clock.
    function _checkIn(address user) internal {
        uint256 today = block.timestamp / 1 days;
        UserData storage u = users[user];

        if (u.currentStreak == 0) {
            u.currentStreak = 1;
        } else if (u.lastCheckInDay == today) {
            revert AlreadyCheckedInToday();
        } else if (today == u.lastCheckInDay + 1) {
            u.currentStreak += 1;
            _applyMilestones(user, u);
        } else {
            uint256 lostStreak = u.currentStreak;
            uint256 recoverable = lostStreak > MAX_RECOVERABLE_DAYS ? MAX_RECOVERABLE_DAYS : lostStreak;
            u.forfeitedDays = recoverable;
            u.lastForfeitDay = today;
            u.currentStreak = 1;
        }

        u.lastCheckInDay = today;
        if (u.currentStreak > u.longestStreak) u.longestStreak = u.currentStreak;

        emit DailyCheckIn(user, u.currentStreak, today);
    }

    /// @dev Grants milestone rewards when a streak reaches a threshold: a shield
    ///      at 14, vouchers at 30, and a free +5% budget step at 14/30/60. All
    ///      grants clamp to their caps, so re-hitting a milestone can never exceed.
    function _applyMilestones(address user, UserData storage u) internal {
        uint256 streak = u.currentStreak;

        if (streak == MILESTONE_FREE_ENTRY) {
            emit MilestoneReached(user, MILESTONE_FREE_ENTRY);
        } else if (streak == MILESTONE_SHIELD) {
            u.shields += 1;
            emit MilestoneReached(user, MILESTONE_SHIELD);
            _grantBudgetBoost(user, BOOST_STEP_BPS);
        } else if (streak == MILESTONE_VOUCHERS) {
            uint256 balanceBefore = u.vouchers;
            uint256 credited = balanceBefore + VOUCHERS_PER_MILESTONE;
            if (credited > MAX_VOUCHERS) credited = MAX_VOUCHERS;
            u.vouchers = credited;
            emit MilestoneReached(user, MILESTONE_VOUCHERS);
            uint256 added = credited - balanceBefore;
            if (added > 0) emit VouchersGranted(user, added);
            _grantBudgetBoost(user, BOOST_STEP_BPS);
        } else if (streak == MILESTONE_BUDGET_MAX) {
            _grantBudgetBoost(user, BOOST_STEP_BPS);
        }
    }

    // ---------------------------------------------------------------------
    // Streak recovery
    // ---------------------------------------------------------------------

    /// @notice Restore forfeited streak-days for a fee, subject to the per-lapse
    ///         and trailing-30-day caps. Partial when the monthly budget is smaller
    ///         than the forfeited amount.
    /// @param token The accepted stablecoin to pay the penalty fee in.
    function recoverStreak(address token) external nonReentrant {
        UserData storage u = users[msg.sender];

        uint256 requested = u.forfeitedDays;
        if (requested == 0) revert NothingToRecover();

        uint256 today = block.timestamp / 1 days;
        if (today - u.lastForfeitDay > recoveryWindow) revert RecoveryWindowExpired();

        uint256[10] storage log = recoveryLog[msg.sender];
        uint256 liveSum;
        uint256 freeSlot = type(uint256).max;
        for (uint256 i = 0; i < 10; i++) {
            uint256 entry = log[i];
            uint256 amount = entry & 0xff;
            uint256 day = entry >> 8;
            if (amount != 0 && day + RECOVERY_LOOKBACK_DAYS > today) {
                liveSum += amount;
            } else {
                if (entry != 0) log[i] = 0;
                if (freeSlot == type(uint256).max) freeSlot = i;
            }
        }
        if (liveSum >= MAX_RECOVERY_PER_30_DAYS) revert RecoveryMonthlyCapReached();

        uint256 allowed = MAX_RECOVERY_PER_30_DAYS - liveSum;
        uint256 granted = requested < allowed ? requested : allowed;

        log[freeSlot] = (today << 8) | granted;
        u.forfeitedDays = requested - granted;
        u.currentStreak += granted;
        if (u.currentStreak > u.longestStreak) u.longestStreak = u.currentStreak;

        _pay(token, penaltyFee);

        emit StreakRecovered(msg.sender, granted);
    }

    /// @notice Streak-days already recovered by `user` within the trailing 30 days.
    function recoveryUsedInWindow(address user) public view returns (uint256 liveSum) {
        uint256 today = block.timestamp / 1 days;
        uint256[10] storage log = recoveryLog[user];
        for (uint256 i = 0; i < 10; i++) {
            uint256 entry = log[i];
            uint256 amount = entry & 0xff;
            uint256 day = entry >> 8;
            if (amount != 0 && day + RECOVERY_LOOKBACK_DAYS > today) liveSum += amount;
        }
    }

    /// @notice Streak-days `user` can still recover within the trailing 30 days.
    function recoveryRemainingInWindow(address user) external view returns (uint256) {
        uint256 used = recoveryUsedInWindow(user);
        return used >= MAX_RECOVERY_PER_30_DAYS ? 0 : MAX_RECOVERY_PER_30_DAYS - used;
    }

    // ---------------------------------------------------------------------
    // Emergency transfer settlement
    // ---------------------------------------------------------------------

    /// @notice Spend one voucher if available, otherwise charge cUSD. Capped at
    ///         `MAX_EMERGENCY_PER_GAMEWEEK` per user per gameweek.
    /// @param token The accepted stablecoin to charge if no voucher is spent.
    function useEmergencyTransfer(address token) external nonReentrant {
        uint256 gw = currentGameweek;
        uint256 used = emergencyUsed[msg.sender][gw];
        if (used >= MAX_EMERGENCY_PER_GAMEWEEK) revert EmergencyLimitReached();

        UserData storage u = users[msg.sender];
        emergencyUsed[msg.sender][gw] = used + 1;

        bool paidWithVoucher;
        if (u.vouchers > 0) {
            u.vouchers -= 1;
            paidWithVoucher = true;
        }
        if (!paidWithVoucher) _pay(token, emergencyTransferPrice);

        emit EmergencyTransferUsed(msg.sender, paidWithVoucher);
    }

    // ---------------------------------------------------------------------
    // Fantasy squad-budget boost
    // ---------------------------------------------------------------------

    /// @notice Buy one +5% budget step with cUSD — only while the sale is open.
    ///         Reverts at the +15% cap.
    /// @param token The accepted stablecoin to pay the step price in.
    function buyBudgetBoost(address token) external nonReentrant {
        if (!boostSaleOpen) revert BoostSaleClosed();
        uint256 cur = budgetBoostBps[msg.sender];
        if (cur >= MAX_BUDGET_BOOST_BPS) revert BudgetBoostAtCap();

        uint256 next = cur + BOOST_STEP_BPS;
        if (next > MAX_BUDGET_BOOST_BPS) next = MAX_BUDGET_BOOST_BPS;
        budgetBoostBps[msg.sender] = next;

        _pay(token, budgetBoostStepPrice);

        emit BudgetBoostPurchased(msg.sender, next - cur, next);
    }

    /// @notice Redeem a backend-signed voucher for one FREE +5% budget step.
    function redeemBudgetBoost(uint256 nonce, uint256 deadline, bytes calldata signature) external nonReentrant {
        if (block.timestamp > deadline) revert VoucherExpired();
        if (budgetVoucherSpent[msg.sender][nonce]) revert VoucherAlreadyRedeemed();
        if (budgetBoostBps[msg.sender] >= MAX_BUDGET_BOOST_BPS) revert BudgetBoostAtCap();

        bytes32 digest = _hashTypedDataV4(
            keccak256(abi.encode(BUDGET_VOUCHER_TYPEHASH, msg.sender, nonce, deadline))
        );
        address signer = ECDSA.recover(digest, signature);
        if (signer == address(0) || signer != quizSigner) revert InvalidVoucherSignature();

        budgetVoucherSpent[msg.sender][nonce] = true;
        uint256 before = budgetBoostBps[msg.sender];
        _grantBudgetBoost(msg.sender, BOOST_STEP_BPS);
        emit BudgetBoostRedeemed(msg.sender, nonce, budgetBoostBps[msg.sender] - before, budgetBoostBps[msg.sender]);
    }

    /// @dev Credit a free budget boost, clamped to the cap.
    function _grantBudgetBoost(address user, uint256 addBps) internal {
        uint256 cur = budgetBoostBps[user];
        if (cur >= MAX_BUDGET_BOOST_BPS) return;
        uint256 next = cur + addBps;
        if (next > MAX_BUDGET_BOOST_BPS) next = MAX_BUDGET_BOOST_BPS;
        budgetBoostBps[user] = next;
        emit BudgetBoostGranted(user, next - cur, next);
    }

    // ---------------------------------------------------------------------
    // Triple Captain
    // ---------------------------------------------------------------------

    /// @notice Triple Captain credits `user` holds this season (0..2).
    function tripleCaptainCredits(address user) public view returns (uint256) {
        return tcSeasonOf[user] == tripleCaptainSeason ? tcCount[user] : 0;
    }

    /// @notice Whether `user` already claimed their free (streak) Triple Captain.
    function tripleCaptainFreeClaimed(address user) public view returns (bool) {
        return tcFreeClaimedSeason[user] == tripleCaptainSeason;
    }

    /// @notice Claim your FREE Triple Captain — earned by a 30-day streak. Once per
    ///         season, and only below the shared 2-credit cap.
    function claimStreakTripleCaptain() external {
        if (users[msg.sender].longestStreak < TRIPLE_CAPTAIN_STREAK) revert StreakTooShort();
        if (tripleCaptainFreeClaimed(msg.sender)) revert FreeTripleCaptainAlreadyClaimed();
        uint256 cur = tripleCaptainCredits(msg.sender);
        if (cur >= MAX_TRIPLE_CAPTAIN) revert TripleCaptainAtCap();

        tcFreeClaimedSeason[msg.sender] = tripleCaptainSeason;
        _creditTripleCaptain(msg.sender, cur + 1);
        emit TripleCaptainClaimed(msg.sender, cur + 1, tripleCaptainSeason);
    }

    /// @notice Buy one Triple Captain with cUSD. Reverts at the 2-credit season cap.
    /// @param token The accepted stablecoin to pay the price in.
    function buyTripleCaptain(address token) external nonReentrant {
        uint256 cur = tripleCaptainCredits(msg.sender);
        if (cur >= MAX_TRIPLE_CAPTAIN) revert TripleCaptainAtCap();

        _creditTripleCaptain(msg.sender, cur + 1);
        _pay(token, tripleCaptainPrice);
        emit TripleCaptainPurchased(msg.sender, cur + 1, tripleCaptainSeason);
    }

    /// @dev Pull `usdPrice` (USD, 18-dec) worth of an accepted stablecoin from the
    ///      caller to the treasury, converting 1:1 into the token's own decimals.
    ///      No-op when the price is 0 (e.g. a free config).
    function _pay(address token, uint256 usdPrice) internal {
        if (usdPrice == 0) return;
        PayToken memory t = payTokens[token];
        if (!t.accepted) revert TokenNotAccepted();
        uint256 amount = (usdPrice * (10 ** t.decimals)) / 1e18;
        IERC20(token).safeTransferFrom(msg.sender, treasury, amount);
    }

    /// @dev Store `count` credits for `user` against the current season epoch.
    function _creditTripleCaptain(address user, uint256 count) private {
        tcCount[user] = count;
        tcSeasonOf[user] = tripleCaptainSeason;
    }

    // ---------------------------------------------------------------------
    // Views
    // ---------------------------------------------------------------------

    /// @notice Current day-index derived from the contract clock.
    function currentDay() external view returns (uint256) {
        return block.timestamp / 1 days;
    }

    /// @notice Emergency transfers `user` has used in the current gameweek.
    function emergencyUsedThisGameweek(address user) external view returns (uint256) {
        return emergencyUsed[user][currentGameweek];
    }

    /// @notice Whether `user` has acknowledged today's quiz on-chain.
    function quizzedToday(address user) external view returns (bool) {
        return lastQuizDay[user] == block.timestamp / 1 days;
    }

    // ---------------------------------------------------------------------
    // Admin / config (owner-only)
    // ---------------------------------------------------------------------

    /// @notice Add, update, or remove an accepted payment stablecoin. `decimals`
    ///         must be the token's real decimals (e.g. 18 for cUSD, 6 for USDC).
    ///         Set `accepted=false` to stop accepting a token.
    function setPayToken(address token, bool accepted, uint8 decimals) external onlyOwner {
        if (token == address(0)) revert ZeroAddress();
        payTokens[token] = PayToken(accepted, decimals);
        emit PayTokenUpdated(token, accepted, decimals);
    }

    function setTreasury(address treasury_) external onlyOwner {
        if (treasury_ == address(0)) revert ZeroAddress();
        treasury = treasury_;
        emit TreasuryUpdated(treasury_);
    }

    function setQuizSigner(address quizSigner_) external onlyOwner {
        if (quizSigner_ == address(0)) revert ZeroAddress();
        quizSigner = quizSigner_;
        emit QuizSignerUpdated(quizSigner_);
    }

    function setRelayer(address relayer_) external onlyOwner {
        relayer = relayer_;
        emit RelayerUpdated(relayer_);
    }

    function setEmergencyTransferPrice(uint256 price) external onlyOwner {
        emergencyTransferPrice = price;
        emit EmergencyTransferPriceUpdated(price);
    }

    function setPenaltyFee(uint256 fee) external onlyOwner {
        penaltyFee = fee;
        emit PenaltyFeeUpdated(fee);
    }

    function setRecoveryWindow(uint256 windowDays) external onlyOwner {
        recoveryWindow = windowDays;
        emit RecoveryWindowUpdated(windowDays);
    }

    function setBudgetBoostStepPrice(uint256 price) external onlyOwner {
        budgetBoostStepPrice = price;
        emit BudgetBoostStepPriceUpdated(price);
    }

    function setBoostSaleOpen(bool open) external onlyOwner {
        boostSaleOpen = open;
        emit BoostSaleUpdated(open);
    }

    function setTripleCaptainPrice(uint256 price) external onlyOwner {
        tripleCaptainPrice = price;
        emit TripleCaptainPriceUpdated(price);
    }

    /// @notice Open a new Triple Captain season — resets everyone's credits and
    ///         free-claim flags by advancing the epoch. Owner only.
    function setTripleCaptainSeason(uint256 season) external onlyOwner {
        tripleCaptainSeason = season == 0 ? 1 : season;
        emit TripleCaptainSeasonUpdated(tripleCaptainSeason);
    }

    /// @notice Advances the gameweek, resetting per-user emergency allowances.
    function advanceGameweek() external onlyOwner {
        currentGameweek += 1;
        emit GameweekAdvanced(currentGameweek);
    }

    /// @notice Sweep tokens (or native CELO) accidentally sent here. Fees route
    ///         straight to `treasury`, so nothing accrues in normal use.
    /// @param token ERC-20 to rescue, or `address(0)` for native CELO. NOTE: CELO
    ///        also exists as an ERC-20 (0x471E…); pass that address for ERC-20-CELO.
    function rescueTokens(address token, address to, uint256 amount) external onlyOwner {
        if (to == address(0)) revert ZeroAddress();
        if (token == address(0)) {
            (bool ok, ) = to.call{value: amount}('');
            if (!ok) revert RescueFailed();
        } else {
            IERC20(token).safeTransfer(to, amount);
        }
        emit TokensRescued(token, to, amount);
    }

    // ---------------------------------------------------------------------
    // UUPS
    // ---------------------------------------------------------------------

    function _authorizeUpgrade(address newImplementation) internal override onlyOwner {}
}
