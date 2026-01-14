CREATE TABLE `teamChats` (
  `id` int NOT NULL AUTO_INCREMENT,
  `boardId` int NOT NULL,
  `teamId` varchar(50) NOT NULL,
  `playerId` varchar(50) NOT NULL,
  `playerName` varchar(100) NOT NULL,
  `message` text NOT NULL,
  `createdAt` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_board_team` (`boardId`,`teamId`),
  KEY `idx_created` (`createdAt`)
) ENGINE=InnoDB AUTO_INCREMENT=12 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci