// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Script} from "forge-std/Script.sol";
import {console} from "forge-std/console.sol";
import {Upgrades} from "openzeppelin-foundry-upgrades/Upgrades.sol";
import {SabiKickStreak} from "../src/SabiKickStreak.sol";

/// @notice Fresh UUPS deployment of the consolidated {SabiKickStreak} contract —
///         the single flattened replacement for the StreakAndQuiz V1→V6 chain,
///         intended for mainnet. Deploys a NEW proxy (the legacy testnet proxy is
///         untouched) and records its address.
///
/// Required env:
///   PRIVATE_KEY           key that pays the deploy gas (need NOT be the owner)
///   TREASURY_ADDRESS      receives fees
///   QUIZ_SIGNER_ADDRESS   backend signer (matches the off-chain QUIZ_SIGNER_KEY)
/// Optional env (18-dec cUSD amounts / flags):
///   OWNER_ADDRESS         contract owner/admin — set this to your hardware wallet
///                         or Safe to own it from block 0. Defaults to the deployer;
///                         you can `transferOwnership` to a new address anytime later.
///   EMERGENCY_PRICE (0.4e18) PENALTY_FEE (1e18) RECOVERY_WINDOW (3)
///   BUDGET_BOOST_PRICE (1e18) TRIPLE_CAPTAIN_PRICE (1e18)
///   TC_SEASON (1) BOOST_SALE_OPEN (false)
///
/// Usage:
///   forge script script/DeploySabiKick.s.sol --rpc-url celo --broadcast
contract DeploySabiKick is Script {
    // --- cUSD / USDm (18-dec) per chain ---
    address internal constant CUSD_ALFAJORES = 0x874069Fa1Eb16D44d622F2e0Ca25eeA172369bC1;
    address internal constant CUSD_CELO_SEPOLIA = 0xEF4d55D6dE8e8d73232827Cd1e9b2F2dBb45bC80;
    address internal constant CUSD_CELO = 0x765DE816845861e75A25fCA122bb6898B8B1282a;
    // --- USDC (Circle) TOKEN on Celo mainnet (6-dec). NOT the fee adapter. ---
    address internal constant USDC_CELO = 0xcebA9300f2b948710d2653dD7B07f33A8B32118C;

    function run() external {
        uint256 pk = vm.envUint("PRIVATE_KEY");
        address deployer = vm.addr(pk);
        // Owner defaults to the deployer, but pass OWNER_ADDRESS to own it from a
        // hardware wallet / Safe at deploy (the deployer key just pays gas).
        address ownerAddr = vm.envOr("OWNER_ADDRESS", deployer);

        (address[] memory tokens, uint8[] memory decs) = _acceptedTokens();

        SabiKickStreak.InitParams memory p = SabiKickStreak.InitParams({
            initialOwner: ownerAddr,
            treasury: vm.envAddress("TREASURY_ADDRESS"),
            quizSigner: vm.envAddress("QUIZ_SIGNER_ADDRESS"),
            acceptedTokens: tokens,
            acceptedDecimals: decs,
            emergencyTransferPrice: vm.envOr("EMERGENCY_PRICE", uint256(0.4e18)),
            penaltyFee: vm.envOr("PENALTY_FEE", uint256(1e18)),
            recoveryWindowDays: vm.envOr("RECOVERY_WINDOW", uint256(3)),
            budgetBoostStepPrice: vm.envOr("BUDGET_BOOST_PRICE", uint256(1e18)),
            tripleCaptainPrice: vm.envOr("TRIPLE_CAPTAIN_PRICE", uint256(1e18)),
            tripleCaptainSeason: vm.envOr("TC_SEASON", uint256(1)),
            boostSaleOpen: vm.envOr("BOOST_SALE_OPEN", false)
        });

        vm.startBroadcast(pk);
        address proxy = Upgrades.deployUUPSProxy(
            "SabiKickStreak.sol",
            abi.encodeCall(SabiKickStreak.initialize, (p))
        );
        vm.stopBroadcast();

        console.log("SabiKickStreak proxy deployed at:", proxy);
        console.log("  deployer     :", deployer);
        console.log("  owner        :", ownerAddr);
        console.log("  treasury     :", p.treasury);
        console.log("  quizSigner   :", p.quizSigner);
        console.log("  accepted tokens:", tokens.length);
        for (uint256 i = 0; i < tokens.length; i++) console.log("   -", tokens[i]);
        if (ownerAddr == deployer) {
            console.log("NOTE: owner is the deployer (a hot key). transferOwnership to a hardware wallet / Safe before going live.");
        }

        _record(proxy);
    }

    /// @dev Stablecoins to accept at deploy, per chain. Mainnet takes cUSD + USDC;
    ///      testnets take just their cUSD (add more via setPayToken later).
    function _acceptedTokens()
        internal
        view
        returns (address[] memory tokens, uint8[] memory decs)
    {
        if (block.chainid == 42220) {
            tokens = new address[](2);
            decs = new uint8[](2);
            tokens[0] = CUSD_CELO; decs[0] = 18;
            tokens[1] = USDC_CELO; decs[1] = 6;
        } else {
            tokens = new address[](1);
            decs = new uint8[](1);
            tokens[0] = _cusdForChain();
            decs[0] = 18;
        }
    }

    function _cusdForChain() internal view returns (address) {
        if (block.chainid == 44787) return CUSD_ALFAJORES;
        if (block.chainid == 11142220) return CUSD_CELO_SEPOLIA;
        if (block.chainid == 42220) return CUSD_CELO;
        revert("Deploy: unsupported chain, set cUSD explicitly");
    }

    /// @dev Records to deployments/<network>_sabikick.txt so it never clobbers the
    ///      legacy StreakAndQuiz proxy address.
    function _record(address proxy) internal {
        string memory path = string.concat("deployments/", _networkName(), "_sabikick.txt");
        // forge-lint: disable-next-line(unsafe-cheatcode)
        vm.writeFile(path, vm.toString(proxy));
        console.log("Proxy address written to:", path);
    }

    function _networkName() internal view returns (string memory) {
        if (block.chainid == 44787) return "alfajores";
        if (block.chainid == 11142220) return "celo_sepolia";
        if (block.chainid == 42220) return "celo";
        return vm.toString(block.chainid);
    }
}
