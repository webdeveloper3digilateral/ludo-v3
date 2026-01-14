CREATE TABLE `activePlayers` (
  `id` varchar(36) NOT NULL DEFAULT (uuid()),
  `playerId` varchar(50) NOT NULL,
  `playerRole` enum('FLM','MR') NOT NULL,
  `boardId` int NOT NULL,
  `teamName` varchar(100) DEFAULT NULL,
  `flmId` varchar(50) NOT NULL,
  `startTime` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `endTime` datetime DEFAULT NULL,
  `createdAt` datetime DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` datetime DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `isCurrentlyActive` tinyint(1) DEFAULT NULL,
  UNIQUE KEY `unique_active_per_team` (`flmId`,`boardId`,`isCurrentlyActive`),
  KEY `idx_player_board` (`playerId`,`boardId`),
  KEY `idx_flm_board` (`flmId`,`boardId`),
  KEY `idx_board_active` (`boardId`,`endTime`),
  KEY `idx_active_lookup` (`flmId`,`boardId`,`isCurrentlyActive`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb3