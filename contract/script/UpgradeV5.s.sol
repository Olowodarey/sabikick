// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Script} from "forge-std/Script.sol";
import {console} from "forge-std/console.sol";
import {Upgrades} from "openzeppelin-foundry-upgrades/Upgrades.sol";
import {StreakAndQuizV5} from "../src/legacy/StreakAndQuizV5.sol";

/// @notice Upgrades the deployed StreakAndQuiz proxy (currently V4) to
///         StreakAndQuizV5, which adds season-scoped Triple Captain entitlements.
///         The plugin validates storage-layout compatibility against V4 before
///         upgrading; `initializeV5` runs atomically to set the cUSD price of a
///         bought Triple Captain and the opening season epoch.
///
/// Usage:
///   PROXY_ADDRESS=0x... [TRIPLE_CAPTAIN_PRICE=1000000000000000000] [TC_SEASON=1] \
///   forge script script/UpgradeV5.s.sol --rpc-url celo_sepolia --broadcast
///
/// If PROXY_ADDRESS is unset it falls back to deployments/<network>.txt.
/// TRIPLE_CAPTAIN_PRICE defaults to 1 cUSD (18-dec); TC_SEASON defaults to 1.
contract UpgradeV5 is Script {
    string internal constant NEW_IMPL = "StreakAndQuizV5.sol";
    uint256 internal constant DEFAULT_TC_PRICE = 1e18;

    function run() external {
        uint256 pk = vm.envUint("PRIVATE_KEY");
        address proxy = _proxyAddress();
        uint256 tcPrice = vm.envOr("TRIPLE_CAPTAIN_PRICE", DEFAULT_TC_PRICE);
        uint256 tcSeason = vm.envOr("TC_SEASON", uint256(1));

        vm.startBroadcast(pk);
        Upgrades.upgradeProxy(
            proxy,
            NEW_IMPL,
            abi.encodeCall(StreakAndQuizV5.initializeV5, (tcPrice, tcSeason))
        );
        vm.stopBroadcast();

        console.log("Upgraded proxy to V5:", proxy);
        console.log("  tripleCaptainPrice:", tcPrice);
        console.log("  tripleCaptainSeason:", tcSeason);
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
        if (block.chainid == 11142220) return "celo_sepolia";
        if (block.chainid == 42220) return "celo";
        return vm.toString(block.chainid);
    }
}
