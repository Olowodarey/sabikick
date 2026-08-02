// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Script} from "forge-std/Script.sol";
import {console} from "forge-std/console.sol";
import {Upgrades} from "openzeppelin-foundry-upgrades/Upgrades.sol";
import {StreakAndQuizV3} from "../src/legacy/StreakAndQuizV3.sol";

/// @notice Upgrades the deployed StreakAndQuiz proxy (currently V2) to
///         StreakAndQuizV3, which adds the fantasy squad-budget boost. The
///         plugin validates storage-layout compatibility against V2 before
///         upgrading; `initializeV3` runs atomically to set the cUSD price of a
///         +5% budget step.
///
/// Usage:
///   PROXY_ADDRESS=0x... [BUDGET_BOOST_PRICE=500000000000000000] \
///   forge script script/UpgradeV3.s.sol --rpc-url celo_sepolia --broadcast
///
/// If PROXY_ADDRESS is unset it falls back to deployments/<network>.txt.
/// BUDGET_BOOST_PRICE defaults to 0.5 cUSD (18-dec) if unset.
contract UpgradeV3 is Script {
    string internal constant NEW_IMPL = "StreakAndQuizV3.sol";
    uint256 internal constant DEFAULT_BOOST_PRICE = 0.5e18;

    function run() external {
        uint256 pk = vm.envUint("PRIVATE_KEY");
        address proxy = _proxyAddress();
        uint256 boostPrice = vm.envOr("BUDGET_BOOST_PRICE", DEFAULT_BOOST_PRICE);

        vm.startBroadcast(pk);
        Upgrades.upgradeProxy(
            proxy,
            NEW_IMPL,
            abi.encodeCall(StreakAndQuizV3.initializeV3, (boostPrice))
        );
        vm.stopBroadcast();

        console.log("Upgraded proxy to V3:", proxy);
        console.log("  budgetBoostStepPrice:", boostPrice);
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
