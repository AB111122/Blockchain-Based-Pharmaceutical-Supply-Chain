// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {PharmaTypes} from "./PharmaTypes.sol";

/// @notice Centralized custom errors for gas-efficient reverts across all PharmaChain contracts.
library PharmaErrors {
    // Common / Access
    error ZeroAddress();
    error EmptyString(string field);
    error Unauthorized(address caller);
    error InvalidRole(PharmaTypes.ParticipantRole role);
    error ParticipantNotFound(address wallet);
    error ParticipantAlreadyExists(address wallet);
    error ParticipantNotPending(address wallet);
    error ParticipantNotApproved(address wallet);
    error InvalidPagination();

    // DrugRegistry
    error DuplicateApprovalNumber(string approvalNo);
    error DrugNotFound(uint256 drugId);
    error DrugInactive(uint256 drugId);

    // BatchManager
    error BatchNotFound(uint256 batchId);
    error InvalidDates(uint64 mfgDate, uint64 expiryDate);
    error InvalidQuantity(uint32 quantity);
    error InvalidTemperatureRange(int16 minTemp, int16 maxTemp);
    error InvalidMerkleRoot();
    error InvalidStatusTransition(PharmaTypes.BatchStatus from, PharmaTypes.BatchStatus to);
    error NotBatchOwner(address caller, address owner);
    error InvalidNextRole(PharmaTypes.ParticipantRole fromRole, PharmaTypes.ParticipantRole toRole);
    error SelfTransferNotAllowed();
    error NoActiveTransfer(uint256 batchId);
    error NotTransferSender(address caller, address sender);
    error NotTransferReceiver(address caller, address receiver);
    error DirectTransferNotAllowed();
    error BatchAlreadyExpired(uint256 batchId, uint64 expiryDate);
    error BatchNotYetExpired(uint256 batchId, uint64 expiryDate);
    error BatchIsRecalled(uint256 batchId);
    error BatchNotRecalled(uint256 batchId);
    error BatchIsFlagged(uint256 batchId);
    error BatchNotFlagged(uint256 batchId);
    error BatchNotRejected(uint256 batchId);
    error RecallAlreadyAcknowledged(uint256 batchId, address holder);
    error ArrayLengthMismatch();
    error EmptyDispenseList();
    error InsufficientRemainingQuantity(uint32 requested, uint32 remaining);
    error InvalidUnitProof(string serial);
    error UnitAlreadyDispensed(string serial);
    error NotColdChainMonitor(address caller);

    // ColdChainMonitor
    error SensorAlreadyRegistered(address sensor);
    error SensorNotFound(address sensor);
    error InvalidTimestamp(uint64 readingTimestamp, uint256 blockTimestamp);
    error UnauthorizedTemperatureRecorder(address caller, uint256 batchId);
}
