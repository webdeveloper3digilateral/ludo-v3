CREATE TABLE `notifications` (
  `id` int NOT NULL AUTO_INCREMENT,
  `boardId` int NOT NULL,
  `playerId` varchar(50) NOT NULL,
  `teamName` varchar(100) DEFAULT NULL,
  `type` enum('dice_roll','kill','home','winner','pawn_unlock') NOT NULL,
  `message` text NOT NULL,
  `metadata` json DEFAULT NULL,
  `isRead` tinyint(1) DEFAULT '0',
  `createdAt` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_board_player` (`boardId`,`playerId`),
  KEY `idx_created` (`createdAt`),
  KEY `idx_read` (`isRead`)
) ENGINE=InnoDB AUTO_INCREMENT=17 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci