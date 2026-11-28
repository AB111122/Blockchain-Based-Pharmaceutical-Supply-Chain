// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

library PharmaTypes {
    enum ParticipantRole {
        None,
        Admin,
        Manufacturer,
        Distributor,
        Wholesaler,
        Pharmacy
    }

    enum ParticipantStatus {
        None,
        Pending,
        Approved,
        Rejected,
        Revoked
    }

    enum BatchStatus {
        Manufactured,          // 0
        QualityApproved,       // 1
        InTransit,             // 2
        ReceivedByDistributor, // 3
        ReceivedByWholesaler,  // 4
        ReceivedByPharmacy,    // 5
        PartiallyDispensed,    // 6
        Dispensed,             // 7
        Recalled,              // 8
        Expired,               // 9
        Flagged,               // 10
        Rejected               // 11
    }

    struct Participant {
        address wallet;
        ParticipantRole role;
        ParticipantStatus status;
        uint64 registeredAt;
        uint64 updatedAt;
        string name;
        string licenseNo;
        string location;
    }

    struct Drug {
        uint256 drugId;
        address manufacturer;
        uint64 registeredAt;
        bool active;
        string name;
        string genericName;
        string dosageForm;
        string strength;
        string storageConditions;
        string approvalNo;
        string atcCode;
    }

    struct Batch {
        uint256 batchId;
        uint256 drugId;
        address manufacturer;
        address currentOwner;
        uint64 mfgDate;
        uint64 expiryDate;
        uint32 quantity;
        uint32 remainingQuantity;
        int16 minTemp; // Scaled x10 (e.g., 2.5C => 25, -20.0C => -200)
        int16 maxTemp; // Scaled x10
        BatchStatus status;
        BatchStatus preSideStateStatus;
        bool mintedByApproved;
        bytes32 unitsMerkleRoot;
        string certificateCID;
        string recallReason;
    }

    struct PendingTransfer {
        address from;
        address to;
        uint64 initiatedAt;
        BatchStatus previousStatus;
        bool active;
    }

    /// @dev Packed into 1 storage slot (20 + 1 + 8 = 29 bytes) for gas efficiency.
    struct HistoryEntry {
        address actor;
        BatchStatus status;
        uint64 timestamp;
    }

    struct TempReading {
        address recorder;
        int16 tempScaled;
        int32 latScaled;  // Scaled x1e6
        int32 lngScaled;  // Scaled x1e6
        uint64 timestamp;
        bool breach;
        string locationLabel;
    }

    struct Sensor {
        address sensorAddress;
        address ownerOrg;
        uint64 registeredAt;
        bool active;
        string deviceId;
    }

    struct DrugInput {
        string name;
        string genericName;
        string dosageForm;
        string strength;
        string storageConditions;
        string approvalNo;
        string atcCode;
    }

    struct BatchInput {
        uint256 drugId;
        uint64 mfgDate;
        uint64 expiryDate;
        uint32 quantity;
        int16 minTemp;
        int16 maxTemp;
        string certificateCID;
        bytes32 unitsMerkleRoot;
    }
}
