CREATE TABLE `diceRollLogs` (
  `id` varchar(36) NOT NULL DEFAULT (uuid()),
  `boardId` int unsigned NOT NULL,
  `playerId` varchar(255) NOT NULL,
  `role` enum('FLM','MR') NOT NULL DEFAULT 'MR',
  `diceValue` int unsigned NOT NULL,
  `validMoves` tinyint(1) DEFAULT '0',
  `rolledAt` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  KEY `idx_rolledAt` (`rolledAt`),
  KEY `idx_boardId` (`boardId`),
  KEY `idx_playerId` (`playerId`),
  -- CONSTRAINT `fk_board_boardId` FOREIGN KEY (`boardId`) REFERENCES `boards` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  -- CONSTRAINT `fk_flm_playerId` FOREIGN KEY (`playerId`) REFERENCES `flms` (`flmId`) ON DELETE CASCADE ON UPDATE CASCADE
  CONSTRAINT `fk_board_boardId` FOREIGN KEY (`boardId`) REFERENCES `boards` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci