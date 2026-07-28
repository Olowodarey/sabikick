// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Script} from "forge-std/Script.sol";
import {console} from "forge-std/console.sol";
import {Upgrades} from "openzeppelin-foundry-upgrades/Upgrades.sol";
import {TournamentPool} from "../src/TournamentPool.sol";

/// @notice Deploys TournamentPool behind a UUPS proxy via the OpenZeppelin
///         Foundry Upgrades plugin, then records the proxy address.
///
/// Required env:
///   PRIVATE_KEY      Deployer key (0x-prefixed). Becomes the initial owner.
///   TREASURY_ADDRESS Receives the rake from paid pools.
///   ORACLE_ADDRESS   Backend oracle allowed to finalize pools (post rankings).
///                    Set this deliberately — the contract custodies funds and
///                    only this address can settle, so there is no default.
///
/// Usage:
///   forge script script/DeployTournamentPool.s.sol --rpc-url celo_sepolia --broadcast
///
/// NOTE: TournamentPool holds player entry funds — get it audited before any
///       mainnet (42220) deploy. Prefer a multisig for TREASURY_ADDRESS and,
///       after launch, transfer ownership to a multisig.
contract DeployTournamentPool is Script {
    // Alfajores (chainid 44787) cUSD.
    address internal constant CUSD_ALFAJORES =
        0x874069Fa1Eb16D44d622F2e0Ca25eeA172369bC1;
    // Celo Sepolia (chainid 11142220) USD stable (USDm — the rebranded cUSD).
    address internal constant CUSD_CELO_SEPOLIA =
        0xEF4d55D6dE8e8d73232827Cd1e9b2F2dBb45bC80;
    // Celo mainnet (chainid 42220) cUSD.
    address internal constant CUSD_CELO =
        0x765DE816845861e75A25fCA122bb6898B8B1282a;

    function run() external {
        uint256 pk = vm.envUint("PRIVATE_KEY");
        address deployer = vm.addr(pk);
        address treasury = vm.envAddress("TREASURY_ADDRESS");
        address oracle = vm.envAddress("ORACLE_ADDRESS");

        address cusd = _cusdForChain();

        vm.startBroadcast(pk);

        address proxy = Upgrades.deployUUPSProxy(
            "TournamentPool.sol",
            abi.encodeCall(
                TournamentPool.initialize,
                (
                    deployer, // initial owner / admin (creates & cancels pools)
                    cusd,
                    treasury,
                    oracle
                )
            )
        );

        vm.stopBroadcast();

        console.log("TournamentPool proxy deployed at:", proxy);
        console.log("  owner    :", deployer);
        console.log("  cUSD     :", cusd);
        console.log("  treasury :", treasury);
        console.log("  oracle   :", oracle);

        _record(proxy);
    }

    function _cusdForChain() internal view returns (address) {
        if (block.chainid == 44787) return CUSD_ALFAJORES;
        if (block.chainid == 11142220) return CUSD_CELO_SEPOLIA;
        if (block.chainid == 42220) return CUSD_CELO;
        revert("Deploy: unsupported chain, set cUSD explicitly");
    }

    /// @dev Writes deployments/<network>_tournamentpool.txt with the proxy
    ///      address so later scripts and the frontend can read it. A distinct
    ///      filename keeps it from clobbering the StreakAndQuiz record.
    function _record(address proxy) internal {
        string memory network = _networkName();
        string memory path = string.concat(
            "deployments/",
            network,
            "_tournamentpool.txt"
        );
        // Intentional: persist the proxy address for later scripts/frontend.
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
