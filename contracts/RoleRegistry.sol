// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {AccessControl} from "@openzeppelin/contracts/access/AccessControl.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {PharmaTypes} from "./libraries/PharmaTypes.sol";
import {PharmaErrors} from "./libraries/PharmaErrors.sol";
import {IRoleRegistry} from "./interfaces/IRoleRegistry.sol";

/**
 * @title RoleRegistry
 * @notice Manages registration, approval, rejection, and revocation of pharmaceutical supply-chain participants.
 * @dev Uses OpenZeppelin AccessControl alongside structured participant metadata.
 */
contract RoleRegistry is AccessControl, Pausable, IRoleRegistry {
    bytes32 public constant REGULATOR_ROLE = keccak256("REGULATOR_ROLE");
    bytes32 public constant MANUFACTURER_ROLE = keccak256("MANUFACTURER_ROLE");
    bytes32 public constant DISTRIBUTOR_ROLE = keccak256("DISTRIBUTOR_ROLE");
    bytes32 public constant WHOLESALER_ROLE = keccak256("WHOLESALER_ROLE");
    bytes32 public constant PHARMACY_ROLE = keccak256("PHARMACY_ROLE");

    mapping(address => PharmaTypes.Participant) private _participants;
    address[] private _participantAddresses;

    event ParticipantRegistered(
        address indexed wallet,
        PharmaTypes.ParticipantRole indexed role,
        string name,
        string licenseNo,
        string location,
        uint64 timestamp
    );
    event RegistrationRequested(
        address indexed wallet,
        PharmaTypes.ParticipantRole indexed role,
        string name,
        string licenseNo,
        string location,
        uint64 timestamp
    );
    event ParticipantApproved(
        address indexed wallet,
        PharmaTypes.ParticipantRole indexed role,
        address indexed approvedBy,
        uint64 timestamp
    );
    event ParticipantRejected(
        address indexed wallet,
        address indexed rejectedBy,
        string reason,
        uint64 timestamp
    );
    event ParticipantRevoked(
        address indexed wallet,
        PharmaTypes.ParticipantRole indexed previousRole,
        address indexed revokedBy,
        string reason,
        uint64 timestamp
    );

    modifier onlyAdmin() {
        if (!hasRole(DEFAULT_ADMIN_ROLE, msg.sender) && !hasRole(REGULATOR_ROLE, msg.sender)) {
            revert PharmaErrors.Unauthorized(msg.sender);
        }
        _;
    }

    constructor(
        address initialAdmin,
        string memory adminName,
        string memory adminLicenseNo,
        string memory adminLocation
    ) {
        if (initialAdmin == address(0)) revert PharmaErrors.ZeroAddress();
        if (bytes(adminName).length == 0) revert PharmaErrors.EmptyString("adminName");
        if (bytes(adminLicenseNo).length == 0) revert PharmaErrors.EmptyString("adminLicenseNo");
        if (bytes(adminLocation).length == 0) revert PharmaErrors.EmptyString("adminLocation");

        _grantRole(DEFAULT_ADMIN_ROLE, initialAdmin);
        _grantRole(REGULATOR_ROLE, initialAdmin);

        uint64 nowTs = uint64(block.timestamp);
        _participants[initialAdmin] = PharmaTypes.Participant({
            wallet: initialAdmin,
            role: PharmaTypes.ParticipantRole.Admin,
            status: PharmaTypes.ParticipantStatus.Approved,
            registeredAt: nowTs,
            updatedAt: nowTs,
            name: adminName,
            licenseNo: adminLicenseNo,
            location: adminLocation
        });
        _participantAddresses.push(initialAdmin);

        emit ParticipantRegistered(
            initialAdmin,
            PharmaTypes.ParticipantRole.Admin,
            adminName,
            adminLicenseNo,
            adminLocation,
            nowTs
        );
    }

    /// @notice Admin directly registers and approves a supply-chain participant.
    function registerParticipant(
        address wallet,
        string calldata name,
        string calldata licenseNo,
        PharmaTypes.ParticipantRole role,
        string calldata location
    ) external onlyAdmin whenNotPaused {
        if (wallet == address(0)) revert PharmaErrors.ZeroAddress();
        if (role == PharmaTypes.ParticipantRole.None) revert PharmaErrors.InvalidRole(role);
        _validateStrings(name, licenseNo, location);

        PharmaTypes.Participant storage existing = _participants[wallet];
        if (
            existing.status == PharmaTypes.ParticipantStatus.Approved ||
            existing.status == PharmaTypes.ParticipantStatus.Pending
        ) {
            revert PharmaErrors.ParticipantAlreadyExists(wallet);
        }

        bool isNew = existing.wallet == address(0);
        uint64 nowTs = uint64(block.timestamp);

        _participants[wallet] = PharmaTypes.Participant({
            wallet: wallet,
            role: role,
            status: PharmaTypes.ParticipantStatus.Approved,
            registeredAt: isNew ? nowTs : existing.registeredAt,
            updatedAt: nowTs,
            name: name,
            licenseNo: licenseNo,
            location: location
        });

        if (isNew) {
            _participantAddresses.push(wallet);
        }

        _grantRole(_roleToBytes32(role), wallet);
        if (role == PharmaTypes.ParticipantRole.Admin) {
            _grantRole(DEFAULT_ADMIN_ROLE, wallet);
        }

        emit ParticipantRegistered(wallet, role, name, licenseNo, location, nowTs);
        emit ParticipantApproved(wallet, role, msg.sender, nowTs);
    }

    /// @notice Self-service registration request by any unregistered (or previously rejected) wallet.
    function requestRegistration(
        string calldata name,
        string calldata licenseNo,
        PharmaTypes.ParticipantRole role,
        string calldata location
    ) external whenNotPaused {
        if (
            role == PharmaTypes.ParticipantRole.None ||
            role == PharmaTypes.ParticipantRole.Admin
        ) {
            revert PharmaErrors.InvalidRole(role);
        }
        _validateStrings(name, licenseNo, location);

        PharmaTypes.Participant storage existing = _participants[msg.sender];
        if (
            existing.status == PharmaTypes.ParticipantStatus.Approved ||
            existing.status == PharmaTypes.ParticipantStatus.Pending
        ) {
            revert PharmaErrors.ParticipantAlreadyExists(msg.sender);
        }

        bool isNew = existing.wallet == address(0);
        uint64 nowTs = uint64(block.timestamp);

        _participants[msg.sender] = PharmaTypes.Participant({
            wallet: msg.sender,
            role: role,
            status: PharmaTypes.ParticipantStatus.Pending,
            registeredAt: isNew ? nowTs : existing.registeredAt,
            updatedAt: nowTs,
            name: name,
            licenseNo: licenseNo,
            location: location
        });

        if (isNew) {
            _participantAddresses.push(msg.sender);
        }

        emit RegistrationRequested(msg.sender, role, name, licenseNo, location, nowTs);
    }

    /// @notice Admin approves a pending registration request.
    function approveParticipant(address wallet) external onlyAdmin whenNotPaused {
        PharmaTypes.Participant storage p = _participants[wallet];
        if (p.wallet == address(0)) revert PharmaErrors.ParticipantNotFound(wallet);
        if (p.status != PharmaTypes.ParticipantStatus.Pending) {
            revert PharmaErrors.ParticipantNotPending(wallet);
        }

        uint64 nowTs = uint64(block.timestamp);
        p.status = PharmaTypes.ParticipantStatus.Approved;
        p.updatedAt = nowTs;

        _grantRole(_roleToBytes32(p.role), wallet);

        emit ParticipantApproved(wallet, p.role, msg.sender, nowTs);
    }

    /// @notice Admin rejects a pending registration request.
    function rejectParticipant(
        address wallet,
        string calldata reason
    ) external onlyAdmin whenNotPaused {
        if (bytes(reason).length == 0) revert PharmaErrors.EmptyString("reason");
        PharmaTypes.Participant storage p = _participants[wallet];
        if (p.wallet == address(0)) revert PharmaErrors.ParticipantNotFound(wallet);
        if (p.status != PharmaTypes.ParticipantStatus.Pending) {
            revert PharmaErrors.ParticipantNotPending(wallet);
        }

        uint64 nowTs = uint64(block.timestamp);
        p.status = PharmaTypes.ParticipantStatus.Rejected;
        p.updatedAt = nowTs;

        emit ParticipantRejected(wallet, msg.sender, reason, nowTs);
    }

    /// @notice Admin revokes an approved participant's access.
    function revokeParticipant(
        address wallet,
        string calldata reason
    ) external onlyAdmin whenNotPaused {
        if (bytes(reason).length == 0) revert PharmaErrors.EmptyString("reason");
        if (wallet == msg.sender) revert PharmaErrors.Unauthorized(msg.sender);

        PharmaTypes.Participant storage p = _participants[wallet];
        if (p.wallet == address(0)) revert PharmaErrors.ParticipantNotFound(wallet);
        if (p.status != PharmaTypes.ParticipantStatus.Approved) {
            revert PharmaErrors.ParticipantNotApproved(wallet);
        }

        uint64 nowTs = uint64(block.timestamp);
        PharmaTypes.ParticipantRole prevRole = p.role;
        p.status = PharmaTypes.ParticipantStatus.Revoked;
        p.updatedAt = nowTs;

        _revokeRole(_roleToBytes32(prevRole), wallet);
        if (prevRole == PharmaTypes.ParticipantRole.Admin) {
            _revokeRole(DEFAULT_ADMIN_ROLE, wallet);
        }

        emit ParticipantRevoked(wallet, prevRole, msg.sender, reason, nowTs);
    }

    function pause() external onlyAdmin {
        _pause();
    }

    function unpause() external onlyAdmin {
        _unpause();
    }

    // ============ View Functions ============

    function isAdmin(address wallet) external view override returns (bool) {
        return hasRole(DEFAULT_ADMIN_ROLE, wallet) || hasRole(REGULATOR_ROLE, wallet);
    }

    function isApproved(address wallet) external view override returns (bool) {
        return _participants[wallet].status == PharmaTypes.ParticipantStatus.Approved;
    }

    function isApprovedWithRole(
        address wallet,
        PharmaTypes.ParticipantRole role
    ) external view override returns (bool) {
        PharmaTypes.Participant storage p = _participants[wallet];
        return p.status == PharmaTypes.ParticipantStatus.Approved && p.role == role;
    }

    function getParticipantRole(
        address wallet
    ) external view override returns (PharmaTypes.ParticipantRole) {
        if (_participants[wallet].status != PharmaTypes.ParticipantStatus.Approved) {
            return PharmaTypes.ParticipantRole.None;
        }
        return _participants[wallet].role;
    }

    function getParticipant(
        address wallet
    ) external view override returns (PharmaTypes.Participant memory) {
        return _participants[wallet];
    }

    function getParticipantCount() external view returns (uint256) {
        return _participantAddresses.length;
    }

    function getParticipants(
        uint256 offset,
        uint256 limit
    ) external view returns (PharmaTypes.Participant[] memory list) {
        if (limit == 0) revert PharmaErrors.InvalidPagination();
        uint256 total = _participantAddresses.length;
        if (offset >= total) {
            return new PharmaTypes.Participant[](0);
        }
        uint256 end = offset + limit;
        if (end > total) end = total;
        uint256 len = end - offset;
        list = new PharmaTypes.Participant[](len);
        for (uint256 i = 0; i < len; ++i) {
            list[i] = _participants[_participantAddresses[offset + i]];
        }
    }

    // ============ Internal Helpers ============

    function _validateStrings(
        string calldata name,
        string calldata licenseNo,
        string calldata location
    ) internal pure {
        if (bytes(name).length == 0) revert PharmaErrors.EmptyString("name");
        if (bytes(licenseNo).length == 0) revert PharmaErrors.EmptyString("licenseNo");
        if (bytes(location).length == 0) revert PharmaErrors.EmptyString("location");
    }

    function _roleToBytes32(PharmaTypes.ParticipantRole role) internal pure returns (bytes32) {
        if (role == PharmaTypes.ParticipantRole.Admin) return REGULATOR_ROLE;
        if (role == PharmaTypes.ParticipantRole.Manufacturer) return MANUFACTURER_ROLE;
        if (role == PharmaTypes.ParticipantRole.Distributor) return DISTRIBUTOR_ROLE;
        if (role == PharmaTypes.ParticipantRole.Wholesaler) return WHOLESALER_ROLE;
        if (role == PharmaTypes.ParticipantRole.Pharmacy) return PHARMACY_ROLE;
        revert PharmaErrors.InvalidRole(role);
    }
}
