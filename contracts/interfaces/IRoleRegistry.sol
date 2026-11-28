// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {PharmaTypes} from "../libraries/PharmaTypes.sol";

interface IRoleRegistry {
    function isAdmin(address wallet) external view returns (bool);
    function isApproved(address wallet) external view returns (bool);
    function isApprovedWithRole(
        address wallet,
        PharmaTypes.ParticipantRole role
    ) external view returns (bool);
    function getParticipantRole(address wallet) external view returns (PharmaTypes.ParticipantRole);
    function getParticipant(address wallet) external view returns (PharmaTypes.Participant memory);
}
