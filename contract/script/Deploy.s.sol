// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Script} from "forge-std/Script.sol";
import {console} from "forge-std/console.sol";
import {Upgrades} from "openzeppelin-foundry-upgrades/Upgrades.sol";
import {StreakAndQuiz} from "../src/legacy/StreakAndQuiz.sol";

/// @notice Deploys StreakAndQuiz behind a UUPS proxy via the OpenZeppelin
///         Foundry Upgrades plugin, then records the proxy address.
///
/// Usage:
///   forge script script/Deploy.s.sol --rpc-url alfajores --broadcast
contract Deploy is Script {
    // Alfajores (chainid 44787) cUSD.
    address internal constant CUSD_ALFAJORES =
        0x874069Fa1Eb16D44d622F2e0Ca25eeA172369bC1;
    // Celo Sepolia (chainid 11142220) USD stable (USDm — the rebranded cUSD).
    address internal constant CUSD_CELO_SEPOLIA =
        0xEF4d55D6dE8e8d73232827Cd1e9b2F2dBb45bC80;
    // Celo mainnet (chainid 42220) cUSD.
    address internal constant CUSD_CELO =
        0x765DE816845861e75A25fCA122bb6898B8B1282a;

    // Sensible defaults (18-decimal cUSD).
    uint256 internal constant EMERGENCY_PRICE = 0.4e18; // ~$0.40
    uint256 internal constant PENALTY_FEE = 1e18; // ~$1.00
    uint256 internal constant RECOVERY_WINDOW = 3; // days

    function run() external {
        uint256 pk = vm.envUint("PRIVATE_KEY");
        address deployer = vm.addr(pk);
        address treasury = vm.envAddress("TREASURY_ADDRESS");

        address cusd = _cusdForChain();

        vm.startBroadcast(pk);

        address proxy = Upgrades.deployUUPSProxy(
            "StreakAndQuiz.sol",
            abi.encodeCall(
                StreakAndQuiz.initialize,
                (
                    deployer, // initial owner / admin
                    cusd,
                    treasury,
                    EMERGENCY_PRICE,
                    PENALTY_FEE,
                    RECOVERY_WINDOW
                )
            )
        );

        vm.stopBroadcast();

        console.log("StreakAndQuiz proxy deployed at:", proxy);
        console.log("  owner    :", deployer);
        console.log("  cUSD     :", cusd);
        console.log("  treasury :", treasury);

        _record(proxy);
    }

    function _cusdForChain() internal view returns (address) {
        if (block.chainid == 44787) return CUSD_ALFAJORES;
        if (block.chainid == 11142220) return CUSD_CELO_SEPOLIA;
        if (block.chainid == 42220) return CUSD_CELO;
        revert("Deploy: unsupported chain, set cUSD explicitly");
    }

    /// @dev Writes deployments/<network>.txt with the proxy address so later
    ///      contracts and the frontend can read it.
    function _record(address proxy) internal {
        string memory network = _networkName();
        string memory path = string.concat("deployments/", network, ".txt");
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
