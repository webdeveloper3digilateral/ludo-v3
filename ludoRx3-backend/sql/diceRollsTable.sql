CREATE TABLE `diceRolls` (
  `id` varchar(36) NOT NULL DEFAULT (uuid()),
  `playerId` varchar(255) NOT NULL,
  `role` enum('FLM','MR') NOT NULL DEFAULT 'MR',
  `diceValue` int DEFAULT NULL,
  `rolledAt` timestamp(3) NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  `boardStatus` enum('active','won','lost','noResult','upcoming') DEFAULT NULL,
  `currentBoardId` int unsigned DEFAULT NULL,
  `teamName` varchar(255) DEFAULT NULL,
  `activePlayerId` varchar(255) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_player_role` (`playerId`,`role`),
  KEY `idx_player_role` (`playerId`,`role`),
  KEY `idx_rolledAt` (`rolledAt` DESC),
  KEY `rolls_ibfk_1` (`currentBoardId`),
  --  CONSTRAINT `fk_diceRolls_flm` FOREIGN KEY (`playerId`) REFERENCES `flms` (`flmId`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `rolls_ibfk_1` FOREIGN KEY (`currentBoardId`) REFERENCES `boards` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci