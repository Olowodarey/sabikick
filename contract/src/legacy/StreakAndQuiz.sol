// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Initializable} from "@openzeppelin/contracts-upgradeable/proxy/utils/Initializable.sol";
import {UUPSUpgradeable} from "@openzeppelin/contracts-upgradeable/proxy/utils/UUPSUpgradeable.sol";
import {OwnableUpgradeable} from "@openzeppelin/contracts-upgradeable/access/OwnableUpgradeable.sol";
import {ReentrancyGuardTransient} from "@openzeppelin/contracts/utils/ReentrancyGuardTransient.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";

/// @title StreakAndQuiz
/// @notice Records daily quiz participation and manages on-chain streaks for
///         SabiKick. Quiz answers and scores are graded entirely off-chain;
///         the on-chain call is a pure participation stamp (no answer data)
///         that lets this contract manage the streak, its milestone rewards,
///         streak recovery, and emergency-transfer settlement.
/// @dev    Upgradeable via the UUPS proxy pattern. Uses classic inherited
///         storage plus a `__gap` for forward compatibility.
/// @dev    TIME MODEL — one global UTC clock for all users. A "day" is the
///         integer bucket `block.timestamp / 1 days`, i.e. a fixed 86_400-second
///         window that rolls over at 00:00 UTC (= 01:00 WAT). It is NOT a
///         per-user rolling 24h since last action. The day-counter is shared by
///         everyone, but each user's streak/recovery state is keyed by address,
///         so users never affect one another. All windows (streak, the 3-day
///         recovery window, the 30-day recovery cap) are measured in these UTC
///         day units.
/// @dev Reentrancy protection uses OpenZeppelin's transient-storage guard
///      ({ReentrancyGuardTransient}), which is stateless (EIP-1153) and needs
///      no initializer, making it safe under the UUPS proxy pattern.
contract StreakAndQuiz is
    Initializable,
    UUPSUpgradeable,
    OwnableUpgradeable,
    ReentrancyGuardTransient
{
    using SafeERC20 for IERC20;

    // ---------------------------------------------------------------------
    // Constants (no storage slots)
    // ---------------------------------------------------------------------

    /// @notice Maximum number of free transfer vouchers a user may hold.
    uint256 public constant MAX_VOUCHERS = 4;
    /// @notice Hard cap on the number of forfeited days a single lapse can recover.
    uint256 public constant MAX_RECOVERABLE_DAYS = 10;
    /// @notice Hard cap on total streak-days recovered within any 30-day window.
    uint256 public constant MAX_RECOVERY_PER_30_DAYS = 10;
    /// @notice Rolling look-back window (in days) over which the recovery cap applies.
    uint256 public constant RECOVERY_LOOKBACK_DAYS = 30;
    /// @notice Hard cap on emergency transfers per gameweek per user.
    uint256 public constant MAX_EMERGENCY_PER_GAMEWEEK = 2;

    /// @notice Streak length that unlocks a free paid-pool entry (off-chain).
    uint256 public constant MILESTONE_FREE_ENTRY = 7;
    /// @notice Streak length that grants a streak shield.
    uint256 public constant MILESTONE_SHIELD = 14;
    /// @notice Streak length that credits free transfer vouchers.
    uint256 public constant MILESTONE_VOUCHERS = 30;
    /// @notice Vouchers credited at the 30-day milestone (subject to the cap).
    uint256 public constant VOUCHERS_PER_MILESTONE = 2;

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
    mapping(address user => mapping(uint256 gameweek => uint256 used))
        public emergencyUsed;

    /// @notice cUSD token used for all payments.
    IERC20 public cusd;
    /// @notice Address that receives penalty and emergency-transfer payments.
    address public treasury;
    /// @notice Price (in cUSD) of an emergency transfer when paid, not vouchered.
    uint256 public emergencyTransferPrice;
    /// @notice Fee (in cUSD) charged to recover a broken streak.
    uint256 public penaltyFee;
    /// @notice Recovery window, in days, after a lapse during which recovery is allowed.
    uint256 public recoveryWindow;
    /// @notice Current on-chain gameweek number (advanced by the owner).
    uint256 public currentGameweek;
    /// @notice Optional trusted relayer that may submit check-ins for users.
    address public relayer;

    /// @notice Per-user rolling log of recent streak recoveries, used to enforce
    ///         the 30-day recovery cap. Each of the 10 slots packs one record as
    ///         `(dayIndex << 8) | daysRecovered`; a zero slot is empty. Ten slots
    ///         suffice because live records each restore >= 1 day and their sum is
    ///         capped at MAX_RECOVERY_PER_30_DAYS (10).
    mapping(address user => uint256[10] log) private recoveryLog;

    /// @dev Reserved storage to allow layout changes in future upgrades.
    ///      Reduced from 50 to 49 to account for the `recoveryLog` mapping slot.
    uint256[49] private __gap;

    // ---------------------------------------------------------------------
    // Events
    // ---------------------------------------------------------------------

    event DailyCheckIn(address indexed user, uint256 newStreak, uint256 day);
    event MilestoneReached(address indexed user, uint256 milestone);
    event VouchersGranted(address indexed user, uint256 amount);
    event StreakRecovered(address indexed user, uint256 daysRestored);
    event EmergencyTransferUsed(address indexed user, bool paidWithVoucher);
    event GameweekAdvanced(uint256 newGameweek);
    event CusdTokenUpdated(address indexed token);
    event TreasuryUpdated(address indexed treasury);
    event EmergencyTransferPriceUpdated(uint256 price);
    event PenaltyFeeUpdated(uint256 fee);
    event RecoveryWindowUpdated(uint256 windowDays);
    event RelayerUpdated(address indexed relayer);

    // ---------------------------------------------------------------------
    // Errors
    // ---------------------------------------------------------------------

    error AlreadyCheckedInToday();
    error ZeroAddress();
    error NothingToRecover();
    error RecoveryWindowExpired();
    error RecoveryMonthlyCapReached();
    error EmergencyLimitReached();
    error NotAuthorizedRelayer();

    // ---------------------------------------------------------------------
    // Initialization
    // ---------------------------------------------------------------------

    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() {
        _disableInitializers();
    }

    /// @notice Initializes the proxy (replaces the constructor).
    /// @param initialOwner       Owner of the contract (admin).
    /// @param cusd_              cUSD token address.
    /// @param treasury_          Treasury that receives payments.
    /// @param emergencyPrice_    Emergency-transfer price in cUSD.
    /// @param penaltyFee_        Streak-recovery fee in cUSD.
    /// @param recoveryWindowDays Days after a lapse during which recovery is allowed.
    function initialize(
        address initialOwner,
        address cusd_,
        address treasury_,
        uint256 emergencyPrice_,
        uint256 penaltyFee_,
        uint256 recoveryWindowDays
    ) external initializer {
        if (
            initialOwner == address(0) ||
            cusd_ == address(0) ||
            treasury_ == address(0)
        ) {
            revert ZeroAddress();
        }

        __Ownable_init(initialOwner);

        cusd = IERC20(cusd_);
        treasury = treasury_;
        emergencyTransferPrice = emergencyPrice_;
        penaltyFee = penaltyFee_;
        recoveryWindow = recoveryWindowDays;
        currentGameweek = 1;
    }

    // ---------------------------------------------------------------------
    // Daily check-in / quiz submit
    // ---------------------------------------------------------------------

    /// @notice Stamps the caller's participation for the current day.
    /// @dev    A pure attendance proof: the 5 quiz answers are submitted and
    ///         graded entirely off-chain. This call carries no answer data — it
    ///         only records that the user showed up, so the streak logic can run.
    function submitDailyQuiz() external virtual {
        _checkIn(msg.sender);
    }

    /// @notice Stamps participation on behalf of a user. Relayer-only.
    /// @dev    Enables future gasless UX; the default path is users calling directly.
    function submitDailyQuizFor(address user) external {
        if (msg.sender != relayer) revert NotAuthorizedRelayer();
        _checkIn(user);
    }

    /// @dev Core check-in logic. Derives the day from the contract clock.
    function _checkIn(address user) internal {
        uint256 today = block.timestamp / 1 days;
        UserData storage u = users[user];

        if (u.currentStreak == 0) {
            // First-ever check-in.
            u.currentStreak = 1;
        } else if (u.lastCheckInDay == today) {
            revert AlreadyCheckedInToday();
        } else if (today == u.lastCheckInDay + 1) {
            // Consecutive day: extend the streak and check milestones.
            u.currentStreak += 1;
            _applyMilestones(user, u);
        } else {
            // One or more days missed: penalize, then reset to a fresh streak.
            uint256 lostStreak = u.currentStreak;
            uint256 recoverable = lostStreak > MAX_RECOVERABLE_DAYS
                ? MAX_RECOVERABLE_DAYS
                : lostStreak;
            u.forfeitedDays = recoverable;
            u.lastForfeitDay = today;
            u.currentStreak = 1;
        }

        u.lastCheckInDay = today;
        if (u.currentStreak > u.longestStreak) {
            u.longestStreak = u.currentStreak;
        }

        emit DailyCheckIn(user, u.currentStreak, today);
    }

    /// @dev Grants auto milestone rewards when a streak reaches a threshold.
    ///      `virtual` so upgrades (V3) can add rewards (e.g. budget) on top.
    function _applyMilestones(address user, UserData storage u) internal virtual {
        uint256 streak = u.currentStreak;

        if (streak == MILESTONE_FREE_ENTRY) {
            // Free paid-pool entry is handled off-chain; just record + emit.
            emit MilestoneReached(user, MILESTONE_FREE_ENTRY);
        } else if (streak == MILESTONE_SHIELD) {
            u.shields += 1;
            emit MilestoneReached(user, MILESTONE_SHIELD);
        } else if (streak == MILESTONE_VOUCHERS) {
            // Grant up to VOUCHERS_PER_MILESTONE, but never above the 4 hold cap.
            uint256 balanceBefore = u.vouchers;
            uint256 credited = balanceBefore + VOUCHERS_PER_MILESTONE;
            if (credited > MAX_VOUCHERS) credited = MAX_VOUCHERS;
            u.vouchers = credited;
            emit MilestoneReached(user, MILESTONE_VOUCHERS);
            // Report the ACTUAL number added (may be < 2, or 0, when capped).
            uint256 added = credited - balanceBefore;
            if (added > 0) emit VouchersGranted(user, added);
        }
    }

    // ---------------------------------------------------------------------
    // Streak recovery
    // ---------------------------------------------------------------------

    /// @notice Restores forfeited streak-days for a fee. A single lapse can
    ///         recover at most `MAX_RECOVERABLE_DAYS`, and the running total
    ///         recovered within any trailing `RECOVERY_LOOKBACK_DAYS` (30) window
    ///         can never exceed `MAX_RECOVERY_PER_30_DAYS` (10). If the remaining
    ///         monthly budget is smaller than the forfeited amount, recovery is
    ///         partial and the leftover forfeited days stay recoverable (while the
    ///         lapse is still within `recoveryWindow`).
    /// @dev    Only allowed while the lapse is recent (within `recoveryWindow`).
    function recoverStreak() external nonReentrant {
        UserData storage u = users[msg.sender];

        uint256 requested = u.forfeitedDays;
        if (requested == 0) revert NothingToRecover();

        uint256 today = block.timestamp / 1 days;
        if (today - u.lastForfeitDay > recoveryWindow) {
            revert RecoveryWindowExpired();
        }

        // Sum days recovered in the trailing 30 days, expiring aged-out records
        // and remembering a reusable slot for the new record.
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
                if (entry != 0) log[i] = 0; // clear an aged-out record
                if (freeSlot == type(uint256).max) freeSlot = i;
            }
        }
        if (liveSum >= MAX_RECOVERY_PER_30_DAYS) {
            revert RecoveryMonthlyCapReached();
        }

        // Grant as much as the monthly budget allows (partial if needed). A free
        // slot is guaranteed: liveSum < 10 means fewer than 10 records are live.
        uint256 allowed = MAX_RECOVERY_PER_30_DAYS - liveSum;
        uint256 granted = requested < allowed ? requested : allowed;

        // Effects
        log[freeSlot] = (today << 8) | granted;
        u.forfeitedDays = requested - granted;
        u.currentStreak += granted;
        if (u.currentStreak > u.longestStreak) {
            u.longestStreak = u.currentStreak;
        }

        // Interaction
        if (penaltyFee > 0) {
            cusd.safeTransferFrom(msg.sender, treasury, penaltyFee);
        }

        emit StreakRecovered(msg.sender, granted);
    }

    /// @notice Streak-days already recovered by `user` within the trailing 30 days.
    function recoveryUsedInWindow(
        address user
    ) public view returns (uint256 liveSum) {
        uint256 today = block.timestamp / 1 days;
        uint256[10] storage log = recoveryLog[user];
        for (uint256 i = 0; i < 10; i++) {
            uint256 entry = log[i];
            uint256 amount = entry & 0xff;
            uint256 day = entry >> 8;
            if (amount != 0 && day + RECOVERY_LOOKBACK_DAYS > today) {
                liveSum += amount;
            }
        }
    }

    /// @notice Streak-days `user` can still recover within the trailing 30 days.
    function recoveryRemainingInWindow(
        address user
    ) external view returns (uint256) {
        uint256 used = recoveryUsedInWindow(user);
        return
            used >= MAX_RECOVERY_PER_30_DAYS
                ? 0
                : MAX_RECOVERY_PER_30_DAYS - used;
    }

    // ---------------------------------------------------------------------
    // Emergency transfer settlement
    // ---------------------------------------------------------------------

    /// @notice Spends one voucher if available, otherwise charges cUSD. Capped
    ///         at `MAX_EMERGENCY_PER_GAMEWEEK` per user per gameweek.
    function useEmergencyTransfer() external nonReentrant {
        uint256 gw = currentGameweek;
        uint256 used = emergencyUsed[msg.sender][gw];
        if (used >= MAX_EMERGENCY_PER_GAMEWEEK) revert EmergencyLimitReached();

        UserData storage u = users[msg.sender];

        // Effects
        emergencyUsed[msg.sender][gw] = used + 1;

        bool paidWithVoucher;
        if (u.vouchers > 0) {
            u.vouchers -= 1;
            paidWithVoucher = true;
        }

        // Interaction (only when no voucher was spent)
        if (!paidWithVoucher) {
            cusd.safeTransferFrom(msg.sender, treasury, emergencyTransferPrice);
        }

        emit EmergencyTransferUsed(msg.sender, paidWithVoucher);
    }

    // ---------------------------------------------------------------------
    // Views
    // ---------------------------------------------------------------------

    /// @notice Current day-index derived from the contract clock.
    function currentDay() external view returns (uint256) {
        return block.timestamp / 1 days;
    }

    /// @notice Emergency transfers `user` has used in the current gameweek.
    function emergencyUsedThisGameweek(
        address user
    ) external view returns (uint256) {
        return emergencyUsed[user][currentGameweek];
    }

    // ---------------------------------------------------------------------
    // Admin / config (owner-only)
    // ---------------------------------------------------------------------

    function setCusdToken(address token) external onlyOwner {
        if (token == address(0)) revert ZeroAddress();
        cusd = IERC20(token);
        emit CusdTokenUpdated(token);
    }

    function setTreasury(address treasury_) external onlyOwner {
        if (treasury_ == address(0)) revert ZeroAddress();
        treasury = treasury_;
        emit TreasuryUpdated(treasury_);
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

    /// @notice Authorize (or clear, with address(0)) the trusted relayer.
    function setRelayer(address relayer_) external onlyOwner {
        relayer = relayer_;
        emit RelayerUpdated(relayer_);
    }

    /// @notice Advances the gameweek, resetting per-user emergency allowances.
    function advanceGameweek() external onlyOwner {
        currentGameweek += 1;
        emit GameweekAdvanced(currentGameweek);
    }

    // ---------------------------------------------------------------------
    // UUPS
    // ---------------------------------------------------------------------

    function _authorizeUpgrade(
        address newImplementation
    ) internal override onlyOwner {}
}
