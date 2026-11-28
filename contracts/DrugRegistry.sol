// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {PharmaTypes} from "./libraries/PharmaTypes.sol";
import {PharmaErrors} from "./libraries/PharmaErrors.sol";
import {IRoleRegistry} from "./interfaces/IRoleRegistry.sol";
import {IDrugRegistry} from "./interfaces/IDrugRegistry.sol";

/**
 * @title DrugRegistry
 * @notice Canonical on-chain registry of regulatory-approved pharmaceutical formulations.
 * @dev Enforces unique regulatory approval numbers and manufacturer role authorization.
 */
contract DrugRegistry is Pausable, IDrugRegistry {
    IRoleRegistry public immutable roleRegistry;

    uint256 private _nextDrugId = 1;
    mapping(uint256 => PharmaTypes.Drug) private _drugs;
    mapping(bytes32 => bool) private _approvalNoUsed;
    mapping(address => uint256[]) private _manufacturerDrugs;

    event DrugRegistered(
        uint256 indexed drugId,
        address indexed manufacturer,
        string name,
        string genericName,
        string dosageForm,
        string strength,
        string storageConditions,
        string approvalNo,
        string atcCode,
        uint64 timestamp
    );
    event DrugStatusUpdated(
        uint256 indexed drugId,
        bool active,
        address indexed updatedBy,
        uint64 timestamp
    );

    modifier onlyAdmin() {
        if (!roleRegistry.isAdmin(msg.sender)) {
            revert PharmaErrors.Unauthorized(msg.sender);
        }
        _;
    }

    modifier onlyApprovedManufacturer() {
        if (
            !roleRegistry.isApprovedWithRole(
                msg.sender,
                PharmaTypes.ParticipantRole.Manufacturer
            )
        ) {
            revert PharmaErrors.Unauthorized(msg.sender);
        }
        _;
    }

    constructor(address roleRegistryAddress) {
        if (roleRegistryAddress == address(0)) revert PharmaErrors.ZeroAddress();
        roleRegistry = IRoleRegistry(roleRegistryAddress);
    }

    /// @notice Approved manufacturer registers a new pharmaceutical product.
    function registerDrug(
        PharmaTypes.DrugInput calldata input
    ) external onlyApprovedManufacturer whenNotPaused returns (uint256 drugId) {
        if (bytes(input.name).length == 0) revert PharmaErrors.EmptyString("name");
        if (bytes(input.genericName).length == 0) revert PharmaErrors.EmptyString("genericName");
        if (bytes(input.dosageForm).length == 0) revert PharmaErrors.EmptyString("dosageForm");
        if (bytes(input.strength).length == 0) revert PharmaErrors.EmptyString("strength");
        if (bytes(input.storageConditions).length == 0) {
            revert PharmaErrors.EmptyString("storageConditions");
        }
        if (bytes(input.approvalNo).length == 0) revert PharmaErrors.EmptyString("approvalNo");
        if (bytes(input.atcCode).length == 0) revert PharmaErrors.EmptyString("atcCode");

        bytes32 approvalHash = keccak256(bytes(input.approvalNo));
        if (_approvalNoUsed[approvalHash]) {
            revert PharmaErrors.DuplicateApprovalNumber(input.approvalNo);
        }

        _approvalNoUsed[approvalHash] = true;
        drugId = _nextDrugId++;
        uint64 nowTs = uint64(block.timestamp);

        PharmaTypes.Drug storage drug = _drugs[drugId];
        drug.drugId = drugId;
        drug.manufacturer = msg.sender;
        drug.registeredAt = nowTs;
        drug.active = true;
        drug.name = input.name;
        drug.genericName = input.genericName;
        drug.dosageForm = input.dosageForm;
        drug.strength = input.strength;
        drug.storageConditions = input.storageConditions;
        drug.approvalNo = input.approvalNo;
        drug.atcCode = input.atcCode;

        _manufacturerDrugs[msg.sender].push(drugId);

        _emitDrugRegistered(drugId);
    }

    function _emitDrugRegistered(uint256 drugId) internal {
        PharmaTypes.Drug storage drug = _drugs[drugId];
        emit DrugRegistered(
            drugId,
            drug.manufacturer,
            drug.name,
            drug.genericName,
            drug.dosageForm,
            drug.strength,
            drug.storageConditions,
            drug.approvalNo,
            drug.atcCode,
            drug.registeredAt
        );
    }

    /// @notice Admin or owning manufacturer can deactivate/reactivate a drug formulation.
    function setDrugActive(uint256 drugId, bool active) external whenNotPaused {
        PharmaTypes.Drug storage drug = _drugs[drugId];
        if (drug.drugId == 0) revert PharmaErrors.DrugNotFound(drugId);
        if (!roleRegistry.isAdmin(msg.sender) && drug.manufacturer != msg.sender) {
            revert PharmaErrors.Unauthorized(msg.sender);
        }

        drug.active = active;
        emit DrugStatusUpdated(drugId, active, msg.sender, uint64(block.timestamp));
    }

    function pause() external onlyAdmin {
        _pause();
    }

    function unpause() external onlyAdmin {
        _unpause();
    }

    // ============ View Functions ============

    function drugExists(uint256 drugId) external view override returns (bool) {
        return _drugs[drugId].drugId != 0;
    }

    function isDrugActive(uint256 drugId) external view override returns (bool) {
        return _drugs[drugId].drugId != 0 && _drugs[drugId].active;
    }

    function getDrug(uint256 drugId) external view override returns (PharmaTypes.Drug memory) {
        if (_drugs[drugId].drugId == 0) revert PharmaErrors.DrugNotFound(drugId);
        return _drugs[drugId];
    }

    function getDrugCount() external view returns (uint256) {
        return _nextDrugId - 1;
    }

    function getDrugsByManufacturer(
        address manufacturer
    ) external view returns (uint256[] memory) {
        return _manufacturerDrugs[manufacturer];
    }

    function getDrugs(
        uint256 offset,
        uint256 limit
    ) external view returns (PharmaTypes.Drug[] memory list) {
        if (limit == 0) revert PharmaErrors.InvalidPagination();
        uint256 total = _nextDrugId - 1;
        if (offset >= total) {
            return new PharmaTypes.Drug[](0);
        }
        uint256 end = offset + limit;
        if (end > total) end = total;
        uint256 len = end - offset;
        list = new PharmaTypes.Drug[](len);
        for (uint256 i = 0; i < len; ++i) {
            list[i] = _drugs[offset + i + 1];
        }
    }
}
