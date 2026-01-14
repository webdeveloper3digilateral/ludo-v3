CREATE TABLE `heartLogs` (
  `id` int NOT NULL AUTO_INCREMENT,
  `boardId` int unsigned NOT NULL,
  `playerId` varchar(255) NOT NULL,
  `role` enum('FLM','MR') NOT NULL DEFAULT 'MR',
  `pawnId` varchar(36) NOT NULL,
  `action` enum('GIVE_HEART','LOSE_HEART') NOT NULL,
  `timestamp` datetime NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_board` (`boardId`),
  KEY `idx_player` (`playerId`),
  KEY `idx_pawn` (`pawnId`)
) ENGINE=InnoDB AUTO_INCREMENT=17 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci