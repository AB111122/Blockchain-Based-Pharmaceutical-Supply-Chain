// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC721} from "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {MerkleProof} from "@openzeppelin/contracts/utils/cryptography/MerkleProof.sol";
import {PharmaTypes} from "./libraries/PharmaTypes.sol";
import {PharmaErrors} from "./libraries/PharmaErrors.sol";
import {IRoleRegistry} from "./interfaces/IRoleRegistry.sol";
import {IDrugRegistry} from "./interfaces/IDrugRegistry.sol";
import {IBatchManager} from "./interfaces/IBatchManager.sol";

/**
 * @title BatchManager
 * @notice ERC-721 pharmaceutical batch registry with strict state-machine custody, Merkle unit dispensing,
 *         recall enforcement, expiry handling, and public authenticity verification.
 * @dev Direct ERC-721 transfers are blocked; custody changes occur exclusively via the two-step handshake.
 */
contract BatchManager is ERC721, Pausable, ReentrancyGuard, IBatchManager {
    IRoleRegistry public immutable roleRegistry;
    IDrugRegistry public immutable drugRegistry;
    address public coldChainMonitor;

    uint256 private _nextBatchId = 1;
    bool private _inCustodyTransfer;

    mapping(uint256 => PharmaTypes.Batch) private _batches;
    mapping(uint256 => PharmaTypes.PendingTransfer) private _pendingTransfers;
    mapping(uint256 => PharmaTypes.HistoryEntry[]) private _batchHistory;
    mapping(uint256 => mapping(bytes32 => bool)) private _dispensedUnits;
    mapping(uint256 => mapping(address => bool)) private _recallAcknowledged;
    mapping(uint256 => uint256) private _recallAckCount;

    event ColdChainMonitorUpdated(address indexed monitor, uint64 timestamp);
    event BatchCreated(
        uint256 indexed batchId,
        uint256 indexed drugId,
        address indexed manufacturer,
        uint64 mfgDate,
        uint64 expiryDate,
        uint32 quantity,
        int16 minTemp,
        int16 maxTemp,
        string certificateCID,
        bytes32 unitsMerkleRoot,
        uint64 timestamp
    );
    event BatchStatusChanged(
        uint256 indexed batchId,
        PharmaTypes.BatchStatus indexed previousStatus,
        PharmaTypes.BatchStatus indexed newStatus,
        address actor,
        uint64 timestamp
    );
    event QualityApproved(
        uint256 indexed batchId,
        address indexed approvedBy,
        string certificateCID,
        uint64 timestamp
    );
    event TransferInitiated(
        uint256 indexed batchId,
        address indexed from,
        address indexed to,
        uint64 timestamp
    );
    event TransferAccepted(
        uint256 indexed batchId,
        address indexed from,
        address indexed to,
        PharmaTypes.BatchStatus newStatus,
        uint64 timestamp
    );
    event TransferRejected(
        uint256 indexed batchId,
        address indexed from,
        address indexed rejectedBy,
        string reason,
        uint64 timestamp
    );
    event TransferCancelled(
        uint256 indexed batchId,
        address indexed cancelledBy,
        address indexed intendedReceiver,
        uint64 timestamp
    );
    event UnitsDispensed(
        uint256 indexed batchId,
        address indexed pharmacy,
        uint32 count,
        uint32 remainingQuantity,
        uint64 timestamp
    );
    event BatchRecalled(
        uint256 indexed batchId,
        address indexed recalledBy,
        string reason,
        uint64 timestamp
    );
    event RecallAcknowledged(
        uint256 indexed batchId,
        address indexed holder,
        uint64 timestamp
    );
    event BatchExpired(
        uint256 indexed batchId,
        address indexed markedBy,
        uint64 expiryDate,
        uint64 timestamp
    );
    event BatchFlagged(
        uint256 indexed batchId,
        address indexed flaggedBy,
        string reason,
        uint64 timestamp
    );
    event SideStateResolved(
        uint256 indexed batchId,
        PharmaTypes.BatchStatus indexed resolvedFrom,
        PharmaTypes.BatchStatus indexed resolvedTo,
        address resolvedBy,
        string reason,
        uint64 timestamp
    );

    modifier onlyAdmin() {
        if (!roleRegistry.isAdmin(msg.sender)) {
            revert PharmaErrors.Unauthorized(msg.sender);
        }
        _;
    }

    modifier batchMustExist(uint256 batchId) {
        if (_batches[batchId].batchId == 0) {
            revert PharmaErrors.BatchNotFound(batchId);
        }
        _;
    }

    constructor(
        address roleRegistryAddress,
        address drugRegistryAddress
    ) ERC721("PharmaChain Batch", "PHARMA") {
        if (roleRegistryAddress == address(0)) revert PharmaErrors.ZeroAddress();
        if (drugRegistryAddress == address(0)) revert PharmaErrors.ZeroAddress();
        roleRegistry = IRoleRegistry(roleRegistryAddress);
        drugRegistry = IDrugRegistry(drugRegistryAddress);
    }

    /// @notice Wires the ColdChainMonitor module authorized to flag batches on temperature breach.
    function setColdChainMonitor(address monitor) external onlyAdmin {
        if (monitor == address(0)) revert PharmaErrors.ZeroAddress();
        coldChainMonitor = monitor;
        emit ColdChainMonitorUpdated(monitor, uint64(block.timestamp));
    }

    /**
     * @notice Explicit state transition table encoded as per-state bitmasks.
     * @dev Side-state rules:
     *  - Flagged: resumable to preSideStateStatus (via resolveFlag by Admin) or escalated to Recalled.
     *  - Rejected: resumable to preSideStateStatus (via resolveRejected by Admin) or escalated to Recalled.
     *  - Recalled: terminal. Can be entered from any non-Recalled state (including Dispensed for patient alerts).
     *  - Expired: terminal. Can be entered from active pre-dispensed states once past expiryDate.
     *  - Dispensed: terminal for custody/dispensing (only recallable for post-dispense patient safety notices).
     */
    function isTransitionAllowed(
        PharmaTypes.BatchStatus from,
        PharmaTypes.BatchStatus to
    ) public pure returns (bool) {
        // Bit positions correspond to PharmaTypes.BatchStatus enum indices (0..11):
        // 0:Manufactured, 1:QualityApproved, 2:InTransit, 3:ReceivedByDistributor,
        // 4:ReceivedByWholesaler, 5:ReceivedByPharmacy, 6:PartiallyDispensed,
        // 7:Dispensed, 8:Recalled, 9:Expired, 10:Flagged, 11:Rejected
        uint16 mask;
        if (from == PharmaTypes.BatchStatus.Manufactured) {
            mask = (1 << 1) | (1 << 8) | (1 << 9) | (1 << 10);
        } else if (from == PharmaTypes.BatchStatus.QualityApproved) {
            mask = (1 << 2) | (1 << 8) | (1 << 9) | (1 << 10);
        } else if (from == PharmaTypes.BatchStatus.InTransit) {
            mask = (1 << 1) | (1 << 3) | (1 << 4) | (1 << 5) | (1 << 8) | (1 << 9) | (1 << 10) | (1 << 11);
        } else if (from == PharmaTypes.BatchStatus.ReceivedByDistributor) {
            mask = (1 << 2) | (1 << 8) | (1 << 9) | (1 << 10);
        } else if (from == PharmaTypes.BatchStatus.ReceivedByWholesaler) {
            mask = (1 << 2) | (1 << 8) | (1 << 9) | (1 << 10);
        } else if (from == PharmaTypes.BatchStatus.ReceivedByPharmacy) {
            mask = (1 << 6) | (1 << 7) | (1 << 8) | (1 << 9) | (1 << 10);
        } else if (from == PharmaTypes.BatchStatus.PartiallyDispensed) {
            mask = (1 << 6) | (1 << 7) | (1 << 8) | (1 << 9) | (1 << 10);
        } else if (from == PharmaTypes.BatchStatus.Dispensed) {
            mask = (1 << 8);
        } else if (from == PharmaTypes.BatchStatus.Recalled) {
            mask = 0;
        } else if (from == PharmaTypes.BatchStatus.Expired) {
            mask = (1 << 8);
        } else if (from == PharmaTypes.BatchStatus.Flagged) {
            mask = (1 << 0) | (1 << 1) | (1 << 2) | (1 << 3) | (1 << 4) | (1 << 5) | (1 << 6) | (1 << 8) | (1 << 9);
        } else if (from == PharmaTypes.BatchStatus.Rejected) {
            mask = (1 << 1) | (1 << 3) | (1 << 4) | (1 << 8) | (1 << 9);
        }
        return (mask & (uint16(1) << uint8(to))) != 0;
    }

    /// @notice Approved manufacturer mints a new ERC-721 batch token (`tokenId == batchId`).
    function createBatch(
        PharmaTypes.BatchInput calldata input
    ) external whenNotPaused nonReentrant returns (uint256 batchId) {
        if (
            !roleRegistry.isApprovedWithRole(
                msg.sender,
                PharmaTypes.ParticipantRole.Manufacturer
            )
        ) {
            revert PharmaErrors.Unauthorized(msg.sender);
        }
        if (!drugRegistry.drugExists(input.drugId)) revert PharmaErrors.DrugNotFound(input.drugId);
        if (!drugRegistry.isDrugActive(input.drugId)) revert PharmaErrors.DrugInactive(input.drugId);
        if (
            input.mfgDate > block.timestamp ||
            input.expiryDate <= input.mfgDate ||
            input.expiryDate <= block.timestamp
        ) {
            revert PharmaErrors.InvalidDates(input.mfgDate, input.expiryDate);
        }
        if (input.quantity == 0) revert PharmaErrors.InvalidQuantity(input.quantity);
        if (input.minTemp >= input.maxTemp) {
            revert PharmaErrors.InvalidTemperatureRange(input.minTemp, input.maxTemp);
        }
        if (bytes(input.certificateCID).length == 0) {
            revert PharmaErrors.EmptyString("certificateCID");
        }
        if (input.unitsMerkleRoot == bytes32(0)) revert PharmaErrors.InvalidMerkleRoot();

        batchId = _nextBatchId++;
        uint64 nowTs = uint64(block.timestamp);

        PharmaTypes.Batch storage batch = _batches[batchId];
        batch.batchId = batchId;
        batch.drugId = input.drugId;
        batch.manufacturer = msg.sender;
        batch.currentOwner = msg.sender;
        batch.mfgDate = input.mfgDate;
        batch.expiryDate = input.expiryDate;
        batch.quantity = input.quantity;
        batch.remainingQuantity = input.quantity;
        batch.minTemp = input.minTemp;
        batch.maxTemp = input.maxTemp;
        batch.status = PharmaTypes.BatchStatus.Manufactured;
        batch.preSideStateStatus = PharmaTypes.BatchStatus.Manufactured;
        batch.mintedByApproved = true;
        batch.unitsMerkleRoot = input.unitsMerkleRoot;
        batch.certificateCID = input.certificateCID;

        _batchHistory[batchId].push(
            PharmaTypes.HistoryEntry({
                actor: msg.sender,
                status: PharmaTypes.BatchStatus.Manufactured,
                timestamp: nowTs
            })
        );

        _safeMint(msg.sender, batchId);
        _emitBatchCreated(batchId, nowTs);
    }

    function _emitBatchCreated(uint256 batchId, uint64 nowTs) internal {
        PharmaTypes.Batch storage b = _batches[batchId];
        emit BatchCreated(
            batchId,
            b.drugId,
            b.manufacturer,
            b.mfgDate,
            b.expiryDate,
            b.quantity,
            b.minTemp,
            b.maxTemp,
            b.certificateCID,
            b.unitsMerkleRoot,
            nowTs
        );
    }

    /// @notice Approves quality for a newly manufactured batch (Manufactured -> QualityApproved).
    function approveQuality(
        uint256 batchId,
        string calldata updatedCertificateCID
    ) external whenNotPaused batchMustExist(batchId) {
        PharmaTypes.Batch storage batch = _batches[batchId];
        bool isManufacturerOwner = batch.manufacturer == msg.sender &&
            roleRegistry.isApprovedWithRole(msg.sender, PharmaTypes.ParticipantRole.Manufacturer);
        if (!isManufacturerOwner && !roleRegistry.isAdmin(msg.sender)) {
            revert PharmaErrors.Unauthorized(msg.sender);
        }
        if (block.timestamp >= batch.expiryDate) {
            revert PharmaErrors.BatchAlreadyExpired(batchId, batch.expiryDate);
        }

        if (bytes(updatedCertificateCID).length > 0) {
            batch.certificateCID = updatedCertificateCID;
        }

        _transitionStatus(batchId, PharmaTypes.BatchStatus.QualityApproved, msg.sender);
        emit QualityApproved(batchId, msg.sender, batch.certificateCID, uint64(block.timestamp));
    }

    /// @notice Step 1 of custody handshake: current owner initiates transfer to approved next-role participant.
    function initiateTransfer(
        uint256 batchId,
        address to
    ) external whenNotPaused batchMustExist(batchId) {
        if (to == address(0)) revert PharmaErrors.ZeroAddress();
        if (to == msg.sender) revert PharmaErrors.SelfTransferNotAllowed();

        PharmaTypes.Batch storage batch = _batches[batchId];
        if (batch.currentOwner != msg.sender) {
            revert PharmaErrors.NotBatchOwner(msg.sender, batch.currentOwner);
        }
        if (!roleRegistry.isApproved(msg.sender)) {
            revert PharmaErrors.ParticipantNotApproved(msg.sender);
        }
        if (batch.status == PharmaTypes.BatchStatus.Recalled) {
            revert PharmaErrors.BatchIsRecalled(batchId);
        }
        if (batch.status == PharmaTypes.BatchStatus.Flagged) {
            revert PharmaErrors.BatchIsFlagged(batchId);
        }
        if (block.timestamp >= batch.expiryDate) {
            revert PharmaErrors.BatchAlreadyExpired(batchId, batch.expiryDate);
        }

        PharmaTypes.ParticipantRole fromRole = roleRegistry.getParticipantRole(msg.sender);
        PharmaTypes.ParticipantRole expectedToRole = _expectedNextRole(fromRole, batch.status);

        if (!roleRegistry.isApprovedWithRole(to, expectedToRole)) {
            PharmaTypes.ParticipantRole actualToRole = roleRegistry.getParticipantRole(to);
            if (!roleRegistry.isApproved(to)) {
                revert PharmaErrors.ParticipantNotApproved(to);
            }
            revert PharmaErrors.InvalidNextRole(fromRole, actualToRole);
        }

        PharmaTypes.BatchStatus prevStatus = batch.status;
        uint64 nowTs = uint64(block.timestamp);

        _pendingTransfers[batchId] = PharmaTypes.PendingTransfer({
            from: msg.sender,
            to: to,
            initiatedAt: nowTs,
            previousStatus: prevStatus,
            active: true
        });

        _transitionStatus(batchId, PharmaTypes.BatchStatus.InTransit, msg.sender);
        emit TransferInitiated(batchId, msg.sender, to, nowTs);
    }

    /// @notice Sender cancels an unaccepted pending transfer, restoring the pre-transit status.
    function cancelTransfer(uint256 batchId) external whenNotPaused batchMustExist(batchId) {
        PharmaTypes.Batch storage batch = _batches[batchId];
        PharmaTypes.PendingTransfer storage pt = _pendingTransfers[batchId];

        if (!pt.active) revert PharmaErrors.NoActiveTransfer(batchId);
        if (pt.from != msg.sender) revert PharmaErrors.NotTransferSender(msg.sender, pt.from);
        if (batch.status == PharmaTypes.BatchStatus.Flagged) {
            revert PharmaErrors.BatchIsFlagged(batchId);
        }

        address intendedTo = pt.to;
        PharmaTypes.BatchStatus restoreStatus = pt.previousStatus;
        delete _pendingTransfers[batchId];

        _transitionStatus(batchId, restoreStatus, msg.sender);
        emit TransferCancelled(batchId, msg.sender, intendedTo, uint64(block.timestamp));
    }

    /// @notice Step 2a of custody handshake: designated receiver accepts custody and receives the ERC-721 token.
    function acceptTransfer(
        uint256 batchId
    ) external whenNotPaused nonReentrant batchMustExist(batchId) {
        PharmaTypes.Batch storage batch = _batches[batchId];
        PharmaTypes.PendingTransfer storage pt = _pendingTransfers[batchId];

        if (!pt.active) revert PharmaErrors.NoActiveTransfer(batchId);
        if (pt.to != msg.sender) revert PharmaErrors.NotTransferReceiver(msg.sender, pt.to);
        if (batch.status == PharmaTypes.BatchStatus.Recalled) {
            revert PharmaErrors.BatchIsRecalled(batchId);
        }
        if (batch.status == PharmaTypes.BatchStatus.Flagged) {
            revert PharmaErrors.BatchIsFlagged(batchId);
        }
        if (block.timestamp >= batch.expiryDate) {
            revert PharmaErrors.BatchAlreadyExpired(batchId, batch.expiryDate);
        }
        if (!roleRegistry.isApproved(msg.sender)) {
            revert PharmaErrors.ParticipantNotApproved(msg.sender);
        }

        PharmaTypes.ParticipantRole receiverRole = roleRegistry.getParticipantRole(msg.sender);
        PharmaTypes.BatchStatus targetStatus = _receivedStatusForRole(receiverRole);

        address previousOwner = pt.from;
        delete _pendingTransfers[batchId];

        batch.currentOwner = msg.sender;
        _inCustodyTransfer = true;
        _transfer(previousOwner, msg.sender, batchId);
        _inCustodyTransfer = false;

        _transitionStatus(batchId, targetStatus, msg.sender);
        emit TransferAccepted(batchId, previousOwner, msg.sender, targetStatus, uint64(block.timestamp));
    }

    /// @notice Step 2b of custody handshake: receiver rejects incoming shipment, placing batch into Rejected quarantine.
    function rejectTransfer(
        uint256 batchId,
        string calldata reason
    ) external whenNotPaused batchMustExist(batchId) {
        if (bytes(reason).length == 0) revert PharmaErrors.EmptyString("reason");

        PharmaTypes.Batch storage batch = _batches[batchId];
        PharmaTypes.PendingTransfer storage pt = _pendingTransfers[batchId];

        if (!pt.active) revert PharmaErrors.NoActiveTransfer(batchId);
        if (pt.to != msg.sender) revert PharmaErrors.NotTransferReceiver(msg.sender, pt.to);

        address sender = pt.from;
        batch.preSideStateStatus = pt.previousStatus;
        delete _pendingTransfers[batchId];

        _transitionStatus(batchId, PharmaTypes.BatchStatus.Rejected, msg.sender);
        emit TransferRejected(batchId, sender, msg.sender, reason, uint64(block.timestamp));
    }

    /// @notice Admin resolves a Rejected batch: either resumes to pre-shipment state after QA or escalates to Recalled.
    function resolveRejected(
        uint256 batchId,
        bool resumeToPrevious,
        string calldata reason
    ) external onlyAdmin whenNotPaused batchMustExist(batchId) {
        if (bytes(reason).length == 0) revert PharmaErrors.EmptyString("reason");
        PharmaTypes.Batch storage batch = _batches[batchId];
        if (batch.status != PharmaTypes.BatchStatus.Rejected) {
            revert PharmaErrors.BatchNotRejected(batchId);
        }

        PharmaTypes.BatchStatus target = resumeToPrevious
            ? batch.preSideStateStatus
            : PharmaTypes.BatchStatus.Recalled;

        if (!resumeToPrevious) {
            batch.recallReason = reason;
        }

        _transitionStatus(batchId, target, msg.sender);
        emit SideStateResolved(
            batchId,
            PharmaTypes.BatchStatus.Rejected,
            target,
            msg.sender,
            reason,
            uint64(block.timestamp)
        );
        if (!resumeToPrevious) {
            emit BatchRecalled(batchId, msg.sender, reason, uint64(block.timestamp));
        }
    }

    /// @notice Admin manually flags a batch for investigation.
    function flagBatch(
        uint256 batchId,
        string calldata reason
    ) external onlyAdmin whenNotPaused batchMustExist(batchId) {
        if (bytes(reason).length == 0) revert PharmaErrors.EmptyString("reason");
        _applyFlag(batchId, msg.sender, reason);
    }

    /// @notice Called exclusively by ColdChainMonitor when a temperature breach occurs.
    function flagBatchFromMonitor(
        uint256 batchId,
        string calldata reason
    ) external override whenNotPaused batchMustExist(batchId) {
        if (msg.sender != coldChainMonitor) {
            revert PharmaErrors.NotColdChainMonitor(msg.sender);
        }
        PharmaTypes.Batch storage batch = _batches[batchId];
        // Ignore auto-flag if already terminal or already Flagged/Rejected
        if (
            batch.status == PharmaTypes.BatchStatus.Flagged ||
            batch.status == PharmaTypes.BatchStatus.Recalled ||
            batch.status == PharmaTypes.BatchStatus.Expired ||
            batch.status == PharmaTypes.BatchStatus.Dispensed ||
            batch.status == PharmaTypes.BatchStatus.Rejected
        ) {
            return;
        }
        _applyFlag(batchId, msg.sender, reason);
    }

    /// @notice Admin resolves a Flagged batch: either approves resume to pre-flag status or recalls it.
    function resolveFlag(
        uint256 batchId,
        bool approveResume,
        string calldata reason
    ) external onlyAdmin whenNotPaused batchMustExist(batchId) {
        if (bytes(reason).length == 0) revert PharmaErrors.EmptyString("reason");
        PharmaTypes.Batch storage batch = _batches[batchId];
        if (batch.status != PharmaTypes.BatchStatus.Flagged) {
            revert PharmaErrors.BatchNotFlagged(batchId);
        }

        PharmaTypes.BatchStatus target = approveResume
            ? batch.preSideStateStatus
            : PharmaTypes.BatchStatus.Recalled;

        if (!approveResume) {
            delete _pendingTransfers[batchId];
            batch.recallReason = reason;
        }

        _transitionStatus(batchId, target, msg.sender);
        emit SideStateResolved(
            batchId,
            PharmaTypes.BatchStatus.Flagged,
            target,
            msg.sender,
            reason,
            uint64(block.timestamp)
        );
        if (!approveResume) {
            emit BatchRecalled(batchId, msg.sender, reason, uint64(block.timestamp));
        }
    }

    /// @notice Approved Pharmacy holding the batch dispenses verified individual units via Merkle proofs.
    function dispenseUnits(
        uint256 batchId,
        string[] calldata serials,
        bytes32[][] calldata proofs
    ) external whenNotPaused nonReentrant batchMustExist(batchId) {
        PharmaTypes.Batch storage batch = _batches[batchId];

        if (batch.currentOwner != msg.sender) {
            revert PharmaErrors.NotBatchOwner(msg.sender, batch.currentOwner);
        }
        if (
            !roleRegistry.isApprovedWithRole(msg.sender, PharmaTypes.ParticipantRole.Pharmacy)
        ) {
            revert PharmaErrors.Unauthorized(msg.sender);
        }
        if (batch.status == PharmaTypes.BatchStatus.Recalled) {
            revert PharmaErrors.BatchIsRecalled(batchId);
        }
        if (batch.status == PharmaTypes.BatchStatus.Flagged) {
            revert PharmaErrors.BatchIsFlagged(batchId);
        }
        if (block.timestamp >= batch.expiryDate) {
            revert PharmaErrors.BatchAlreadyExpired(batchId, batch.expiryDate);
        }

        uint256 count = serials.length;
        if (count == 0) revert PharmaErrors.EmptyDispenseList();
        if (count != proofs.length) revert PharmaErrors.ArrayLengthMismatch();
        if (count > batch.remainingQuantity) {
            revert PharmaErrors.InsufficientRemainingQuantity(
                uint32(count),
                batch.remainingQuantity
            );
        }

        bytes32 root = batch.unitsMerkleRoot;
        for (uint256 i = 0; i < count; ++i) {
            bytes32 leaf = computeUnitLeaf(batchId, serials[i]);
            if (!MerkleProof.verify(proofs[i], root, leaf)) {
                revert PharmaErrors.InvalidUnitProof(serials[i]);
            }
            if (_dispensedUnits[batchId][leaf]) {
                revert PharmaErrors.UnitAlreadyDispensed(serials[i]);
            }
            _dispensedUnits[batchId][leaf] = true;
        }

        uint32 newRemaining = batch.remainingQuantity - uint32(count);
        batch.remainingQuantity = newRemaining;

        PharmaTypes.BatchStatus nextStatus = newRemaining == 0
            ? PharmaTypes.BatchStatus.Dispensed
            : PharmaTypes.BatchStatus.PartiallyDispensed;

        _transitionStatus(batchId, nextStatus, msg.sender);
        emit UnitsDispensed(
            batchId,
            msg.sender,
            uint32(count),
            newRemaining,
            uint64(block.timestamp)
        );
    }

    /// @notice Admin or original batch manufacturer recalls a batch, permanently blocking transfer and dispensing.
    function recallBatch(
        uint256 batchId,
        string calldata reason
    ) external whenNotPaused batchMustExist(batchId) {
        if (bytes(reason).length == 0) revert PharmaErrors.EmptyString("reason");
        PharmaTypes.Batch storage batch = _batches[batchId];

        bool isBatchManufacturer = batch.manufacturer == msg.sender &&
            roleRegistry.isApprovedWithRole(msg.sender, PharmaTypes.ParticipantRole.Manufacturer);
        if (!roleRegistry.isAdmin(msg.sender) && !isBatchManufacturer) {
            revert PharmaErrors.Unauthorized(msg.sender);
        }
        if (batch.status == PharmaTypes.BatchStatus.Recalled) {
            revert PharmaErrors.BatchIsRecalled(batchId);
        }

        delete _pendingTransfers[batchId];
        batch.recallReason = reason;

        _transitionStatus(batchId, PharmaTypes.BatchStatus.Recalled, msg.sender);
        emit BatchRecalled(batchId, msg.sender, reason, uint64(block.timestamp));
    }

    /// @notice Approved participant (such as current stock holder) acknowledges receipt of a recall notice.
    function acknowledgeRecall(uint256 batchId) external whenNotPaused batchMustExist(batchId) {
        PharmaTypes.Batch storage batch = _batches[batchId];
        if (batch.status != PharmaTypes.BatchStatus.Recalled) {
            revert PharmaErrors.BatchNotRecalled(batchId);
        }
        if (!roleRegistry.isApproved(msg.sender)) {
            revert PharmaErrors.ParticipantNotApproved(msg.sender);
        }
        if (_recallAcknowledged[batchId][msg.sender]) {
            revert PharmaErrors.RecallAlreadyAcknowledged(batchId, msg.sender);
        }

        _recallAcknowledged[batchId][msg.sender] = true;
        _recallAckCount[batchId] += 1;

        emit RecallAcknowledged(batchId, msg.sender, uint64(block.timestamp));
    }

    /// @notice Callable by anyone once a batch passes its expiry timestamp.
    function markExpired(uint256 batchId) external whenNotPaused batchMustExist(batchId) {
        PharmaTypes.Batch storage batch = _batches[batchId];
        if (block.timestamp < batch.expiryDate) {
            revert PharmaErrors.BatchNotYetExpired(batchId, batch.expiryDate);
        }

        delete _pendingTransfers[batchId];
        _transitionStatus(batchId, PharmaTypes.BatchStatus.Expired, msg.sender);
        emit BatchExpired(batchId, msg.sender, batch.expiryDate, uint64(block.timestamp));
    }

    function pause() external onlyAdmin {
        _pause();
    }

    function unpause() external onlyAdmin {
        _unpause();
    }

    // ============ Public Verification & View Functions ============

    function computeUnitLeaf(
        uint256 batchId,
        string calldata serial
    ) public pure returns (bytes32) {
        return keccak256(bytes.concat(keccak256(abi.encode(batchId, serial))));
    }

    /// @notice Free view verifying a unit serial against the batch's Merkle root and dispense state.
    function verifyUnit(
        uint256 batchId,
        string calldata serial,
        bytes32[] calldata proof
    ) external view returns (bool valid, bool dispensed) {
        PharmaTypes.Batch storage batch = _batches[batchId];
        if (batch.batchId == 0) {
            return (false, false);
        }
        bytes32 leaf = computeUnitLeaf(batchId, serial);
        valid = MerkleProof.verify(proof, batch.unitsMerkleRoot, leaf);
        dispensed = _dispensedUnits[batchId][leaf];
    }

    /// @notice Free public verification view for consumers scanning a QR code (no wallet required).
    function verifyBatch(
        uint256 batchId
    )
        external
        view
        returns (
            bool exists,
            bool authentic,
            address owner,
            PharmaTypes.BatchStatus status,
            bool isExpired,
            bool isRecalled,
            uint64 expiryDate,
            uint256 historyLength
        )
    {
        PharmaTypes.Batch storage batch = _batches[batchId];
        exists = batch.batchId != 0;
        if (!exists) {
            return (false, false, address(0), PharmaTypes.BatchStatus.Manufactured, false, false, 0, 0);
        }

        isRecalled = batch.status == PharmaTypes.BatchStatus.Recalled;
        isExpired =
            batch.status == PharmaTypes.BatchStatus.Expired ||
            block.timestamp >= batch.expiryDate;
        authentic =
            batch.mintedByApproved &&
            roleRegistry.isApprovedWithRole(
                batch.manufacturer,
                PharmaTypes.ParticipantRole.Manufacturer
            );
        owner = batch.currentOwner;
        status = batch.status;
        expiryDate = batch.expiryDate;
        historyLength = _batchHistory[batchId].length;
    }

    /// @notice Paginated on-chain history getter for a batch.
    function getBatchHistory(
        uint256 batchId,
        uint256 offset,
        uint256 limit
    ) external view batchMustExist(batchId) returns (PharmaTypes.HistoryEntry[] memory entries) {
        if (limit == 0) revert PharmaErrors.InvalidPagination();
        PharmaTypes.HistoryEntry[] storage history = _batchHistory[batchId];
        uint256 total = history.length;
        if (offset >= total) {
            return new PharmaTypes.HistoryEntry[](0);
        }
        uint256 end = offset + limit;
        if (end > total) end = total;
        uint256 len = end - offset;
        entries = new PharmaTypes.HistoryEntry[](len);
        for (uint256 i = 0; i < len; ++i) {
            entries[i] = history[offset + i];
        }
    }

    function getBatch(
        uint256 batchId
    ) external view batchMustExist(batchId) returns (PharmaTypes.Batch memory) {
        return _batches[batchId];
    }

    function getPendingTransfer(
        uint256 batchId
    ) external view returns (PharmaTypes.PendingTransfer memory) {
        return _pendingTransfers[batchId];
    }

    function getBatchCount() external view returns (uint256) {
        return _nextBatchId - 1;
    }

    function hasAcknowledgedRecall(uint256 batchId, address holder) external view returns (bool) {
        return _recallAcknowledged[batchId][holder];
    }

    function getRecallAckCount(uint256 batchId) external view returns (uint256) {
        return _recallAckCount[batchId];
    }

    // ============ IBatchManager Interface Views ============

    function batchExists(uint256 batchId) external view override returns (bool) {
        return _batches[batchId].batchId != 0;
    }

    function getBatchOwnerAndPending(
        uint256 batchId
    )
        external
        view
        override
        batchMustExist(batchId)
        returns (address currentOwner, address pendingReceiver, PharmaTypes.BatchStatus status)
    {
        PharmaTypes.Batch storage batch = _batches[batchId];
        PharmaTypes.PendingTransfer storage pt = _pendingTransfers[batchId];
        return (batch.currentOwner, pt.active ? pt.to : address(0), batch.status);
    }

    function getTempBounds(
        uint256 batchId
    ) external view override batchMustExist(batchId) returns (int16 minTemp, int16 maxTemp) {
        PharmaTypes.Batch storage batch = _batches[batchId];
        return (batch.minTemp, batch.maxTemp);
    }

    // ============ Internal Helpers & ERC-721 Guard ============

    function _applyFlag(uint256 batchId, address actor, string calldata reason) internal {
        PharmaTypes.Batch storage batch = _batches[batchId];
        batch.preSideStateStatus = batch.status;
        _transitionStatus(batchId, PharmaTypes.BatchStatus.Flagged, actor);
        emit BatchFlagged(batchId, actor, reason, uint64(block.timestamp));
    }

    function _transitionStatus(
        uint256 batchId,
        PharmaTypes.BatchStatus newStatus,
        address actor
    ) internal {
        PharmaTypes.Batch storage batch = _batches[batchId];
        PharmaTypes.BatchStatus prevStatus = batch.status;
        if (!isTransitionAllowed(prevStatus, newStatus)) {
            revert PharmaErrors.InvalidStatusTransition(prevStatus, newStatus);
        }

        uint64 nowTs = uint64(block.timestamp);
        batch.status = newStatus;
        _batchHistory[batchId].push(
            PharmaTypes.HistoryEntry({actor: actor, status: newStatus, timestamp: nowTs})
        );

        emit BatchStatusChanged(batchId, prevStatus, newStatus, actor, nowTs);
    }

    function _expectedNextRole(
        PharmaTypes.ParticipantRole fromRole,
        PharmaTypes.BatchStatus currentStatus
    ) internal pure returns (PharmaTypes.ParticipantRole) {
        if (
            fromRole == PharmaTypes.ParticipantRole.Manufacturer &&
            currentStatus == PharmaTypes.BatchStatus.QualityApproved
        ) {
            return PharmaTypes.ParticipantRole.Distributor;
        }
        if (
            fromRole == PharmaTypes.ParticipantRole.Distributor &&
            currentStatus == PharmaTypes.BatchStatus.ReceivedByDistributor
        ) {
            return PharmaTypes.ParticipantRole.Wholesaler;
        }
        if (
            fromRole == PharmaTypes.ParticipantRole.Wholesaler &&
            currentStatus == PharmaTypes.BatchStatus.ReceivedByWholesaler
        ) {
            return PharmaTypes.ParticipantRole.Pharmacy;
        }
        revert PharmaErrors.InvalidStatusTransition(currentStatus, PharmaTypes.BatchStatus.InTransit);
    }

    function _receivedStatusForRole(
        PharmaTypes.ParticipantRole role
    ) internal pure returns (PharmaTypes.BatchStatus) {
        if (role == PharmaTypes.ParticipantRole.Distributor) {
            return PharmaTypes.BatchStatus.ReceivedByDistributor;
        }
        if (role == PharmaTypes.ParticipantRole.Wholesaler) {
            return PharmaTypes.BatchStatus.ReceivedByWholesaler;
        }
        if (role == PharmaTypes.ParticipantRole.Pharmacy) {
            return PharmaTypes.BatchStatus.ReceivedByPharmacy;
        }
        revert PharmaErrors.InvalidRole(role);
    }

    /// @dev Prevent direct ERC-721 transferFrom/safeTransferFrom bypassing the two-step custody handshake.
    function _update(
        address to,
        uint256 tokenId,
        address auth
    ) internal override returns (address) {
        address from = _ownerOf(tokenId);
        if (from != address(0) && !_inCustodyTransfer) {
            revert PharmaErrors.DirectTransferNotAllowed();
        }
        return super._update(to, tokenId, auth);
    }
}
