// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Script} from "forge-std/Script.sol";
import {console} from "forge-std/console.sol";
import {Upgrades} from "openzeppelin-foundry-upgrades/Upgrades.sol";
import {StreakAndQuizV2} from "../src/legacy/StreakAndQuizV2.sol";

/// @notice Upgrades the deployed StreakAndQuiz proxy to StreakAndQuizV2
///         (signature-gated check-ins). The plugin validates storage-layout
///         compatibility before upgrading, and `initializeV2` runs atomically to
///         set up the EIP-712 domain + the backend `quizSigner`.
///
/// Usage:
///   QUIZ_SIGNER_ADDRESS=0x... PROXY_ADDRESS=0x... \
///   forge script script/Upgrade.s.sol --rpc-url celo_sepolia --broadcast
///
/// If PROXY_ADDRESS is unset it falls back to deployments/<network>.txt.
contract Upgrade is Script {
    string internal constant NEW_IMPL = "StreakAndQuizV2.sol";

    function run() external {
        uint256 pk = vm.envUint("PRIVATE_KEY");
        address proxy = _proxyAddress();
        address quizSigner = vm.envAddress("QUIZ_SIGNER_ADDRESS");

        vm.startBroadcast(pk);
        Upgrades.upgradeProxy(
            proxy,
            NEW_IMPL,
            abi.encodeCall(StreakAndQuizV2.initializeV2, (quizSigner))
        );
        vm.stopBroadcast();

        console.log("Upgraded proxy to V2:", proxy);
        console.log("  quizSigner:", quizSigner);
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
