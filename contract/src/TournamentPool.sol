// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Initializable} from "@openzeppelin/contracts-upgradeable/proxy/utils/Initializable.sol";
import {UUPSUpgradeable} from "@openzeppelin/contracts-upgradeable/proxy/utils/UUPSUpgradeable.sol";
import {OwnableUpgradeable} from "@openzeppelin/contracts-upgradeable/access/OwnableUpgradeable.sol";
import {ReentrancyGuardTransient} from "@openzeppelin/contracts/utils/ReentrancyGuardTransient.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {MerkleProof} from "@openzeppelin/contracts/utils/cryptography/MerkleProof.sol";

/// @title TournamentPool
/// @notice The single fund-holding prize engine for SabiKick fantasy. One
///         contract, two kinds of pool sharing one merkle-claim payout path:
///
///         1. PAID tournament — funded by player entry fees. At settlement an
///            8%-style rake (capped at 10%) is taken off the top to the treasury,
///            and the net pool is paid to the ranked winners.
///         2. SPONSORED / free pool — `entryFee == 0`, `rakeBps == 0`, funded by
///            sponsor/treasury `fundPool()` deposits. NO rake — 100% to winners.
///            This subsumes a separate rewards distributor: free-leaderboard
///            prizes are just a zero-rake pool paid through the same engine.
///
/// @dev    PAYOUT MODEL — pull-payment via a merkle root. The backend acts as a
///         signed oracle: after a gameweek it computes the top-heavy split
///         off-chain and posts ONE merkle root of (index, account, amount) leaves
///         through `finalize`. Each winner then `claim`s with a proof. The
///         contract does NOT compute the prize curve; it enforces the invariants
///         that make money safe: rake is taken before payouts, total claims can
///         never exceed a pool's prize pool, each leaf is claimed at most once,
///         and one pool can never be drained by another (per-pool accounting).
///
///         Leaf encoding the backend MUST match (OZ StandardMerkleTree style):
///           leaf = keccak256(bytes.concat(keccak256(abi.encode(index, account, amount))))
///         with commutative (sorted) pair hashing up the tree.
///
/// @dev    Upgradeable via UUPS with classic inherited storage plus a `__gap`.
///         Reentrancy protection uses the stateless EIP-1153 transient guard.
///         The cUSD token is fixed at initialization — there is deliberately no
///         `setCusdToken`, because changing it while pools hold funds would
///         strand or mis-account balances.
contract TournamentPool is
    Initializable,
    UUPSUpgradeable,
    OwnableUpgradeable,
    ReentrancyGuardTransient
{
    using SafeERC20 for IERC20;

    // ---------------------------------------------------------------------
    // Constants (no storage slots)
    // ---------------------------------------------------------------------

    /// @notice Basis-point denominator (100% == 10_000).
    uint256 public constant BPS_DENOMINATOR = 10_000;
    /// @notice Hard cap on the rake taken from a paid pool (10%).
    uint256 public constant MAX_RAKE_BPS = 1_000;

    // ---------------------------------------------------------------------
    // Types
    // ---------------------------------------------------------------------

    enum PoolStatus {
        Open, // accepting entries / sponsor funding
        Finalized, // root posted, winners can claim
        Cancelled // settlement abandoned, entries/deposits refundable
    }

    /// @notice One prize pool (a paid tournament or a sponsored/free round).
    struct Pool {
        uint256 entryFee; // cUSD per entry; 0 for a sponsored/free pool
        uint256 entryTotal; // sum of entry fees collected (the rakeable base)
        uint256 sponsorTotal; // sum of sponsor deposits (never raked)
        uint256 prizePool; // net payable amount, set at finalize
        uint256 claimedTotal; // cumulative amount claimed so far
        bytes32 merkleRoot; // 0 until finalized
        uint64 lockTime; // entries close when block.timestamp >= lockTime
        uint16 rakeBps; // rake in basis points; <= MAX_RAKE_BPS; 0 if free
        uint32 entrantCount; // number of paid entrants
        PoolStatus status;
    }

    // ---------------------------------------------------------------------
    // Storage
    // ---------------------------------------------------------------------

    /// @notice cUSD token used for all entries, deposits and payouts.
    IERC20 public cusd;
    /// @notice Receives the rake taken from paid pools.
    address public treasury;
    /// @notice Trusted oracle (the SabiKick backend) allowed to finalize pools.
    address public oracle;
    /// @notice Number of pools ever created; also the id of the latest pool.
    uint256 public poolCount;

    /// @notice All pools, keyed by 1-based id.
    mapping(uint256 poolId => Pool pool) public pools;
    /// @notice Entry fee paid by a user in a pool (for one-entry + refund logic).
    mapping(uint256 poolId => mapping(address user => uint256 paid))
        public entryPaid;
    /// @notice Sponsor deposits by an address in a pool (for refunds on cancel).
    mapping(uint256 poolId => mapping(address sponsor => uint256 paid))
        public sponsorPaid;
    /// @dev Claimed-leaf bitmap: poolId => wordIndex => 256-bit word.
    mapping(uint256 poolId => mapping(uint256 word => uint256 bits))
        private claimedBitMap;

    /// @dev Reserved storage for future upgrades. 50 minus the 8 slots above.
    uint256[42] private __gap;

    // ---------------------------------------------------------------------
    // Events
    // ---------------------------------------------------------------------

    event PoolCreated(
        uint256 indexed poolId,
        uint256 entryFee,
        uint64 lockTime,
        uint16 rakeBps
    );
    event Entered(
        uint256 indexed poolId,
        address indexed player,
        uint256 amount,
        bytes32 squadHash
    );
    event PoolFunded(
        uint256 indexed poolId,
        address indexed sponsor,
        uint256 amount
    );
    event PoolFinalized(
        uint256 indexed poolId,
        bytes32 merkleRoot,
        uint256 prizePool,
        uint256 rake
    );
    event Claimed(
        uint256 indexed poolId,
        uint256 index,
        address indexed account,
        uint256 amount
    );
    event PoolCancelled(uint256 indexed poolId);
    event Refunded(
        uint256 indexed poolId,
        address indexed account,
        uint256 amount
    );
    event TreasuryUpdated(address indexed treasury);
    event OracleUpdated(address indexed oracle);

    // ---------------------------------------------------------------------
    // Errors
    // ---------------------------------------------------------------------

    error ZeroAddress();
    error ZeroAmount();
    error RakeTooHigh();
    error FreePoolNoRake();
    error InvalidLockTime();
    error PoolNotFound();
    error PoolNotOpen();
    error EntriesClosed();
    error NotPaidPool();
    error AlreadyEntered();
    error PoolNotLocked();
    error InvalidRoot();
    error NotFinalized();
    error AlreadyClaimed();
    error InvalidProof();
    error ExceedsPrizePool();
    error NotCancelled();
    error NothingToRefund();
    error NotOracle();

    // ---------------------------------------------------------------------
    // Initialization
    // ---------------------------------------------------------------------

    /// @custom:oz-upgrades-unsafe-allow constructor
    constructor() {
        _disableInitializers();
    }

    /// @param initialOwner Owner/admin (creates and cancels pools, upgrades).
    /// @param cusd_        cUSD token address (fixed for the contract's life).
    /// @param treasury_    Receives the rake from paid pools.
    /// @param oracle_      Backend oracle allowed to finalize pools.
    function initialize(
        address initialOwner,
        address cusd_,
        address treasury_,
        address oracle_
    ) external initializer {
        if (
            initialOwner == address(0) ||
            cusd_ == address(0) ||
            treasury_ == address(0) ||
            oracle_ == address(0)
        ) {
            revert ZeroAddress();
        }

        __Ownable_init(initialOwner);

        cusd = IERC20(cusd_);
        treasury = treasury_;
        oracle = oracle_;
    }

    // ---------------------------------------------------------------------
    // Modifiers
    // ---------------------------------------------------------------------

    modifier onlyOracle() {
        if (msg.sender != oracle) revert NotOracle();
        _;
    }

    // ---------------------------------------------------------------------
    // Pool creation (owner)
    // ---------------------------------------------------------------------

    /// @notice Create a new pool.
    /// @param entryFee cUSD required per entry. Pass 0 for a sponsored/free pool.
    /// @param lockTime Unix time when entries close; must be in the future.
    /// @param rakeBps  Rake in basis points, <= MAX_RAKE_BPS. Must be 0 when
    ///                 `entryFee` is 0 (a free pool has no entries to rake).
    /// @return poolId  The new pool's id.
    function createPool(
        uint256 entryFee,
        uint64 lockTime,
        uint16 rakeBps
    ) external onlyOwner returns (uint256 poolId) {
        if (lockTime <= block.timestamp) revert InvalidLockTime();
        if (rakeBps > MAX_RAKE_BPS) revert RakeTooHigh();
        if (entryFee == 0 && rakeBps != 0) revert FreePoolNoRake();

        poolId = ++poolCount;
        Pool storage p = pools[poolId];
        p.entryFee = entryFee;
        p.lockTime = lockTime;
        p.rakeBps = rakeBps;
        p.status = PoolStatus.Open;

        emit PoolCreated(poolId, entryFee, lockTime, rakeBps);
    }

    // ---------------------------------------------------------------------
    // Entering / funding (open pools)
    // ---------------------------------------------------------------------

    /// @notice Enter a paid pool with a squad commitment. One entry per user.
    /// @param poolId    Target pool.
    /// @param squadHash Off-chain commitment to the entered squad (audit only —
    ///                  scoring is off-chain; this just timestamps the lineup).
    function enter(uint256 poolId, bytes32 squadHash) external nonReentrant {
        Pool storage p = _open(poolId);
        if (p.entryFee == 0) revert NotPaidPool();
        if (block.timestamp >= p.lockTime) revert EntriesClosed();
        if (entryPaid[poolId][msg.sender] != 0) revert AlreadyEntered();

        uint256 fee = p.entryFee;

        // Effects
        entryPaid[poolId][msg.sender] = fee;
        p.entryTotal += fee;
        unchecked {
            p.entrantCount += 1;
        }

        // Interaction
        cusd.safeTransferFrom(msg.sender, address(this), fee);

        emit Entered(poolId, msg.sender, fee, squadHash);
    }

    /// @notice Deposit cUSD into a pool as a prize boost. Anyone (sponsor or
    ///         treasury) may call. Sponsor money is NEVER raked. Works for both
    ///         paid and free pools while they are open.
    function fundPool(uint256 poolId, uint256 amount) external nonReentrant {
        if (amount == 0) revert ZeroAmount();
        Pool storage p = _open(poolId);

        // Effects
        sponsorPaid[poolId][msg.sender] += amount;
        p.sponsorTotal += amount;

        // Interaction
        cusd.safeTransferFrom(msg.sender, address(this), amount);

        emit PoolFunded(poolId, msg.sender, amount);
    }

    // ---------------------------------------------------------------------
    // Settlement (oracle)
    // ---------------------------------------------------------------------

    /// @notice Finalize a pool: take the rake and lock in the winners' root.
    /// @dev    Callable only after `lockTime` (entries must be closed), by the
    ///         oracle. Rake = entryTotal * rakeBps / 10_000 (sponsor money is
    ///         excluded), sent to the treasury first; the remainder becomes the
    ///         claimable prize pool.
    /// @param poolId     Pool to finalize.
    /// @param merkleRoot Root over (index, account, amount) winner leaves.
    function finalize(
        uint256 poolId,
        bytes32 merkleRoot
    ) external onlyOracle nonReentrant {
        Pool storage p = _pool(poolId);
        if (p.status != PoolStatus.Open) revert PoolNotOpen();
        if (block.timestamp < p.lockTime) revert PoolNotLocked();
        if (merkleRoot == bytes32(0)) revert InvalidRoot();

        uint256 rake = (p.entryTotal * p.rakeBps) / BPS_DENOMINATOR;
        uint256 prize = p.entryTotal - rake + p.sponsorTotal;

        // Effects
        p.prizePool = prize;
        p.merkleRoot = merkleRoot;
        p.status = PoolStatus.Finalized;

        // Interaction
        if (rake > 0) {
            cusd.safeTransfer(treasury, rake);
        }

        emit PoolFinalized(poolId, merkleRoot, prize, rake);
    }

    // ---------------------------------------------------------------------
    // Claiming (winners, pull-payment)
    // ---------------------------------------------------------------------

    /// @notice Claim a winner's payout from a finalized pool.
    /// @dev    Anyone may submit; funds always go to `account`. The cumulative
    ///         payout of a pool can never exceed its `prizePool`, so a malformed
    ///         root can never drain more than that pool holds.
    /// @param poolId  Finalized pool.
    /// @param index   Leaf index (its position in the tree; also the bitmap slot).
    /// @param account Winner address the payout is owed to.
    /// @param amount  cUSD owed to `account`.
    /// @param proof   Merkle proof for the leaf.
    function claim(
        uint256 poolId,
        uint256 index,
        address account,
        uint256 amount,
        bytes32[] calldata proof
    ) external nonReentrant {
        Pool storage p = _pool(poolId);
        if (p.status != PoolStatus.Finalized) revert NotFinalized();
        if (isClaimed(poolId, index)) revert AlreadyClaimed();

        bytes32 leaf = keccak256(
            bytes.concat(keccak256(abi.encode(index, account, amount)))
        );
        if (!MerkleProof.verify(proof, p.merkleRoot, leaf)) {
            revert InvalidProof();
        }

        uint256 newClaimed = p.claimedTotal + amount;
        if (newClaimed > p.prizePool) revert ExceedsPrizePool();

        // Effects
        _setClaimed(poolId, index);
        p.claimedTotal = newClaimed;

        // Interaction
        cusd.safeTransfer(account, amount);

        emit Claimed(poolId, index, account, amount);
    }

    // ---------------------------------------------------------------------
    // Cancellation / refunds
    // ---------------------------------------------------------------------

    /// @notice Cancel an un-finalized pool so entries and deposits can be
    ///         refunded. Use when a pool cannot be settled (e.g. the oracle
    ///         cannot produce a valid result). Rake is only ever taken at
    ///         finalize, so cancellation always refunds entries in full.
    function cancelPool(uint256 poolId) external onlyOwner {
        Pool storage p = _pool(poolId);
        if (p.status != PoolStatus.Open) revert PoolNotOpen();
        p.status = PoolStatus.Cancelled;
        emit PoolCancelled(poolId);
    }

    /// @notice Reclaim your entry fee and/or sponsor deposit from a cancelled pool.
    function refund(uint256 poolId) external nonReentrant {
        Pool storage p = _pool(poolId);
        if (p.status != PoolStatus.Cancelled) revert NotCancelled();

        uint256 owed = entryPaid[poolId][msg.sender] +
            sponsorPaid[poolId][msg.sender];
        if (owed == 0) revert NothingToRefund();

        // Effects
        entryPaid[poolId][msg.sender] = 0;
        sponsorPaid[poolId][msg.sender] = 0;

        // Interaction
        cusd.safeTransfer(msg.sender, owed);

        emit Refunded(poolId, msg.sender, owed);
    }

    // ---------------------------------------------------------------------
    // Views
    // ---------------------------------------------------------------------

    /// @notice Whether the leaf at `index` in `poolId` has been claimed.
    function isClaimed(
        uint256 poolId,
        uint256 index
    ) public view returns (bool) {
        uint256 word = index / 256;
        uint256 bit = index % 256;
        return (claimedBitMap[poolId][word] & (1 << bit)) != 0;
    }

    /// @notice Full pool struct (convenience over the packed public mapping).
    function getPool(uint256 poolId) external view returns (Pool memory) {
        return _pool(poolId);
    }

    // ---------------------------------------------------------------------
    // Admin (owner)
    // ---------------------------------------------------------------------

    function setTreasury(address treasury_) external onlyOwner {
        if (treasury_ == address(0)) revert ZeroAddress();
        treasury = treasury_;
        emit TreasuryUpdated(treasury_);
    }

    function setOracle(address oracle_) external onlyOwner {
        if (oracle_ == address(0)) revert ZeroAddress();
        oracle = oracle_;
        emit OracleUpdated(oracle_);
    }

    // ---------------------------------------------------------------------
    // Internal helpers
    // ---------------------------------------------------------------------

    function _setClaimed(uint256 poolId, uint256 index) private {
        uint256 word = index / 256;
        uint256 bit = index % 256;
        claimedBitMap[poolId][word] |= (1 << bit);
    }

    /// @dev Load a pool that must exist.
    function _pool(uint256 poolId) private view returns (Pool storage p) {
        if (poolId == 0 || poolId > poolCount) revert PoolNotFound();
        p = pools[poolId];
    }

    /// @dev Load a pool that must exist and be Open.
    function _open(uint256 poolId) private view returns (Pool storage p) {
        p = _pool(poolId);
        if (p.status != PoolStatus.Open) revert PoolNotOpen();
    }

    // ---------------------------------------------------------------------
    // UUPS
    // ---------------------------------------------------------------------

    function _authorizeUpgrade(
        address newImplementation
    ) internal override onlyOwner {}
}
