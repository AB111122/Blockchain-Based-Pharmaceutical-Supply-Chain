// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {PharmaTypes} from "../libraries/PharmaTypes.sol";

interface IDrugRegistry {
    function drugExists(uint256 drugId) external view returns (bool);
    function isDrugActive(uint256 drugId) external view returns (bool);
    function getDrug(uint256 drugId) external view returns (PharmaTypes.Drug memory);
}
