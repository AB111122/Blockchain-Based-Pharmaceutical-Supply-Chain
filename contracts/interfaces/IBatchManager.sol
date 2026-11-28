// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {PharmaTypes} from "../libraries/PharmaTypes.sol";

interface IBatchManager {
    function batchExists(uint256 batchId) external view returns (bool);
    function getBatchOwnerAndPending(
        uint256 batchId
    ) external view returns (address currentOwner, address pendingReceiver, PharmaTypes.BatchStatus status);
    function getTempBounds(uint256 batchId) external view returns (int16 minTemp, int16 maxTemp);
    function flagBatchFromMonitor(uint256 batchId, string calldata reason) external;
}
