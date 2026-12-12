// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console2} from "forge-std/Script.sol";
import {NexoraEscrow} from "../src/NexoraEscrow.sol";

/**
 * @title DeployNexora
 * @notice Deployment script for NexoraEscrow on Base Sepolia / Base Mainnet.
 * @dev Reads all constructor parameters from environment variables (never hardcoded keys).
 *      Required env vars:
 *        - USDC_CONTRACT_ADDRESS (Base Sepolia default: 0x036CbD53842c5426634e7929541eC2318f3dCF7e)
 *        - NEXORA_ADMIN_ADDRESS
 *        - NEXORA_TREASURY_ADDRESS
 *        - NEXORA_REFEREE_SIGNER
 *        - NEXORA_ARBITER_1, NEXORA_ARBITER_2, NEXORA_ARBITER_3
 */
contract DeployNexora is Script {
    function run() external returns (NexoraEscrow deployed) {
        address usdcAddress = vm.envAddress("USDC_CONTRACT_ADDRESS");
        address initialAdmin = vm.envAddress("NEXORA_ADMIN_ADDRESS");
        address initialTreasury = vm.envAddress("NEXORA_TREASURY_ADDRESS");
        address initialReferee = vm.envAddress("NEXORA_REFEREE_SIGNER");

        address[3] memory initialArbiters = [
            vm.envAddress("NEXORA_ARBITER_1"),
            vm.envAddress("NEXORA_ARBITER_2"),
            vm.envAddress("NEXORA_ARBITER_3")
        ];

        vm.startBroadcast();
        deployed = new NexoraEscrow(
            usdcAddress,
            initialAdmin,
            initialTreasury,
            initialReferee,
            initialArbiters
        );
        vm.stopBroadcast();

        console2.log("NexoraEscrow deployed at:", address(deployed));
        console2.log("Chain ID:", block.chainid);
        console2.log("USDC:", usdcAddress);
        console2.log("Referee Signer:", initialReferee);
    }
}
