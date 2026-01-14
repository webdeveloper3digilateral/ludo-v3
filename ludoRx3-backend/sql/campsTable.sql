CREATE TABLE `camps` (
  `id` varchar(36) NOT NULL DEFAULT (uuid()),
  `campName` varchar(255) NOT NULL,
  `defaultFactor` int DEFAULT '1',
  `points` int DEFAULT '0',
  `hearts` int DEFAULT NULL,
  `diceRolls` int DEFAULT '0',
  `createdAt` datetime DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` datetime DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `campName` (`campName`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci