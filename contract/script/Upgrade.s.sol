// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Script} from "forge-std/Script.sol";
import {console} from "forge-std/console.sol";
import {Upgrades} from "openzeppelin-foundry-upgrades/Upgrades.sol";

/// @notice Upgrades an existing StreakAndQuiz proxy to a new implementation.
///         The plugin validates storage-layout compatibility before upgrading.
///
/// The new implementation contract must carry the
/// `/// @custom:oz-upgrades-from StreakAndQuiz` annotation (see the V2 example
/// in test/mocks/StreakAndQuizV2.sol).
///
/// Usage:
///   PROXY_ADDRESS=0x... \
///   forge script script/Upgrade.s.sol --rpc-url alfajores --broadcast
///
/// If PROXY_ADDRESS is unset it falls back to deployments/<network>.txt.
contract Upgrade is Script {
    // Change this to the new implementation's artifact name, e.g.
    // "StreakAndQuizV2.sol".
    string internal constant NEW_IMPL = "StreakAndQuizV2.sol";

    function run() external {
        uint256 pk = vm.envUint("PRIVATE_KEY");
        address proxy = _proxyAddress();

        vm.startBroadcast(pk);
        Upgrades.upgradeProxy(proxy, NEW_IMPL, "");
        vm.stopBroadcast();

        console.log("Upgraded proxy:", proxy);
        console.log("  new implementation artifact:", NEW_IMPL);
    }

    function _proxyAddress() internal view returns (address) {
        try vm.envAddress("PROXY_ADDRESS") returns (address a) {
            return a;
        } catch {
            string memory path = string.concat(
                "deployments/",
                _networkName(),
                ".txt"
            );
            // Intentional: read the proxy address saved at deploy time.
            // forge-lint: disable-next-line(unsafe-cheatcode)
            return vm.parseAddress(vm.readFile(path));
        }
    }

    function _networkName() internal view returns (string memory) {
        if (block.chainid == 44787) return "alfajores";
        if (block.chainid == 42220) return "celo";
        return vm.toString(block.chainid);
    }
}
