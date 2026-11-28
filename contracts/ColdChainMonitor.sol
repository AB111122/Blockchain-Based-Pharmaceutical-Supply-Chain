// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {PharmaTypes} from "./libraries/PharmaTypes.sol";
import {PharmaErrors} from "./libraries/PharmaErrors.sol";
import {IRoleRegistry} from "./interfaces/IRoleRegistry.sol";
import {IBatchManager} from "./interfaces/IBatchManager.sol";

/**
 * @title ColdChainMonitor
 * @notice Dedicated cold-chain telemetry module logging temperature & geo checkpoints for batches,
 *         enforcing timestamp bounds, authorizing IoT sensors, and auto-flagging breaches on BatchManager.
 */
contract ColdChainMonitor is Pausable, ReentrancyGuard {
    uint64 public constant MAX_PAST_DRIFT = 900; // 15 minutes
    uint64 public constant MAX_FUTURE_DRIFT = 300; // 5 minutes

    IRoleRegistry public immutable roleRegistry;
    IBatchManager public immutable batchManager;

    mapping(address => PharmaTypes.Sensor) private _sensors;
    address[] private _sensorAddresses;
    mapping(uint256 => PharmaTypes.TempReading[]) private _tempLogs;

    event SensorRegistered(
        address indexed sensor,
        address indexed ownerOrg,
        string deviceId,
        uint64 timestamp
    );
    event SensorRevoked(address indexed sensor, address indexed revokedBy, uint64 timestamp);
    event TemperatureLogged(
        uint256 indexed batchId,
        int16 tempScaled,
        int32 latScaled,
        int32 lngScaled,
        string locationLabel,
        uint64 readingTimestamp,
        address indexed recorder,
        bool breach
    );
    event TemperatureBreach(
        uint256 indexed batchId,
        int16 tempScaled,
        int16 minTemp,
        int16 maxTemp,
        string locationLabel,
        uint64 readingTimestamp,
        address indexed recorder
    );

    modifier onlyAdmin() {
        if (!roleRegistry.isAdmin(msg.sender)) {
            revert PharmaErrors.Unauthorized(msg.sender);
        }
        _;
    }

    constructor(address roleRegistryAddress, address batchManagerAddress) {
        if (roleRegistryAddress == address(0)) revert PharmaErrors.ZeroAddress();
        if (batchManagerAddress == address(0)) revert PharmaErrors.ZeroAddress();
        roleRegistry = IRoleRegistry(roleRegistryAddress);
        batchManager = IBatchManager(batchManagerAddress);
    }

    /// @notice Admin or approved participant registers a hardware IoT sensor wallet address.
    function registerSensor(
        address sensor,
        string calldata deviceId,
        address ownerOrg
    ) external whenNotPaused {
        if (sensor == address(0) || ownerOrg == address(0)) revert PharmaErrors.ZeroAddress();
        if (bytes(deviceId).length == 0) revert PharmaErrors.EmptyString("deviceId");

        bool callerIsAdmin = roleRegistry.isAdmin(msg.sender);
        if (!callerIsAdmin) {
            if (msg.sender != ownerOrg || !roleRegistry.isApproved(msg.sender)) {
                revert PharmaErrors.Unauthorized(msg.sender);
            }
        } else {
            if (!roleRegistry.isApproved(ownerOrg)) {
                revert PharmaErrors.ParticipantNotApproved(ownerOrg);
            }
        }

        if (_sensors[sensor].active) {
            revert PharmaErrors.SensorAlreadyRegistered(sensor);
        }

        bool isNew = _sensors[sensor].sensorAddress == address(0);
        uint64 nowTs = uint64(block.timestamp);

        _sensors[sensor] = PharmaTypes.Sensor({
            sensorAddress: sensor,
            ownerOrg: ownerOrg,
            registeredAt: nowTs,
            active: true,
            deviceId: deviceId
        });

        if (isNew) {
            _sensorAddresses.push(sensor);
        }

        emit SensorRegistered(sensor, ownerOrg, deviceId, nowTs);
    }

    /// @notice Admin or owning organization revokes a sensor address.
    function revokeSensor(address sensor) external whenNotPaused {
        PharmaTypes.Sensor storage s = _sensors[sensor];
        if (s.sensorAddress == address(0) || !s.active) {
            revert PharmaErrors.SensorNotFound(sensor);
        }
        if (!roleRegistry.isAdmin(msg.sender) && s.ownerOrg != msg.sender) {
            revert PharmaErrors.Unauthorized(msg.sender);
        }

        s.active = false;
        emit SensorRevoked(sensor, msg.sender, uint64(block.timestamp));
    }

    /**
     * @notice Logs a temperature and GPS checkpoint for a batch. Auto-flags the batch on breach.
     * @param batchId Target batch ID.
     * @param tempScaled Temperature in Celsius multiplied by 10 (e.g., 4.5C = 45).
     * @param latScaled Latitude multiplied by 1e6.
     * @param lngScaled Longitude multiplied by 1e6.
     * @param locationLabel Human-readable checkpoint description.
     * @param readingTimestamp Unix timestamp when reading was captured (bounded around block.timestamp).
     */
    function logTemperature(
        uint256 batchId,
        int16 tempScaled,
        int32 latScaled,
        int32 lngScaled,
        string calldata locationLabel,
        uint64 readingTimestamp
    ) external whenNotPaused nonReentrant {
        if (!batchManager.batchExists(batchId)) {
            revert PharmaErrors.BatchNotFound(batchId);
        }
        if (bytes(locationLabel).length == 0) {
            revert PharmaErrors.EmptyString("locationLabel");
        }

        // Reject readings whose timestamp is too far in the past or future relative to block.timestamp
        if (
            readingTimestamp + MAX_PAST_DRIFT < block.timestamp ||
            readingTimestamp > block.timestamp + MAX_FUTURE_DRIFT
        ) {
            revert PharmaErrors.InvalidTimestamp(readingTimestamp, block.timestamp);
        }

        (address currentOwner, address pendingReceiver, ) = batchManager.getBatchOwnerAndPending(
            batchId
        );

        bool authorized = false;
        if (roleRegistry.isAdmin(msg.sender)) {
            authorized = true;
        } else if (
            (msg.sender == currentOwner || msg.sender == pendingReceiver) &&
            roleRegistry.isApproved(msg.sender)
        ) {
            authorized = true;
        } else if (_sensors[msg.sender].active) {
            // Registered active sensor belonging to the current handler, pending receiver, or regulator
            address sensorOrg = _sensors[msg.sender].ownerOrg;
            if (
                roleRegistry.isApproved(sensorOrg) &&
                (sensorOrg == currentOwner ||
                    sensorOrg == pendingReceiver ||
                    roleRegistry.isAdmin(sensorOrg))
            ) {
                authorized = true;
            }
        }

        if (!authorized) {
            revert PharmaErrors.UnauthorizedTemperatureRecorder(msg.sender, batchId);
        }

        (int16 minTemp, int16 maxTemp) = batchManager.getTempBounds(batchId);
        bool breach = tempScaled < minTemp || tempScaled > maxTemp;

        _tempLogs[batchId].push(
            PharmaTypes.TempReading({
                recorder: msg.sender,
                tempScaled: tempScaled,
                latScaled: latScaled,
                lngScaled: lngScaled,
                timestamp: readingTimestamp,
                breach: breach,
                locationLabel: locationLabel
            })
        );

        emit TemperatureLogged(
            batchId,
            tempScaled,
            latScaled,
            lngScaled,
            locationLabel,
            readingTimestamp,
            msg.sender,
            breach
        );

        if (breach) {
            emit TemperatureBreach(
                batchId,
                tempScaled,
                minTemp,
                maxTemp,
                locationLabel,
                readingTimestamp,
                msg.sender
            );
            batchManager.flagBatchFromMonitor(batchId, "Cold-chain temperature breach detected");
        }
    }

    function pause() external onlyAdmin {
        _pause();
    }

    function unpause() external onlyAdmin {
        _unpause();
    }

    // ============ View Functions ============

    function getSensor(address sensor) external view returns (PharmaTypes.Sensor memory) {
        return _sensors[sensor];
    }

    function isActiveSensor(address sensor) external view returns (bool) {
        return _sensors[sensor].active;
    }

    function getSensorCount() external view returns (uint256) {
        return _sensorAddresses.length;
    }

    function getTemperatureLogCount(uint256 batchId) external view returns (uint256) {
        return _tempLogs[batchId].length;
    }

    function getTemperatureLogs(
        uint256 batchId,
        uint256 offset,
        uint256 limit
    ) external view returns (PharmaTypes.TempReading[] memory readings) {
        if (limit == 0) revert PharmaErrors.InvalidPagination();
        PharmaTypes.TempReading[] storage logs = _tempLogs[batchId];
        uint256 total = logs.length;
        if (offset >= total) {
            return new PharmaTypes.TempReading[](0);
        }
        uint256 end = offset + limit;
        if (end > total) end = total;
        uint256 len = end - offset;
        readings = new PharmaTypes.TempReading[](len);
        for (uint256 i = 0; i < len; ++i) {
            readings[i] = logs[offset + i];
        }
    }
}
