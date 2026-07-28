// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test} from "forge-std/Test.sol";
import {Upgrades} from "openzeppelin-foundry-upgrades/Upgrades.sol";

import {TournamentPool} from "../../src/TournamentPool.sol";
import {MockERC20} from "../mocks/MockERC20.sol";

/// @notice Shared fixture for the TournamentPool suite: deploys the contract
///         behind a UUPS proxy, funds actors, and provides merkle-tree helpers
///         that build roots/proofs the exact way the contract verifies them.
abstract contract TournamentTestBase is Test {
    // Mirrors of contract events for vm.expectEmit.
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

    TournamentPool internal pool;
    MockERC20 internal cusd;

    address internal owner = address(this);
    address internal treasury = makeAddr("treasury");
    address internal oracle = makeAddr("oracle");
    address internal sponsor = makeAddr("sponsor");
    address internal alice = makeAddr("alice");
    address internal bob = makeAddr("bob");
    address internal carol = makeAddr("carol");

    uint256 internal constant ENTRY_FEE = 10e18;
    uint16 internal constant RAKE_BPS = 800; // 8%
    uint256 internal constant LOCK_DELAY = 1 days;

    function setUp() public virtual {
        cusd = new MockERC20();

        address proxy = Upgrades.deployUUPSProxy(
            "TournamentPool.sol",
            abi.encodeCall(
                TournamentPool.initialize,
                (owner, address(cusd), treasury, oracle)
            )
        );
        pool = TournamentPool(proxy);

        // Start at a realistic timestamp so lockTime math is meaningful.
        vm.warp(1_800_000_000);

        _fund(alice, 1_000e18);
        _fund(bob, 1_000e18);
        _fund(carol, 1_000e18);
        _fund(sponsor, 1_000e18);
    }

    // ------------------------------------------------------------------
    // Actor / pool helpers
    // ------------------------------------------------------------------

    function _fund(address user, uint256 amount) internal {
        cusd.mint(user, amount);
        vm.prank(user);
        cusd.approve(address(pool), type(uint256).max);
    }

    /// @dev Create a paid pool locking `LOCK_DELAY` from now; returns its id.
    function _createPaidPool() internal returns (uint256 id) {
        return
            pool.createPool(
                ENTRY_FEE,
                uint64(block.timestamp + LOCK_DELAY),
                RAKE_BPS
            );
    }

    /// @dev Create a free/sponsored pool (no entry fee, no rake).
    function _createFreePool() internal returns (uint256 id) {
        return pool.createPool(0, uint64(block.timestamp + LOCK_DELAY), 0);
    }

    function _enter(uint256 id, address who) internal {
        vm.prank(who);
        pool.enter(id, keccak256(abi.encodePacked("squad", who)));
    }

    /// @dev Warp past a pool's lock time.
    function _passLock() internal {
        vm.warp(block.timestamp + LOCK_DELAY + 1);
    }

    // ------------------------------------------------------------------
    // Merkle helpers — mirror the contract's leaf + commutative hashing
    // ------------------------------------------------------------------

    function _leaf(
        uint256 index,
        address account,
        uint256 amount
    ) internal pure returns (bytes32) {
        return
            keccak256(bytes.concat(keccak256(abi.encode(index, account, amount))));
    }

    function _hashPair(bytes32 a, bytes32 b) internal pure returns (bytes32) {
        return
            a < b
                ? keccak256(abi.encodePacked(a, b))
                : keccak256(abi.encodePacked(b, a));
    }

    /// @dev Root + proof for `index` over a power-of-two `leaves` array, using
    ///      the same sorted-pair hashing OpenZeppelin's MerkleProof.verify uses.
    function _rootAndProof(
        bytes32[] memory leaves,
        uint256 index
    ) internal pure returns (bytes32 root, bytes32[] memory proof) {
        uint256 depth;
        for (uint256 t = leaves.length; t > 1; t /= 2) depth++;
        proof = new bytes32[](depth);

        bytes32[] memory level = leaves;
        uint256 idx = index;
        uint256 p;
        while (level.length > 1) {
            proof[p++] = level[idx ^ 1];
            bytes32[] memory next = new bytes32[](level.length / 2);
            for (uint256 i = 0; i < level.length; i += 2) {
                next[i / 2] = _hashPair(level[i], level[i + 1]);
            }
            level = next;
            idx /= 2;
        }
        root = level[0];
    }
}
