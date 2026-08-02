// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Script} from "forge-std/Script.sol";
import {console} from "forge-std/console.sol";
import {Upgrades} from "openzeppelin-foundry-upgrades/Upgrades.sol";
import {StreakAndQuizV6} from "../src/legacy/StreakAndQuizV6.sol";

/// @notice Upgrades the deployed StreakAndQuiz proxy (currently V5) to
///         StreakAndQuizV6 — on-chain quiz acknowledgement, a paid budget-boost
///         sale gate, and an owner token-rescue. The plugin validates
///         storage-layout compatibility against V5 before upgrading;
///         `initializeV6` runs atomically to set whether the boost sale opens on.
///
/// Usage:
///   PROXY_ADDRESS=0x... [BOOST_SALE_OPEN=false] \
///   forge script script/UpgradeV6.s.sol --rpc-url celo_sepolia --broadcast
///
/// If PROXY_ADDRESS is unset it falls back to deployments/<network>.txt.
/// BOOST_SALE_OPEN defaults to false (sale starts CLOSED — open it via the admin
/// when you want the drop to go live).
contract UpgradeV6 is Script {
    string internal constant NEW_IMPL = "StreakAndQuizV6.sol";

    function run() external {
        uint256 pk = vm.envUint("PRIVATE_KEY");
        address proxy = _proxyAddress();
        bool saleOpen = vm.envOr("BOOST_SALE_OPEN", false);

        vm.startBroadcast(pk);
        Upgrades.upgradeProxy(
            proxy,
            NEW_IMPL,
            abi.encodeCall(StreakAndQuizV6.initializeV6, (saleOpen))
        );
        vm.stopBroadcast();

        console.log("Upgraded proxy to V6:", proxy);
        console.log("  boostSaleOpen:", saleOpen);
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
