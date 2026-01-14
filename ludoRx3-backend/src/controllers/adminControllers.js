import crypto from "node:crypto";
import db from "../config/db.js";
import { formatISTDateTimeForSQL } from "../utils/istDateTime.js";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import xlsx from "xlsx";
import jwt from "jsonwebtoken";
import archiver from "archiver";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Helper functions for date parsing
const MIN_FILTER_YEAR = 2025;
const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const padNumber = (value) => value.toString().padStart(2, "0");

const parseIsoDate = (value, endOfDay = false) => {
  if (!value || !ISO_DATE_REGEX.test(value)) return null;
  const [year, month, day] = value.split("-").map(Number);
  if (
    !Number.isFinite(year) ||
    !Number.isFinite(month) ||
    !Number.isFinite(day)
  ) {
    return null;
  }
  if (year < MIN_FILTER_YEAR) return null;
  const date = new Date(Date.UTC(year, month - 1, day, 0, 0, 0, 0));
  if (Number.isNaN(date.getTime())) return null;
  if (endOfDay) {
    date.setUTCHours(23, 59, 59, 999);
  }
  return date;
};

const formatDateForSql = (date) =>
  `${date.getUTCFullYear()}-${padNumber(date.getUTCMonth() + 1)}-${padNumber(
    date.getUTCDate()
  )} ${padNumber(date.getUTCHours())}:${padNumber(
    date.getUTCMinutes()
  )}:${padNumber(date.getUTCSeconds())}`;

export const insertBoardsFromExcel = async (req, res) => {
  try {
    const { adminId, numberOfPawnsUnlocked } = req.body;
    if (!adminId) {
      return res.status(400).json({ message: "Admin ID is required" });
    }

    // Parse numberOfPawnsUnlocked from req.body (default to 1 if not provided)
    const pawnsUnlocked = numberOfPawnsUnlocked !== undefined && numberOfPawnsUnlocked !== null
      ? Math.min(Math.max(Math.floor(Number(numberOfPawnsUnlocked)), 0), 4)
      : 1; // Default to 1 if not specified

    const filePath = path.resolve("./gameData - Copy - Copy.xlsx");
    
    if (!fs.existsSync(filePath)) {
      return res.status(400).json({ error: 'Excel file not found' });
    }

    // Read file
    const workbook = xlsx.readFile(filePath);
    const sheetNames = workbook.SheetNames;

    let insertedCount = 0;
    const errors = [];

    // Function to validate if player exists in flms table
    const validatePlayerExists = async (playerId) => {
      if (!playerId) return true; // null/empty is allowed for optional players
      
      try {
        const [result] = await db.execute(
          'SELECT flmId FROM flms WHERE flmId = ?',
          [playerId.toString().trim()]
        );
        return result.length > 0;
      } catch (error) {
        return false;
      }
    };

    for (const sheetName of sheetNames) {
      const worksheet = workbook.Sheets[sheetName];
      const rows = xlsx.utils.sheet_to_json(worksheet);

      for (const [index, row] of rows.entries()) {
        try {
          // Map Excel row fields to DB columns
          const { gameStartDate, gameEndDate, player1, player2, player3, player4 } = row;
          
          // Validate required players
          if (!player1 || !player2) {
            errors.push(`Row ${index + 1}: Missing player1 or player2`);
            continue;
          }

          // Trim and validate player IDs
          const player1Id = player1.toString().trim();
          const player2Id = player2.toString().trim();
          const player3Id = player3 ? player3.toString().trim() : null;
          const player4Id = player4 ? player4.toString().trim() : null;

          // Check if players exist in flms table
          const player1Exists = await validatePlayerExists(player1Id);
          const player2Exists = await validatePlayerExists(player2Id);
          const player3Exists = player3Id ? await validatePlayerExists(player3Id) : true;
          const player4Exists = player4Id ? await validatePlayerExists(player4Id) : true;

          if (!player1Exists) {
            errors.push(`Row ${index + 1}: Player1 '${player1Id}' does not exist in flms table`);
            continue;
          }
          if (!player2Exists) {
            errors.push(`Row ${index + 1}: Player2 '${player2Id}' does not exist in flms table`);
            continue;
          }
          if (!player3Exists) {
            errors.push(`Row ${index + 1}: Player3 '${player3Id}' does not exist in flms table`);
            continue;
          }
          if (!player4Exists) {
            errors.push(`Row ${index + 1}: Player4 '${player4Id}' does not exist in flms table`);
            continue;
          }

          // Parse and validate dates
          let startTime = null;
          let endTime = null;

          // Parse start date
          if (gameStartDate) {
            if (gameStartDate instanceof Date) {
              startTime = new Date(
                gameStartDate.getFullYear(),
                gameStartDate.getMonth(),
                gameStartDate.getDate(),
                0, 0, 0, 0  // Set to midnight
              );
            } else if (typeof gameStartDate === 'string') {
              // Handle DD-MM-YYYY format
              if (gameStartDate.match(/^\d{2}-\d{2}-\d{4}$/)) {
                const [day, month, year] = gameStartDate.split('-');
                // Create date at midnight - month is 0-indexed
                startTime = new Date(
                  Number.parseInt(year), 
                  Number.parseInt(month) - 1, 
                  Number.parseInt(day),
                  0, 0, 0, 0
                );
              } else {
                // For other formats, parse then set to midnight
                const parsedDate = new Date(gameStartDate);
                startTime = new Date(
                  parsedDate.getFullYear(),
                  parsedDate.getMonth(),
                  parsedDate.getDate(),
                  0, 0, 0, 0
                );
              }
            } else if (typeof gameStartDate === 'number') {
              // Handle Excel serial number
              const excelDate = new Date((gameStartDate - 25569) * 86400 * 1000);
              startTime = new Date(
                excelDate.getFullYear(),
                excelDate.getMonth(),
                excelDate.getDate(),
                0, 0, 0, 0
              );
            }
          }

          // Parse end date and set endTime to same date at 23:59:59
          if (gameEndDate) {
            let rawEnd = null; // this represents the date from Excel

            if (gameEndDate instanceof Date) {
              rawEnd = gameEndDate;
            } else if (typeof gameEndDate === 'string') {
              if (gameEndDate.match(/^\d{2}-\d{2}-\d{4}$/)) {
                const [day, month, year] = gameEndDate.split('-');
                rawEnd = new Date(
                  Number.parseInt(year),
                  Number.parseInt(month) - 1,
                  Number.parseInt(day),
                  0, 0, 0, 0
                );
              } else {
                const parsedDate = new Date(gameEndDate);
                rawEnd = new Date(
                  parsedDate.getFullYear(),
                  parsedDate.getMonth(),
                  parsedDate.getDate(),
                  0, 0, 0, 0
                );
              }
            } else if (typeof gameEndDate === 'number') {
              // Excel serial number → JS Date
              const excelDate = new Date((gameEndDate - 25569) * 86400 * 1000);
              rawEnd = new Date(
                excelDate.getFullYear(),
                excelDate.getMonth(),
                excelDate.getDate(),
                0, 0, 0, 0
              );
            }

            if (rawEnd && !Number.isNaN(rawEnd.getTime())) {
              // 👇 set endTime to same date at 23:59:59.999
              endTime = new Date(
                rawEnd.getFullYear(),
                rawEnd.getMonth(),
                rawEnd.getDate(), // same day
                23, 59, 59, 0  // 23:59:59.999
              );
            }
          }

          // Validate dates - if invalid, set to null
          if (startTime && Number.isNaN(startTime.getTime())) {
            startTime = null;
          }
          if (endTime && Number.isNaN(endTime.getTime())) {
            endTime = null;
          }

          // Determine status based on valid start date
          const today = new Date();
          today.setHours(0, 0, 0, 0); // Set today to midnight for fair comparison
          let status = 'upcoming';

          if (startTime && startTime <= today) {
            status = 'active';
          }
          if (endTime && endTime < today) {
            status = 'finished';
          }

          // Insert into database
          const query = `INSERT INTO boards 
            (player1, player2, player3, player4, creator, creationMode, startTime, endTime, status, numberOfPawnsUnlocked)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;

          const values = [
            player1Id,
            player2Id,
            player3Id,
            player4Id,
            adminId,
            'excel',
            startTime,
            endTime,
            status,
            pawnsUnlocked
          ];

          const result = await db.execute(query, values);
          // After inserting board, create pawns 
          const boardId = result[0].insertId;
          const players = [player1Id, player2Id, player3Id, player4Id];
          const colors = ['blue', 'red', 'green', 'yellow'];
          const pawnsPerPlayer = 4;
          const isSafeDefault = 1;
          const colorCellArea = { blue: 1, red: 2, green: 3, yellow: 4 };

          for (let i = 0; i < players.length; i++) {
            if (!players[i]) continue; // skip null/undefined player3 or player4

            const color = colors[i];
            const areaNumber = colorCellArea[color];

            // Determine pawn types based on numberOfPawnsUnlocked
            // Default: all pawns are 'base'
            let pawnTypes = new Array(4).fill("base");

            if (pawnsUnlocked > 0) {
              const unlockedIndexes = [];
              while (unlockedIndexes.length < pawnsUnlocked) {
                const rand = Math.floor(Math.random() * 4);
                if (!unlockedIndexes.includes(rand)) unlockedIndexes.push(rand);
              }
              unlockedIndexes.forEach(idx => (pawnTypes[idx] = "main"));
            }

            for (let j = 0; j < pawnsPerPlayer; j++) {
              // Generate unique pawn id can be UUID or use DB default if auto-generated
              const pawnId = crypto.randomUUID();
              
              const type = pawnTypes[j];
              
              // Set initial position based on pawn type
              let currentPos = 0;
              let prevPos = -1;
              
              if (type === "main") {
                currentPos = `cell-area-${areaNumber}-id-14`;
                prevPos = 0;
              }
              
              const pawnInsertQuery = `
                INSERT INTO pawns 
                (id, boardId, playerId, color, isSafe, prevPosition, currentPosition, type, moves, kills, hasHeart) 
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 0, 0)
              `;

              const pawnValues = [
                pawnId,
                boardId,
                players[i],
                color,
                isSafeDefault,
                prevPos,
                currentPos,
                type
              ];

              await db.execute(pawnInsertQuery, pawnValues);
            }

            // Function to get active boardId for a player
            const getActiveBoardIdForPlayer = async (playerId) => {
              const query = `
                SELECT id FROM boards
                WHERE status = 'active' AND (
                  player1 = ? OR player2 = ? OR player3 = ? OR player4 = ?
                )
                LIMIT 1
              `;
              const [rows] = await db.execute(query, [playerId, playerId, playerId, playerId]);
              return rows.length > 0 ? rows[0].id : null;
            };

            // Inside your insertion loop for each player, instead of setting boardId as current insert ID:
            for (let i = 0; i < players.length; i++) {
              if (!players[i]) continue;

              const activeBoardId = await getActiveBoardIdForPlayer(players[i]);
              if (!activeBoardId) {
                continue;
              }

              const upsertDiceRollQuery = `
                INSERT INTO diceRolls (playerId, currentBoardId, boardStatus)
                VALUES (?, ?, 'active')
                ON DUPLICATE KEY UPDATE
                  currentBoardId = VALUES(currentBoardId),
                  boardStatus = 'active'
              `;
              const diceRollValues = [players[i], activeBoardId];
              await db.execute(upsertDiceRollQuery, diceRollValues);
            }
          }
          insertedCount++;
        } catch (rowError) {
          errors.push(`Row ${index + 1}: ${rowError.message}`);
        }
      }
    }

    // If you want to see which player IDs are valid, you can add this:
    if (errors.length > 0) {
      console.log('Validation errors found. To see valid players, run:');
      console.log('SELECT flmId FROM flms ORDER BY flmId');
    }

    res.status(201).json({ 
      message: `Game rounds inserted successfully. Inserted: ${insertedCount}, Errors: ${errors.length}`,
      insertedCount,
      errors: errors.length > 0 ? errors : undefined
    });

  } catch (error) {
    console.error('Error inserting boards:', error);
    res.status(500).json({ 
      error: 'Failed to insert game rounds from Excel',
      details: error.message 
    });
  }
};

export const resetBoard = async (req, res) => {
  try {
    const boardId = Number(req.query.id);

    if (!boardId) {
      return res.status(400).json({ ok: false, msg: "boardId is required in query params" });
    }

    const conn = await db.getConnection();

    try {
      await conn.beginTransaction();

      // 1) Reset all pawns for this board
      await conn.query(
        `
        UPDATE pawns
        SET 
          prevPosition = '-1',
          currentPosition = '0',
          type = 'base',
          isSafe = 1,
          moves = 0,
          kills = 0,
          hasHeart = 0,
          movesLost = 0
        WHERE boardId = ?
        `,
        [boardId]
      );

      // 2) For each color, set one pawn to its special starting cell
      const colorConfig = [
        { color: "blue",  areaId: 1 },
        { color: "red",   areaId: 2 },
        { color: "green", areaId: 3 },
        { color: "yellow",areaId: 4 },
      ];

      for (const { color, areaId } of colorConfig) {
        const cell = `cell-area-${areaId}-id-14`;

        // Pick any one pawn of that color for this board (first by id)
        await conn.query(
          `
          UPDATE pawns
          SET 
            prevPosition = '0',
            currentPosition = ?,
            type = 'main'
          WHERE boardId = ? AND color = ?
          ORDER BY id
          LIMIT 1
          `,
          [cell, boardId, color]
        );
      }

      // 3) Update board status + clear winners/loser
      await conn.query(
        `
        UPDATE boards
        SET 
          status = 'active',
          winner1 = NULL,
          winner2 = NULL,
          winner3 = NULL,
          loser = NULL,
          actualEndTime = NULL
        WHERE id = ?
        `,
        [boardId]
      );
      // 4) Update diceValue to null in diceRolls
      await conn.query(
        `
        UPDATE diceRolls
        SET 
          diceValue = NULL
        WHERE currentBoardId = ?
        `,
        [boardId]
      );

      await conn.commit();

      return res.json({
        ok: true,
        msg: "Board reset successfully",
        boardId,
      });
    } catch (err) {
      await conn.rollback();
      console.error("resetBoard transaction error:", err);
      return res.status(500).json({ ok: false, msg: "Failed to reset board" });
    } finally {
      conn.release();
    }
  } catch (err) {
    console.error("resetBoard error:", err);
    return res.status(500).json({ ok: false, msg: "Something went wrong" });
  }
};

//to create the boards for all teh players
export const startGameRandom = async (req, res) => {
  const connection = await db.getConnection();
  try {
    const { numberOfPawnsUnlocked, creationMode, adminId } = req.body;
    if (!adminId) {
      return res.status(400).json({ message: "Admin ID is required" });
    }

    if (!["system", "manual"].includes(creationMode)) {
      return res.status(400).json({ message: "Invalid creation mode" });
    }

    // 1️⃣ Fetch all FLMs
    const [flmRows] = await connection.execute("SELECT flmId FROM flms");
    if (flmRows.length === 0) {
      return res.status(400).json({ message: "No FLMs found" });
    }

    const totalFLMs = flmRows.length;
    if (totalFLMs < 2) {
      return res.status(400).json({
        message: "At least two players are required to start a game",
      });
    }

    const flmIds = flmRows.map(row => row.flmId);

    const getPairKey = (a, b) => {
      const [first, second] = [a, b].sort();
      return `${first}|${second}`;
    };

    // 2️⃣ Gather historical pairings to avoid repeating teams
    const [previousBoards] = await connection.execute(
      "SELECT player1, player2, player3, player4 FROM boards"
    );

    const existingPairs = new Set();
    for (const board of previousBoards) {
      const players = [
        board.player1,
        board.player2,
        board.player3,
        board.player4,
      ].filter(Boolean);

      for (let i = 0; i < players.length; i++) {
        for (let j = i + 1; j < players.length; j++) {
          existingPairs.add(getPairKey(players[i], players[j]));
        }
      }
    }

    const shuffleArray = array => {
      for (let i = array.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
        [array[i], array[j]] = [array[j], array[i]];
      }
    };

    const getBoardSizes = count => {
      if (count < 2) return [];

      const boardSizes = [];
      const remainder = count % 4;

      if (remainder === 0) {
        for (let i = 0; i < count / 4; i++) boardSizes.push(4);
      } else if (remainder === 1) {
        if (count === 5) {
          boardSizes.push(3, 2);
        } else {
          const fullBoards = Math.floor((count - 5) / 4);
          for (let i = 0; i < fullBoards; i++) boardSizes.push(4);
          boardSizes.push(3, 2);
        }
      } else {
        const fullBoards = Math.floor(count / 4);
        for (let i = 0; i < fullBoards; i++) boardSizes.push(4);
        if (remainder === 2) boardSizes.push(2);
        if (remainder === 3) boardSizes.push(3);
      }

      const totalPlanned = boardSizes.reduce((sum, size) => sum + size, 0);
      if (totalPlanned !== count) return [];
      return boardSizes;
    };

    const boardSizes = getBoardSizes(totalFLMs);
    if (boardSizes.length === 0) {
      return res.status(400).json({
        message:
          "Unable to determine valid board distribution. Please ensure there are enough players.",
      });
    }

    const maxAttempts = 500;
    let finalBoards = null;

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      const shuffled = [...flmIds];
      shuffleArray(shuffled);

      const candidateBoards = [];
      const usedPairs = new Set(existingPairs);
      let valid = true;
      let cursor = 0;

      
      for (const groupSize of boardSizes) {
        const group = shuffled.slice(cursor, cursor + groupSize);
        cursor += groupSize;

        const players = group.filter(Boolean);

        let hasConflict = false;
        for (let x = 0; x < players.length; x++) {
          for (let y = x + 1; y < players.length; y++) {
            const key = getPairKey(players[x], players[y]);
            if (usedPairs.has(key)) {
              hasConflict = true;
              break;
            }
          }
          if (hasConflict) break;
        }

        if (hasConflict) {
          valid = false;
          break;
        }

        for (let x = 0; x < players.length; x++) {
          for (let y = x + 1; y < players.length; y++) {
            usedPairs.add(getPairKey(players[x], players[y]));
          }
        }

        const paddedGroup = [...group];
        while (paddedGroup.length < 4) paddedGroup.push(null);
        candidateBoards.push(paddedGroup);
      }

      if (valid) {
        finalBoards = candidateBoards;
        break;
      }
    }

    if (!finalBoards) {
      return res.status(400).json({
        message:
          "Unable to create new boards without repeating previous player pairings. Please try again later.",
      });
    }

    await connection.beginTransaction();

    const pawnColors = ["blue", "red", "green", "yellow"];
    const colorCellArea = { blue: 1, red: 2, green: 3, yellow: 4 };

    // 4️⃣ Insert boards and generate pawns
    // for (const [p1, p2, p3, p4] of finalBoards) {
    for (const group of finalBoards) {
      const [rawP1, rawP2, rawP3, rawP4] = group;
      const p1 = rawP1 ?? null;
      const p2 = rawP2 ?? null;
      const p3 = rawP3 ?? null;
      const p4 = rawP4 ?? null;

      const [boardResult] = await connection.execute(
        `INSERT INTO boards (player1, player2, player3, player4, creator, creationMode, status, numberOfPawnsUnlocked, endTime)
         VALUES (?, ?, ?, ?, ?, ?, 'active', ?, NULL)`,
        [p1, p2, p3, p4, adminId, creationMode, numberOfPawnsUnlocked]
      );
      const boardId = boardResult.insertId;

      const players = [p1, p2, p3, p4].filter(player => player !== null && player !== undefined);

      for (let index = 0; index < players.length; index++) {
        const playerId = players[index];
        const color = pawnColors[index % pawnColors.length];
        const areaNumber = colorCellArea[color];

        // Default: all pawns are 'base'
        let pawnTypes = new Array(4).fill("base");

        const unlockedCountRaw = Number(numberOfPawnsUnlocked);
        const unlockedCount = Number.isFinite(unlockedCountRaw)
          ? Math.min(Math.max(Math.floor(unlockedCountRaw), 0), 4)
          : 0;

        if (unlockedCount > 0) {
          const unlockedIndexes = [];
          while (unlockedIndexes.length < unlockedCount) {
            const rand = Math.floor(Math.random() * 4);
            if (!unlockedIndexes.includes(rand)) unlockedIndexes.push(rand);
          }
          unlockedIndexes.forEach(i => (pawnTypes[i] = "main"));
        }

        // Insert 4 pawns with proper attributes
        for (let i = 0; i < 4; i++) {
          const type = pawnTypes[i];

          let currentPos = 0;
          let prevPos = -1;

          if (type === "main") {
            currentPos = `cell-area-${areaNumber}-id-14`;
            prevPos = 0; 
          }

          await connection.execute(
            `INSERT INTO pawns (id, boardId, playerId, type, color, currentPosition, prevPosition, isSafe)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [crypto.randomUUID(), boardId, playerId, type, color, currentPos, prevPos, 1]
          );
        }
      }
    }

    await connection.commit();

    res.status(200).json({
      message: `${finalBoards.length} boards created successfully with pawns initialized`,
      totalFLMs,
      totalBoards: finalBoards.length,
    });

  } catch (error) {
    if (connection) await connection.rollback();
    console.error("Error starting game:", error);
    res.status(500).json({ message: "Internal server error", error: error.message });
  } finally {
    if (connection) connection.release();
  }
};

export const createBrand = async (req, res) => {
  const connection = await db.getConnection();

  try {
    const { brandName, points, defaultRxnDuration, countType, unitFactor, valueFactor, diamonds, diceRolls } = req.body;

    if (!brandName) {
      return res.status(400).json({
        success: false,
        message: "Brand name is required",
      });
    }

    // Validate countType if provided
    if (countType && !["unit", "value"].includes(countType.toLowerCase())) {
      return res.status(400).json({
        success: false,
        message: "countType must be either 'unit' or 'value'",
      });
    }

    // Validate countType and corresponding factor
    if (countType) {
      const normalizedCountType = countType.toLowerCase();
      if (normalizedCountType === "unit" && !unitFactor) {
        return res.status(400).json({
          success: false,
          message: "unitFactor is required when countType is 'unit'",
        });
      }
      if (normalizedCountType === "value" && !valueFactor) {
        return res.status(400).json({
          success: false,
          message: "valueFactor is required when countType is 'value'",
        });
      }
    }

    // Check if brand already exists
    const [existingRows] = await connection.execute(
      "SELECT * FROM brands WHERE brandName = ?",
      [brandName]
    );

    if (existingRows.length > 0) {
      return res.status(400).json({
        success: false,
        message: "Brand with this name already exists",
      });
    }

    await connection.beginTransaction();

    const brandId = crypto.randomUUID();
    const normalizedCountType = countType ? countType.toLowerCase() : null;
    const finalUnitFactor = normalizedCountType === "unit" ? parseInt(unitFactor) : null;
    const finalValueFactor = normalizedCountType === "value" ? parseInt(valueFactor) : null;
    const istDateTimeString = formatISTDateTimeForSQL();

    await connection.execute(
      `INSERT INTO brands (id, brandName, points, defaultRxnDuration, countType, unitFactor, valueFactor, diamonds, diceRolls, createdAt, updatedAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        brandId,
        brandName,
        points ? parseInt(points) : null,
        defaultRxnDuration ? parseInt(defaultRxnDuration) : 1,
        normalizedCountType,
        finalUnitFactor,
        finalValueFactor,
        diamonds ? parseInt(diamonds) : null,
        diceRolls ? parseInt(diceRolls) : null,
        istDateTimeString,
        istDateTimeString,
      ]
    );

    await connection.commit();

    res.status(201).json({
      success: true,
      message: "Brand created successfully",
      data: {
        id: brandId,
        brandName,
        points: points ? parseInt(points) : null,
        defaultRxnDuration: defaultRxnDuration ? parseInt(defaultRxnDuration) : 1,
        countType: normalizedCountType,
        unitFactor: finalUnitFactor,
        valueFactor: finalValueFactor,
        diamonds: diamonds ? parseInt(diamonds) : null,
        diceRolls: diceRolls ? parseInt(diceRolls) : null,
      },
    });
  } catch (error) {
    if (connection) await connection.rollback();
    console.error("Error creating brand:", error);
    res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  } finally {
    if (connection) connection.release();
  }
};

export const updateBrand = async (req, res) => {
  const connection = await db.getConnection();

  try {
    const { id } = req.params;
    const { brandName, points, defaultRxnDuration, countType, unitFactor, valueFactor, diamonds, diceRolls } = req.body;

    // Check if brand exists
    const [brandRows] = await connection.execute(
      "SELECT * FROM brands WHERE id = ?",
      [id]
    );

    if (brandRows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Brand not found",
      });
    }

    // If brandName is being updated, check if new name already exists
    if (brandName && brandName !== brandRows[0].brandName) {
      const [existingRows] = await connection.execute(
        "SELECT * FROM brands WHERE brandName = ? AND id != ?",
        [brandName, id]
      );

      if (existingRows.length > 0) {
        return res.status(400).json({
          success: false,
          message: "Brand with this name already exists",
        });
      }
    }

    // Validate countType if provided
    if (countType !== undefined && countType !== null && !["unit", "value"].includes(countType.toLowerCase())) {
      return res.status(400).json({
        success: false,
        message: "countType must be either 'unit' or 'value'",
      });
    }

    // Determine the effective countType (use provided or existing)
    const effectiveCountType = countType !== undefined 
      ? (countType ? countType.toLowerCase() : null)
      : brandRows[0].countType;

    // Validate countType and corresponding factor
    if (effectiveCountType) {
      if (effectiveCountType === "unit") {
        // If countType is being set to 'unit', require unitFactor
        if (countType !== undefined && !unitFactor) {
          return res.status(400).json({
            success: false,
            message: "unitFactor is required when countType is 'unit'",
          });
        }
      } else if (effectiveCountType === "value") {
        // If countType is being set to 'value', require valueFactor
        if (countType !== undefined && !valueFactor) {
          return res.status(400).json({
            success: false,
            message: "valueFactor is required when countType is 'value'",
          });
        }
      }
    }

    await connection.beginTransaction();

    // Build update query dynamically
    const updates = [];
    const values = [];

    if (brandName !== undefined) {
      updates.push("brandName = ?");
      values.push(brandName);
    }

    if (points !== undefined) {
      updates.push("points = ?");
      values.push(points ? parseInt(points) : null);
    }

    if (defaultRxnDuration !== undefined) {
      updates.push("defaultRxnDuration = ?");
      values.push(parseInt(defaultRxnDuration) || 1);
    }

    if (countType !== undefined) {
      const normalizedCountType = countType ? countType.toLowerCase() : null;
      updates.push("countType = ?");
      values.push(normalizedCountType);

      // Set factors based on countType
      if (normalizedCountType === "unit") {
        updates.push("unitFactor = ?");
        updates.push("valueFactor = NULL");
        values.push(unitFactor ? parseInt(unitFactor) : null);
      } else if (normalizedCountType === "value") {
        updates.push("unitFactor = NULL");
        updates.push("valueFactor = ?");
        values.push(valueFactor ? parseInt(valueFactor) : null);
      } else {
        // If countType is null, clear both factors
        updates.push("unitFactor = NULL");
        updates.push("valueFactor = NULL");
      }
    } else {
      // If countType is not being updated, but factors are provided, validate against existing countType
      if (unitFactor !== undefined && effectiveCountType === "unit") {
        updates.push("unitFactor = ?");
        values.push(unitFactor ? parseInt(unitFactor) : null);
      }
      if (valueFactor !== undefined && effectiveCountType === "value") {
        updates.push("valueFactor = ?");
        values.push(valueFactor ? parseInt(valueFactor) : null);
      }
    }

    if (diamonds !== undefined) {
      updates.push("diamonds = ?");
      values.push(diamonds ? parseInt(diamonds) : null);
    }

    if (diceRolls !== undefined) {
      updates.push("diceRolls = ?");
      values.push(diceRolls ? parseInt(diceRolls) : null);
    }

    if (updates.length === 0) {
      return res.status(400).json({
        success: false,
        message: "No fields to update",
      });
    }

    // Always update updatedAt with IST time
    const istDateTimeString = formatISTDateTimeForSQL();
    updates.push("updatedAt = ?");
    values.push(istDateTimeString);
    values.push(id);

    await connection.execute(
      `UPDATE brands SET ${updates.join(", ")} WHERE id = ?`,
      values
    );

    await connection.commit();

    // Fetch updated brand
    const [updatedRows] = await connection.execute(
      "SELECT * FROM brands WHERE id = ?",
      [id]
    );

    res.status(200).json({
      success: true,
      message: "Brand updated successfully",
      data: updatedRows[0],
    });
  } catch (error) {
    if (connection) await connection.rollback();
    console.error("Error updating brand:", error);
    res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  } finally {
    if (connection) connection.release();
  }
};

export const getBrandById = async (req, res) => {
  const connection = await db.getConnection();

  try {
    const { id } = req.params;

    const [brandRows] = await connection.execute(
      "SELECT * FROM brands WHERE id = ?",
      [id]
    );

    if (brandRows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Brand not found",
      });
    }

    res.status(200).json({
      success: true,
      data: brandRows[0],
    });
  } catch (error) {
    console.error("Error fetching brand:", error);
    res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  } finally {
    if (connection) connection.release();
  }
};

export const getAllBrands = async (req, res) => {
  const connection = await db.getConnection();

  try {
    const { search, limit = 100, offset = 0 } = req.query;

    let query = "SELECT id, brandName, points, defaultRxnDuration, countType, unitFactor, valueFactor, diamonds, diceRolls, createdAt, updatedAt FROM brands WHERE 1=1";
    const params = [];

    // Optional search filter
    if (search) {
      query += " AND brandName LIKE ?";
      params.push(`%${search}%`);
    }

    // Parse limit and offset
    const limitInt = Math.max(1, Math.min(parseInt(limit) || 100, 1000));
    const offsetInt = Math.max(0, parseInt(offset) || 0);

    query += ` ORDER BY brandName ASC LIMIT ${limitInt} OFFSET ${offsetInt}`;

    const [brands] = await connection.execute(query, params);

    // Get total count
    let countQuery = "SELECT COUNT(*) as total FROM brands WHERE 1=1";
    const countParams = [];

    if (search) {
      countQuery += " AND brandName LIKE ?";
      countParams.push(`%${search}%`);
    }

    const [countRows] = await connection.execute(countQuery, countParams);
    const total = countRows[0].total;

    res.status(200).json({
      success: true,
      data: {
        brands,
        total,
        limit: limitInt,
        offset: offsetInt,
      },
    });
  } catch (error) {
    console.error("Error fetching brands:", error);
    res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  } finally {
    if (connection) connection.release();
  }
};

export const createCamp = async (req, res) => {
  const connection = await db.getConnection();

  try {
    const { campName, points, defaultFactor, diamonds, diceRolls } = req.body;

    if (!campName) {
      return res.status(400).json({
        success: false,
        message: "Camp name is required",
      });
    }

    // Check if camp already exists
    const [existingRows] = await connection.execute(
      "SELECT * FROM camps WHERE campName = ?",
      [campName]
    );

    if (existingRows.length > 0) {
      return res.status(400).json({
        success: false,
        message: "Camp with this name already exists",
      });
    }

    await connection.beginTransaction();

    const campId = crypto.randomUUID();
    const istDateTimeString = formatISTDateTimeForSQL();

    await connection.execute(
      `INSERT INTO camps (id, campName, points, defaultFactor, diamonds, diceRolls, createdAt, updatedAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        campId,
        campName,
        points ? parseInt(points) : 0,
        defaultFactor ? parseInt(defaultFactor) : 1,
        diamonds ? parseInt(diamonds) : null,
        diceRolls ? parseInt(diceRolls) : null,
        istDateTimeString,
        istDateTimeString,
      ]
    );

    await connection.commit();

    res.status(201).json({
      success: true,
      message: "Camp created successfully",
      data: {
        id: campId,
        campName,
        points: points ? parseInt(points) : 0,
        defaultFactor: defaultFactor ? parseInt(defaultFactor) : 1,
        diamonds: diamonds ? parseInt(diamonds) : null,
        diceRolls: diceRolls ? parseInt(diceRolls) : null,
      },
    });
  } catch (error) {
    if (connection) await connection.rollback();
    console.error("Error creating camp:", error);
    res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  } finally {
    if (connection) connection.release();
  }
};

export const updateCamp = async (req, res) => {
  const connection = await db.getConnection();

  try {
    const { id } = req.params;
    const { campName, points, defaultFactor, diamonds, diceRolls } = req.body;

    // Check if camp exists
    const [campRows] = await connection.execute(
      "SELECT * FROM camps WHERE id = ?",
      [id]
    );

    if (campRows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Camp not found",
      });
    }

    // If campName is being updated, check if new name already exists
    if (campName && campName !== campRows[0].campName) {
      const [existingRows] = await connection.execute(
        "SELECT * FROM camps WHERE campName = ? AND id != ?",
        [campName, id]
      );

      if (existingRows.length > 0) {
        return res.status(400).json({
          success: false,
          message: "Camp with this name already exists",
        });
      }
    }

    await connection.beginTransaction();

    // Build update query dynamically
    const updates = [];
    const values = [];

    if (campName !== undefined) {
      updates.push("campName = ?");
      values.push(campName);
    }

    if (points !== undefined) {
      updates.push("points = ?");
      values.push(points ? parseInt(points) : 0);
    }

    if (defaultFactor !== undefined) {
      updates.push("defaultFactor = ?");
      values.push(parseInt(defaultFactor) || 1);
    }

    if (diamonds !== undefined) {
      updates.push("diamonds = ?");
      values.push(diamonds ? parseInt(diamonds) : null);
    }

    if (diceRolls !== undefined) {
      updates.push("diceRolls = ?");
      values.push(diceRolls ? parseInt(diceRolls) : null);
    }

    if (updates.length === 0) {
      return res.status(400).json({
        success: false,
        message: "No fields to update",
      });
    }

    // Always update updatedAt with IST time
    const istDateTimeString = formatISTDateTimeForSQL();
    updates.push("updatedAt = ?");
    values.push(istDateTimeString);
    values.push(id);

    await connection.execute(
      `UPDATE camps SET ${updates.join(", ")} WHERE id = ?`,
      values
    );

    await connection.commit();

    // Fetch updated camp
    const [updatedRows] = await connection.execute(
      "SELECT * FROM camps WHERE id = ?",
      [id]
    );

    res.status(200).json({
      success: true,
      message: "Camp updated successfully",
      data: updatedRows[0],
    });
  } catch (error) {
    if (connection) await connection.rollback();
    console.error("Error updating camp:", error);
    res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  } finally {
    if (connection) connection.release();
  }
};

export const getCampById = async (req, res) => {
  const connection = await db.getConnection();

  try {
    const { id } = req.params;

    const [campRows] = await connection.execute(
      "SELECT * FROM camps WHERE id = ?",
      [id]
    );

    if (campRows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Camp not found",
      });
    }

    res.status(200).json({
      success: true,
      data: campRows[0],
    });
  } catch (error) {
    console.error("Error fetching camp:", error);
    res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  } finally {
    if (connection) connection.release();
  }
};

export const getAllCamps = async (req, res) => {
  const connection = await db.getConnection();

  try {
    const { search, limit = 100, offset = 0 } = req.query;

    let query = "SELECT id, campName, points, defaultFactor, diamonds, diceRolls, createdAt, updatedAt FROM camps WHERE 1=1";
    const params = [];

    // Optional search filter
    if (search) {
      query += " AND campName LIKE ?";
      params.push(`%${search}%`);
    }

    // Parse limit and offset
    const limitInt = Math.max(1, Math.min(parseInt(limit) || 100, 1000));
    const offsetInt = Math.max(0, parseInt(offset) || 0);

    query += ` ORDER BY campName ASC LIMIT ${limitInt} OFFSET ${offsetInt}`;

    const [camps] = await connection.execute(query, params);

    // Get total count
    let countQuery = "SELECT COUNT(*) as total FROM camps WHERE 1=1";
    const countParams = [];

    if (search) {
      countQuery += " AND campName LIKE ?";
      countParams.push(`%${search}%`);
    }

    const [countRows] = await connection.execute(countQuery, countParams);
    const total = countRows[0].total;

    res.status(200).json({
      success: true,
      data: {
        camps,
        total,
        limit: limitInt,
        offset: offsetInt,
      },
    });
  } catch (error) {
    console.error("Error fetching camps:", error);
    res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  } finally {
    if (connection) connection.release();
  }
};

export const config = async (req, res) => {
  const connection = await db.getConnection();
  try {
    const { medianValue, lessMedianFactor, greaterMedianFactor, pointToDiceRollRatio, diceRollsToDiamonds, isAutoApprovalAllowed } = req.body;

    if (
      medianValue === undefined ||
      lessMedianFactor === undefined ||
      greaterMedianFactor === undefined ||
      pointToDiceRollRatio === undefined
    ) {
      return res.status(400).json({
        success: false,
        message: "medianValue, lessMedianFactor, greaterMedianFactor, and pointToDiceRollRatio are required",
      });
    }

    const median = Number(medianValue);
    const lessFactor = Number(lessMedianFactor);
    const greaterFactor = Number(greaterMedianFactor);
    const pointToDiceRoll = Number(pointToDiceRollRatio);
    const diceRollsToDiamondsValue = diceRollsToDiamonds !== undefined ? Number(diceRollsToDiamonds) : 5;
    const isAutoApprovalAllowedValue = isAutoApprovalAllowed !== undefined ? (isAutoApprovalAllowed ? 1 : 0) : 1;
    
    if (
      Number.isNaN(median) ||
      Number.isNaN(lessFactor) ||
      Number.isNaN(greaterFactor) ||
      Number.isNaN(pointToDiceRoll) ||
      (diceRollsToDiamonds !== undefined && Number.isNaN(diceRollsToDiamondsValue))
    ) {
      return res.status(400).json({
        success: false,
        message: "medianValue, lessMedianFactor, greaterMedianFactor, pointToDiceRollRatio, and diceRollsToDiamonds (if provided) must be valid numbers",
      });
    }

    if (isAutoApprovalAllowed !== undefined && typeof isAutoApprovalAllowed !== 'boolean') {
      return res.status(400).json({
        success: false,
        message: "isAutoApprovalAllowed must be a boolean value",
      });
    }

    await connection.beginTransaction();

    await connection.execute(
      `INSERT INTO config (medianValue, lessMedianFactor, greaterMedianFactor, pointToDiceRollRatio, diceRollsToDiamonds, isAutoApprovalAllowed)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [median, lessFactor, greaterFactor, pointToDiceRoll, diceRollsToDiamondsValue, isAutoApprovalAllowedValue]
    );

    await connection.commit();

    res.status(201).json({
      success: true,
      message: "Move adjustment config added successfully",
      data: {
        medianValue: median,
        lessMedianFactor: lessFactor,
        greaterMedianFactor: greaterFactor,
        pointToDiceRollRatio: pointToDiceRoll,
        diceRollsToDiamonds: diceRollsToDiamondsValue,
        isAutoApprovalAllowed: isAutoApprovalAllowedValue === 1,
      },
    });
  } catch (error) {
    if (connection) await connection.rollback();
    console.error("Error adding move adjustment configs:", error);
    res
      .status(500)
      .json({ success: false, message: "Internal server error", error: error.message });
  } finally {
    if (connection) connection.release();
  }
};

export const updateConfig = async (req, res) => {
  const connection = await db.getConnection();
  try {
    const { id } = req.params;
    const { medianValue, lessMedianFactor, greaterMedianFactor, pointToDiceRollRatio, diceRollsToDiamonds, isAutoApprovalAllowed } = req.body;

    if (!id) {
      return res.status(400).json({
        success: false,
        message: "Config ID is required",
      });
    }

    // Check if config exists
    const [configRows] = await connection.execute(
      "SELECT * FROM config WHERE id = ?",
      [id]
    );

    if (configRows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Config not found",
      });
    }

    await connection.beginTransaction();

    // Build update query dynamically
    const updates = [];
    const values = [];

    if (medianValue !== undefined) {
      const median = Number(medianValue);
      if (Number.isNaN(median)) {
        await connection.rollback();
        return res.status(400).json({
          success: false,
          message: "medianValue must be a valid number",
        });
      }
      updates.push("medianValue = ?");
      values.push(median);
    }

    if (lessMedianFactor !== undefined) {
      const lessFactor = Number(lessMedianFactor);
      if (Number.isNaN(lessFactor)) {
        await connection.rollback();
        return res.status(400).json({
          success: false,
          message: "lessMedianFactor must be a valid number",
        });
      }
      updates.push("lessMedianFactor = ?");
      values.push(lessFactor);
    }

    if (greaterMedianFactor !== undefined) {
      const greaterFactor = Number(greaterMedianFactor);
      if (Number.isNaN(greaterFactor)) {
        await connection.rollback();
        return res.status(400).json({
          success: false,
          message: "greaterMedianFactor must be a valid number",
        });
      }
      updates.push("greaterMedianFactor = ?");
      values.push(greaterFactor);
    }

    if (pointToDiceRollRatio !== undefined) {
      const pointToDiceRoll = Number(pointToDiceRollRatio);
      if (Number.isNaN(pointToDiceRoll)) {
        await connection.rollback();
        return res.status(400).json({
          success: false,
          message: "pointToDiceRollRatio must be a valid number",
        });
      }
      updates.push("pointToDiceRollRatio = ?");
      values.push(pointToDiceRoll);
    }

    if (diceRollsToDiamonds !== undefined) {
      const diceRollsToDiamondsValue = Number(diceRollsToDiamonds);
      if (Number.isNaN(diceRollsToDiamondsValue)) {
        await connection.rollback();
        return res.status(400).json({
          success: false,
          message: "diceRollsToDiamonds must be a valid number",
        });
      }
      updates.push("diceRollsToDiamonds = ?");
      values.push(diceRollsToDiamondsValue);
    }

    if (isAutoApprovalAllowed !== undefined) {
      if (typeof isAutoApprovalAllowed !== 'boolean') {
        await connection.rollback();
        return res.status(400).json({
          success: false,
          message: "isAutoApprovalAllowed must be a boolean value",
        });
      }
      updates.push("isAutoApprovalAllowed = ?");
      values.push(isAutoApprovalAllowed ? 1 : 0);
    }

    if (updates.length === 0) {
      await connection.rollback();
      return res.status(400).json({
        success: false,
        message: "No fields to update",
      });
    }

    values.push(id);

    await connection.execute(
      `UPDATE config SET ${updates.join(", ")} WHERE id = ?`,
      values
    );

    await connection.commit();

    // Fetch updated config
    const [updatedRows] = await connection.execute(
      "SELECT * FROM config WHERE id = ?",
      [id]
    );

    const updatedConfig = updatedRows[0];
    if (updatedConfig) {
      updatedConfig.isAutoApprovalAllowed = updatedConfig.isAutoApprovalAllowed === 1;
    }

    res.status(200).json({
      success: true,
      message: "Config updated successfully",
      data: updatedConfig,
    });
  } catch (error) {
    if (connection) await connection.rollback();
    console.error("Error updating config:", error);
    res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  } finally {
    if (connection) connection.release();
  }
};

// Start game with expiration date
export const startGameWithExpiration = async (req, res) => {
  const connection = await db.getConnection();
  try {
    const { numberOfPawnsUnlocked, creationMode, adminId, endTime } = req.body;
    if (!adminId) {
      return res.status(400).json({ message: "Admin ID is required" });
    }

    if (!["system", "manual"].includes(creationMode)) {
      return res.status(400).json({ message: "Invalid creation mode" });
    }

    if (!endTime) {
      return res.status(400).json({ message: "End time is required" });
    }

    // Validate end time format (YYYY-MM-DD or YYYY-MM-DD HH:MM:SS)
    const endTimeObj = new Date(endTime);
    if (isNaN(endTimeObj.getTime())) {
      return res.status(400).json({ message: "Invalid end time format" });
    }

    // 1️⃣ Fetch all FLMs
    const [flmRows] = await connection.execute("SELECT flmId FROM flms");
    if (flmRows.length === 0) {
      return res.status(400).json({ message: "No FLMs found" });
    }

    const totalFLMs = flmRows.length;
    if (totalFLMs < 2) {
      return res.status(400).json({
        message: "At least two players are required to start a game",
      });
    }

    const flmIds = flmRows.map(row => row.flmId);

    const getPairKey = (a, b) => {
      const [first, second] = [a, b].sort();
      return `${first}|${second}`;
    };

    // 2️⃣ Gather historical pairings to avoid repeating teams
    const [previousBoards] = await connection.execute(
      "SELECT player1, player2, player3, player4 FROM boards"
    );

    const existingPairs = new Set();
    for (const board of previousBoards) {
      const players = [
        board.player1,
        board.player2,
        board.player3,
        board.player4,
      ].filter(Boolean);

      for (let i = 0; i < players.length; i++) {
        for (let j = i + 1; j < players.length; j++) {
          existingPairs.add(getPairKey(players[i], players[j]));
        }
      }
    }

    const shuffleArray = array => {
      for (let i = array.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [array[i], array[j]] = [array[j], array[i]];
      }
    };

    const getBoardSizes = count => {
      if (count < 2) return [];

      const boardSizes = [];
      const remainder = count % 4;

      if (remainder === 0) {
        for (let i = 0; i < count / 4; i++) boardSizes.push(4);
      } else if (remainder === 1) {
        if (count === 5) {
          boardSizes.push(3, 2);
        } else {
          const fullBoards = Math.floor((count - 5) / 4);
          for (let i = 0; i < fullBoards; i++) boardSizes.push(4);
          boardSizes.push(3, 2);
        }
      } else {
        const fullBoards = Math.floor(count / 4);
        for (let i = 0; i < fullBoards; i++) boardSizes.push(4);
        if (remainder === 2) boardSizes.push(2);
        if (remainder === 3) boardSizes.push(3);
      }

      const totalPlanned = boardSizes.reduce((sum, size) => sum + size, 0);
      if (totalPlanned !== count) return [];
      return boardSizes;
    };

    const boardSizes = getBoardSizes(totalFLMs);
    if (boardSizes.length === 0) {
      return res.status(400).json({
        message:
          "Unable to determine valid board distribution. Please ensure there are enough players.",
      });
    }

    const maxAttempts = 500;
    let finalBoards = null;

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      const shuffled = [...flmIds];
      shuffleArray(shuffled);

      const candidateBoards = [];
      const usedPairs = new Set(existingPairs);
      let valid = true;
      let cursor = 0;

      for (const groupSize of boardSizes) {
        const group = shuffled.slice(cursor, cursor + groupSize);
        cursor += groupSize;

        const players = group.filter(Boolean);

        let hasConflict = false;
        for (let x = 0; x < players.length; x++) {
          for (let y = x + 1; y < players.length; y++) {
            const key = getPairKey(players[x], players[y]);
            if (usedPairs.has(key)) {
              hasConflict = true;
              break;
            }
          }
          if (hasConflict) break;
        }

        if (hasConflict) {
          valid = false;
          break;
        }

        for (let x = 0; x < players.length; x++) {
          for (let y = x + 1; y < players.length; y++) {
            usedPairs.add(getPairKey(players[x], players[y]));
          }
        }

        const paddedGroup = [...group];
        while (paddedGroup.length < 4) paddedGroup.push(null);
        candidateBoards.push(paddedGroup);
      }

      if (valid) {
        finalBoards = candidateBoards;
        break;
      }
    }

    if (!finalBoards) {
      return res.status(400).json({
        message:
          "Unable to create new boards without repeating previous player pairings. Please try again later.",
      });
    }

    await connection.beginTransaction();

    const pawnColors = ["blue", "red", "green", "yellow"];
    const colorCellArea = { blue: 1, red: 2, green: 3, yellow: 4 };

    // Format end time for SQL (IST)
    const endTimeIST = formatISTDateTimeForSQL(endTimeObj);

    // 4️⃣ Insert boards and generate pawns
    for (const group of finalBoards) {
      const [rawP1, rawP2, rawP3, rawP4] = group;
      const p1 = rawP1 ?? null;
      const p2 = rawP2 ?? null;
      const p3 = rawP3 ?? null;
      const p4 = rawP4 ?? null;

      const [boardResult] = await connection.execute(
        `INSERT INTO boards (player1, player2, player3, player4, creator, creationMode, status, numberOfPawnsUnlocked, endTime)
         VALUES (?, ?, ?, ?, ?, ?, 'active', ?, ?)`,
        [p1, p2, p3, p4, adminId, creationMode, numberOfPawnsUnlocked, endTimeIST]
      );
      const boardId = boardResult.insertId;

      const players = [p1, p2, p3, p4].filter(player => player !== null && player !== undefined);

      for (let index = 0; index < players.length; index++) {
        const playerId = players[index];
        const color = pawnColors[index % pawnColors.length];
        const areaNumber = colorCellArea[color];

        // Default: all pawns are 'base'
        let pawnTypes = new Array(4).fill("base");

        const unlockedCountRaw = Number(numberOfPawnsUnlocked);
        const unlockedCount = Number.isFinite(unlockedCountRaw)
          ? Math.min(Math.max(Math.floor(unlockedCountRaw), 0), 4)
          : 0;

        if (unlockedCount > 0) {
          const unlockedIndexes = [];
          while (unlockedIndexes.length < unlockedCount) {
            const rand = Math.floor(Math.random() * 4);
            if (!unlockedIndexes.includes(rand)) unlockedIndexes.push(rand);
          }
          unlockedIndexes.forEach(i => (pawnTypes[i] = "main"));
        }

        // Insert 4 pawns with proper attributes
        for (let i = 0; i < 4; i++) {
          const type = pawnTypes[i];

          let currentPos = 0;
          let prevPos = -1;

          if (type === "main") {
            currentPos = `cell-area-${areaNumber}-id-14`;
            prevPos = 0;
          }

          await connection.execute(
            `INSERT INTO pawns (id, boardId, playerId, type, color, currentPosition, prevPosition, isSafe)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [crypto.randomUUID(), boardId, playerId, type, color, currentPos, prevPos, 1]
          );
        }
      }
    }

    await connection.commit();

    res.status(200).json({
      message: `${finalBoards.length} boards created successfully with pawns initialized and end time set`,
      totalFLMs,
      totalBoards: finalBoards.length,
      endTime: endTimeIST,
    });
  } catch (error) {
    if (connection) await connection.rollback();
    console.error("Error starting game with expiration:", error);
    res.status(500).json({ message: "Internal server error", error: error.message });
  } finally {
    if (connection) connection.release();
  }
};

// Reset all boards - delete moveLogs, pawns, reset board fields, and recreate pawns
export const resetBoards = async (req, res) => {
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();

    // 1. Fetch all active boards with their configuration
    const [boards] = await connection.execute(
      `SELECT id, player1, player2, player3, player4, numberOfPawnsUnlocked 
       FROM boards
       WHERE status = 'active'`
    );

    const boardIds = boards.map(b => b.id);
    if (boardIds.length === 0) {
      await connection.commit();
      return res.status(200).json({
        success: true,
        message: "No boards to reset",
        data: {
          deletedMoveLogs: 0,
          deletedDiceRolls: 0,
          deletedPawns: 0,
          resetBoards: 0,
          recreatedPawns: 0,
          adjustedPlayers: 0,
        },
      });
    }

    // 2. Calculate net moves and dicerolls used/earned per player for these boards
    // Get all players involved in these boards
    const allPlayerIds = new Set();
    boards.forEach(board => {
      [board.player1, board.player2, board.player3, board.player4]
        .filter(Boolean)
        .forEach(playerId => allPlayerIds.add(playerId));
    });

    // Calculate game stats per player per board:
    // 1. Dice rolls used: count of distinct dice rolls (diceValue IS NOT NULL) - each decrements diceroll balance by 1
    // 2. Moves earned: sum of diceValue (dice value 1-6 = moves earned) - each adds to move balance
    // 3. Moves lost when killed: when gotCaptured=1, all moves earned on that board are deducted and transferred to killer
    const [gameStats] = await connection.execute(
      `SELECT 
        ml.playerId,
        ml.boardId,
        COUNT(DISTINCT CASE WHEN ml.diceValue IS NOT NULL THEN ml.id END) AS diceRollsUsed,
        COALESCE(SUM(CASE WHEN ml.diceValue IS NOT NULL THEN ml.diceValue ELSE 0 END), 0) AS movesEarnedFromDice,
        COALESCE(SUM(CASE WHEN ml.actualMoves > 0 THEN ml.actualMoves ELSE 0 END), 0) AS movesEarnedFromActualMoves,
        COALESCE(SUM(CASE WHEN ml.actualMoves < 0 THEN ABS(ml.actualMoves) ELSE 0 END), 0) AS movesLostFromActualMoves
       FROM moveLogs ml
       WHERE ml.boardId IN (${boardIds.map(() => '?').join(',')})
       GROUP BY ml.playerId, ml.boardId`,
      boardIds
    );

    // Calculate moves lost when pawn was killed (gotCaptured = 1)
    // When a pawn is killed, all moves earned on that board are deducted from killed player
    // and added to the killer. We need to track this per board.
    // Find kills: gotCaptured=1 entries show moves lost by killed player
    // Find killers: hasCaptured=1 entries on same board around same time show moves gained by killer
    const [killStats] = await connection.execute(
      `SELECT 
        killed.playerId AS killedPlayerId,
        killed.boardId,
        ABS(COALESCE(killed.actualMoves, 0)) AS movesLostWhenKilled
       FROM moveLogs killed
       WHERE killed.boardId IN (${boardIds.map(() => '?').join(',')})
         AND killed.gotCaptured = 1
         AND (killed.actualMoves IS NULL OR killed.actualMoves < 0)`,
      boardIds
    );
    
    // Find killers who gained moves from kills
    const [killerStats] = await connection.execute(
      `SELECT 
        killer.playerId AS killerPlayerId,
        killer.boardId,
        COALESCE(killer.actualMoves, 0) AS movesGainedFromKill
       FROM moveLogs killer
       WHERE killer.boardId IN (${boardIds.map(() => '?').join(',')})
         AND killer.hasCaptured = 1
         AND killer.actualMoves > 0`,
      boardIds
    );

    // Aggregate stats per player (across all boards being reset)
    let adjustedPlayers = 0;
    const playerAdjustments = new Map();

    // Process game stats
    gameStats.forEach(stat => {
      if (!playerAdjustments.has(stat.playerId)) {
        playerAdjustments.set(stat.playerId, { moves: 0, diceRolls: 0 });
      }
      const adj = playerAdjustments.get(stat.playerId);
      
      // Dice rolls used: add back to diceroll balance
      adj.diceRolls += stat.diceRollsUsed;
      
      // Moves earned from dice: subtract from move balance (they were added)
      // Use diceValue if available, otherwise use actualMoves
      const movesEarned = stat.movesEarnedFromDice > 0 
        ? stat.movesEarnedFromDice 
        : stat.movesEarnedFromActualMoves;
      adj.moves -= movesEarned;
      
      // Moves lost from actualMoves (negative values): add back (they were deducted)
      adj.moves += stat.movesLostFromActualMoves;
    });

    // Process kill stats - when killed, moves were deducted from killed player
    killStats.forEach(stat => {
      if (!playerAdjustments.has(stat.killedPlayerId)) {
        playerAdjustments.set(stat.killedPlayerId, { moves: 0, diceRolls: 0 });
      }
      const killedAdj = playerAdjustments.get(stat.killedPlayerId);
      // Moves lost when killed: add back (they were deducted)
      killedAdj.moves += stat.movesLostWhenKilled;
    });
    
    // Process killer stats - when killing, moves were added to killer
    killerStats.forEach(stat => {
      if (!playerAdjustments.has(stat.killerPlayerId)) {
        playerAdjustments.set(stat.killerPlayerId, { moves: 0, diceRolls: 0 });
      }
      const killerAdj = playerAdjustments.get(stat.killerPlayerId);
      // Moves gained from kill: subtract (they were added, need to remove)
      killerAdj.moves -= stat.movesGainedFromKill;
    });

    // Update FLM balances
    for (const [playerId, adjustments] of playerAdjustments.entries()) {
      if (adjustments.moves !== 0 || adjustments.diceRolls !== 0) {
        await connection.execute(
          `UPDATE flms 
           SET currentMoveBalance = GREATEST(COALESCE(currentMoveBalance, 0) + ?, 0),
               currentDiceRollBalance = GREATEST(COALESCE(currentDiceRollBalance, 0) + ?, 0),
               updatedAt = ?
           WHERE flmId = ?`,
          [adjustments.moves, adjustments.diceRolls, formatISTDateTimeForSQL(), playerId]
        );
        adjustedPlayers++;
      }
    }

    // 4. Delete moveLogs for these boards only
    const [moveLogsResult] = await connection.execute(
      `DELETE FROM moveLogs WHERE boardId IN (${boardIds.map(() => '?').join(',')})`,
      boardIds
    );
    const deletedMoveLogs = moveLogsResult.affectedRows || 0;

    // 5. Delete diceRolls for these boards only (using currentBoardId)
    const [diceRollsResult] = await connection.execute(
      `DELETE FROM diceRolls WHERE currentBoardId IN (${boardIds.map(() => '?').join(',')})`,
      boardIds
    );
    const deletedDiceRolls = diceRollsResult.affectedRows || 0;

    // 6. Delete all pawns for these boards
    const [pawnsResult] = await connection.execute(
      `DELETE FROM pawns WHERE boardId IN (${boardIds.map(() => '?').join(',')})`,
      boardIds
    );
    const deletedPawns = pawnsResult.affectedRows || 0;

    // 7. Reset all boards: status='active', clear winners/loser, reset timestamps
    const istDateTimeString = formatISTDateTimeForSQL();
    const [boardsResult] = await connection.execute(
      `UPDATE boards 
       SET status = 'active',
           winner1 = NULL,
           winner2 = NULL,
           winner3 = NULL,
           loser = NULL,
           endTime = NULL,
           startTime = ?
       WHERE id IN (${boardIds.map(() => '?').join(',')})`,
      [istDateTimeString, ...boardIds]
    );
    const resetBoards = boardsResult.affectedRows || 0;

    // 8. Recreate pawns for all boards (same logic as startGame)
    const pawnColors = ["blue", "red", "green", "yellow"];
    const colorCellArea = { blue: 1, red: 2, green: 3, yellow: 4 };
    let recreatedPawns = 0;

    for (const board of boards) {
      const players = [board.player1, board.player2, board.player3, board.player4].filter(
        player => player !== null && player !== undefined
      );

      for (let index = 0; index < players.length; index++) {
        const playerId = players[index];
        const color = pawnColors[index % pawnColors.length];
        const areaNumber = colorCellArea[color];

        // Default: all pawns are 'base'
        let pawnTypes = new Array(4).fill("base");

        const unlockedCountRaw = Number(board.numberOfPawnsUnlocked);
        const unlockedCount = Number.isFinite(unlockedCountRaw)
          ? Math.min(Math.max(Math.floor(unlockedCountRaw), 0), 4)
          : 0;

        if (unlockedCount > 0) {
          const unlockedIndexes = [];
          while (unlockedIndexes.length < unlockedCount) {
            const rand = Math.floor(Math.random() * 4);
            if (!unlockedIndexes.includes(rand)) unlockedIndexes.push(rand);
          }
          unlockedIndexes.forEach(i => (pawnTypes[i] = "main"));
        }

        // Insert 4 pawns with proper attributes
        for (let i = 0; i < 4; i++) {
          const type = pawnTypes[i];

          let currentPos = 0;
          let prevPos = -1;

          if (type === "main") {
            currentPos = `cell-area-${areaNumber}-id-14`;
            prevPos = 0;
          }

          await connection.execute(
            `INSERT INTO pawns (id, boardId, playerId, type, color, currentPosition, prevPosition, isSafe)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [crypto.randomUUID(), board.id, playerId, type, color, currentPos, prevPos, 1]
          );
          recreatedPawns++;
        }
      }
    }

    await connection.commit();

    res.status(200).json({
      success: true,
      message: "All boards reset successfully",
      data: {
        deletedMoveLogs,
        deletedDiceRolls,
        deletedPawns,
        resetBoards,
        recreatedPawns,
        adjustedPlayers,
      },
    });
  } catch (error) {
    if (connection) await connection.rollback();
    console.error("Error resetting boards:", error);
    res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  } finally {
    if (connection) connection.release();
  }
};

// Give points to FLM/SLM/TLM by admin (default: FLM)
export const givePoints = async (req, res) => {
  const connection = await db.getConnection();
  try {
    const { adminId, userId, userType = "flm", points, reason } = req.body;

    // Validation
    if (!adminId) {
      return res.status(400).json({
        success: false,
        message: "Admin ID is required",
      });
    }

    if (!userId) {
      return res.status(400).json({
        success: false,
        message: "Recipient ID is required",
      });
    }

    const normalizedUserType = (userType || "flm").toLowerCase();
    if (!["flm", "slm", "tlm"].includes(normalizedUserType)) {
      return res.status(400).json({
        success: false,
        message: "User type must be 'flm', 'slm', or 'tlm' (default: 'flm')",
      });
    }

    if (!points || isNaN(parseInt(points))) {
      return res.status(400).json({
        success: false,
        message: "Points must be a valid number",
      });
    }

    const pointsInt = parseInt(points);
    if (pointsInt <= 0) {
      return res.status(400).json({
        success: false,
        message: "Points must be greater than 0",
      });
    }

    // Verify admin exists
    const [adminRows] = await connection.execute(
      "SELECT adminId FROM admins WHERE adminId = ?",
      [adminId]
    );

    if (adminRows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Admin not found",
      });
    }

    // Verify recipient exists and get their info
    let recipientTable;
    let userIdField;
    let recipientNameField;
    let recipientName;
    let diceRollBalanceField;

    if (normalizedUserType === "flm") {
      recipientTable = "flms";
      userIdField = "flmId";
      recipientNameField = "flmName";
      diceRollBalanceField = "currentDiceRollBalance";
      const [flmRows] = await connection.execute(
        "SELECT flmId, flmName, points, currentDiceRollBalance FROM flms WHERE flmId = ?",
        [userId]
      );
      if (flmRows.length === 0) {
        return res.status(404).json({
          success: false,
          message: "FLM not found",
        });
      }
      recipientName = flmRows[0].flmName;
    } else if (normalizedUserType === "slm") {
      recipientTable = "slms";
      userIdField = "slmId";
      recipientNameField = "slmName";
      diceRollBalanceField = "currentDiceRollBalance";
      const [slmRows] = await connection.execute(
        "SELECT slmId, slmName, points, currentDiceRollBalance FROM slms WHERE slmId = ?",
        [userId]
      );
      if (slmRows.length === 0) {
        return res.status(404).json({
          success: false,
          message: "SLM not found",
        });
      }
      recipientName = slmRows[0].slmName;
    } else if (normalizedUserType === "tlm") {
      recipientTable = "tlms";
      userIdField = "tlmId";
      recipientNameField = "tlmName";
      diceRollBalanceField = "currentDiceRollBalance";
      const [tlmRows] = await connection.execute(
        "SELECT tlmId, tlmName, points, currentDiceRollBalance FROM tlms WHERE tlmId = ?",
        [userId]
      );
      if (tlmRows.length === 0) {
        return res.status(404).json({
          success: false,
          message: "TLM not found",
        });
      }
      recipientName = tlmRows[0].tlmName;
    }

    // Get pointToDiceRollRatio from config
    const [configRows] = await connection.execute(
      `SELECT pointToDiceRollRatio
       FROM config
       WHERE pointToDiceRollRatio IS NOT NULL
       ORDER BY createdAt DESC
       LIMIT 1`
    );
    const pointToDiceRollRatio = Number(configRows?.[0]?.pointToDiceRollRatio) || 1;
    const diceRollsToAdd = pointsInt * pointToDiceRollRatio;

    await connection.beginTransaction();

    // Get current points and dice roll balance
    const [currentDataRows] = await connection.execute(
      `SELECT points, ${diceRollBalanceField} AS diceRollBalance
       FROM ${recipientTable} WHERE ${userIdField} = ?`,
      [userId]
    );
    const currentPoints = currentDataRows[0].points || 0;
    const currentDiceRollBalance = currentDataRows[0].diceRollBalance || 0;
    const newPoints = currentPoints + pointsInt;
    const newDiceRollBalance = currentDiceRollBalance + diceRollsToAdd;

    // Update recipient's points and dice roll balance
    const istDateTimeString = formatISTDateTimeForSQL();
    await connection.execute(
      `UPDATE ${recipientTable} 
       SET points = ?, ${diceRollBalanceField} = ?, updatedAt = ?
       WHERE ${userIdField} = ?`,
      [newPoints, newDiceRollBalance, istDateTimeString, userId]
    );

    // Record in adminPoints table for the recipient
    const adminPointsId = crypto.randomUUID();
    await connection.execute(
      `INSERT INTO adminPoints (id, adminId, userId, userType, points, reason, createdAt, updatedAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [adminPointsId, adminId, userId, normalizedUserType, pointsInt, reason || null, istDateTimeString, istDateTimeString]
    );

    await connection.commit();

    res.status(200).json({
      success: true,
      message: `Points given successfully to ${normalizedUserType.toUpperCase()}`,
      data: {
        id: adminPointsId,
        adminId,
        userId,
        recipientName,
        userType: normalizedUserType,
        pointsGiven: pointsInt,
        diceRollsGiven: diceRollsToAdd,
        previousPoints: currentPoints,
        newPoints: newPoints,
        previousDiceRollBalance: currentDiceRollBalance,
        newDiceRollBalance: newDiceRollBalance,
        reason: reason || null,
        createdAt: istDateTimeString,
      },
    });
  } catch (error) {
    if (connection) await connection.rollback();
    console.error("Error giving points:", error);
    res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  } finally {
    if (connection) connection.release();
  }
};

export const startManualGame = async(req,res) => {
  const connection = await db.getConnection();
  try{
    const { playerIds, numberOfPawnsUnlocked, adminId, endTime } = req.body;
    
    // Validate adminId
    if (!adminId) {
      return res.status(400).json({ 
        success: false,
        message: "Admin ID is required" 
      });
    }

    // Validate playerIds - can be array or individual players
    let players = [];
    if (Array.isArray(playerIds)) {
      players = playerIds.filter(p => p != null && p !== '');
    } else if (req.body.player1 || req.body.player2) {
      // Support legacy format with player1, player2, etc.
      players = [
        req.body.player1,
        req.body.player2,
        req.body.player3,
        req.body.player4
      ].filter(p => p != null && p !== '');
    } else {
      return res.status(400).json({ 
        success: false,
        message: "Player IDs are required. Provide playerIds array or player1, player2, etc." 
      });
    }

    // Validate player count (min 2, max 4)
    if (players.length < 2) {
      return res.status(400).json({ 
        success: false,
        message: "Minimum 2 players are required" 
      });
    }
    if (players.length > 4) {
      return res.status(400).json({ 
        success: false,
        message: "Maximum 4 players are allowed" 
      });
    }

    // Validate numberOfPawnsUnlocked (default 1, range 0-4)
    const pawnsUnlocked = numberOfPawnsUnlocked !== undefined 
      ? Number(numberOfPawnsUnlocked) 
      : 1;
    
    if (isNaN(pawnsUnlocked) || pawnsUnlocked < 0 || pawnsUnlocked > 4) {
      return res.status(400).json({ 
        success: false,
        message: "numberOfPawnsUnlocked must be a number between 0 and 4" 
      });
    }

    // Check for duplicate player IDs
    const uniquePlayers = [...new Set(players)];
    if (uniquePlayers.length !== players.length) {
      return res.status(400).json({ 
        success: false,
        message: "Duplicate player IDs are not allowed" 
      });
    }

    await connection.beginTransaction();

    // Check if each player is NOT active in diceRolls table
    // A player is considered active if they have a currentBoardId pointing to a board with status 'active'
    const placeholders = players.map(() => '?').join(',');
    const [activePlayers] = await connection.execute(
      `SELECT dr.playerId, dr.currentBoardId, b.status as boardStatus
       FROM diceRolls dr
       INNER JOIN boards b ON dr.currentBoardId = b.id
       WHERE dr.playerId IN (${placeholders}) 
       AND dr.currentBoardId IS NOT NULL
       AND b.status = 'active'`,
      players
    );

    if (activePlayers.length > 0) {
      await connection.rollback();
      const activePlayerIds = activePlayers.map(p => p.playerId).join(', ');
      return res.status(400).json({ 
        success: false,
        message: `The following players are already active in a game: ${activePlayerIds}` 
      });
    }

    // Verify all players exist in flms table
    const [existingPlayers] = await connection.execute(
      `SELECT flmId FROM flms WHERE flmId IN (${placeholders})`,
      players
    );

    if (existingPlayers.length !== players.length) {
      await connection.rollback();
      const existingPlayerIds = existingPlayers.map(p => p.flmId);
      const missingPlayers = players.filter(p => !existingPlayerIds.includes(p));
      return res.status(400).json({ 
        success: false,
        message: `The following player IDs do not exist: ${missingPlayers.join(', ')}` 
      });
    }

    // Get current IST time for startTime
    const startTimeIST = formatISTDateTimeForSQL();

    // Format end time if provided
    let endTimeIST = null;
    if (endTime) {
      const endTimeObj = new Date(endTime);
      if (isNaN(endTimeObj.getTime())) {
        await connection.rollback();
        return res.status(400).json({ 
          success: false,
          message: "Invalid end time format"
        });
      }
      endTimeIST = formatISTDateTimeForSQL(endTimeObj);
    }

    // Create board
    const [p1, p2, p3, p4] = players;
    
    const [boardResult] = await connection.execute(
      `INSERT INTO boards (player1, player2, player3, player4, creator, creationMode, status, numberOfPawnsUnlocked, startTime, endTime)
       VALUES (?, ?, ?, ?, ?, 'manual', 'active', ?, ?, ?)`,
      [p1, p2, p3 || null, p4 || null, adminId, pawnsUnlocked, startTimeIST, endTimeIST]
    );
    const boardId = boardResult.insertId;

    // Create pawns for all players
    const pawnColors = ["blue", "red", "green", "yellow"];
    const colorCellArea = { blue: 1, red: 2, green: 3, yellow: 4 };

    for (let index = 0; index < players.length; index++) {
      const playerId = players[index];
      const color = pawnColors[index % pawnColors.length];
      const areaNumber = colorCellArea[color];

      // Default: all pawns are 'base'
      let pawnTypes = new Array(4).fill("base");

      // Set unlocked pawns to 'main' type
      if (pawnsUnlocked > 0) {
        const unlockedIndexes = [];
        while (unlockedIndexes.length < pawnsUnlocked) {
          const rand = Math.floor(Math.random() * 4);
          if (!unlockedIndexes.includes(rand)) unlockedIndexes.push(rand);
        }
        unlockedIndexes.forEach(i => (pawnTypes[i] = "main"));
      }

      // Insert 4 pawns with proper attributes
      for (let i = 0; i < 4; i++) {
        const type = pawnTypes[i];

        let currentPos = 0;
        let prevPos = -1;

        if (type === "main") {
          currentPos = `cell-area-${areaNumber}-id-14`;
          prevPos = 0;
        }

        await connection.execute(
          `INSERT INTO pawns (id, boardId, playerId, type, color, currentPosition, prevPosition, isSafe)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [crypto.randomUUID(), boardId, playerId, type, color, currentPos, prevPos, 1]
        );
      }
    }

    // // Set currentTurn to the blue player (first player)
    // const bluePlayerId = players[0];
    // await connection.execute(
    //   `UPDATE boards SET currentTurn = ? WHERE id = ?`,
    //   [bluePlayerId, boardId]
    // );

    await connection.commit();

    res.status(200).json({
      success: true,
      message: "Manual game started successfully",
      data: {
        boardId,
        players: players,
        numberOfPawnsUnlocked: pawnsUnlocked,
        creationMode: "manual",
        creator: adminId,
        startTime: startTimeIST,
        endTime: endTimeIST,
        currentTurn: bluePlayerId
      }
    });

  } catch (error) {
    if (connection) await connection.rollback();
    console.error("Error starting manual game:", error);
    res.status(500).json({ 
      success: false,
      message: "Internal server error", 
      error: error.message 
    });
  } finally {
    if (connection) connection.release();
  }
}

// Upload Types management functions
export const createUploadType = async (req, res) => {
  const connection = await db.getConnection();

  try {
    const { typeName, folderName, requiresBrand, requiresCamp, isActive, displayOrder } = req.body;

    if (!typeName) {
      return res.status(400).json({
        success: false,
        message: "Type name is required",
      });
    }

    if (!folderName) {
      return res.status(400).json({
        success: false,
        message: "Folder name is required",
      });
    }

    // Check if upload type already exists (case-insensitive check)
    const [existingRows] = await connection.execute(
      "SELECT * FROM activityTypes WHERE LOWER(typeName) = ?",
      [typeName.toLowerCase()]
    );

    if (existingRows.length > 0) {
      return res.status(400).json({
        success: false,
        message: "Upload type with this name already exists",
      });
    }

    await connection.beginTransaction();

    const uploadTypeId = crypto.randomUUID();
    const istDateTimeString = formatISTDateTimeForSQL();
    // Preserve capitalization: if all lowercase, capitalize first letter; otherwise keep as is
    const normalizedTypeName = typeName === typeName.toLowerCase()
      ? typeName.charAt(0).toUpperCase() + typeName.slice(1).toLowerCase()
      : typeName;

    await connection.execute(
      `INSERT INTO activityTypes (id, typeName, folderName, requiresBrand, requiresCamp, isActive, displayOrder, createdAt, updatedAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        uploadTypeId,
        normalizedTypeName,
        folderName,
        requiresBrand ? 1 : 0,
        requiresCamp ? 1 : 0,
        isActive !== undefined ? (isActive ? 1 : 0) : 1,
        displayOrder ? parseInt(displayOrder) : 0,
        istDateTimeString,
        istDateTimeString,
      ]
    );

    await connection.commit();

    res.status(201).json({
      success: true,
      message: "Upload type created successfully",
      data: {
        id: uploadTypeId,
        typeName: normalizedTypeName,
        folderName,
        requiresBrand: requiresBrand ? true : false,
        requiresCamp: requiresCamp ? true : false,
        isActive: isActive !== undefined ? (isActive ? true : false) : true,
        displayOrder: displayOrder ? parseInt(displayOrder) : 0,
      },
    });
  } catch (error) {
    if (connection) await connection.rollback();
    console.error("Error creating upload type:", error);
    res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  } finally {
    if (connection) connection.release();
  }
};

export const updateUploadType = async (req, res) => {
  const connection = await db.getConnection();

  try {
    const { id } = req.params;
    const { typeName, folderName, requiresBrand, requiresCamp, isActive, displayOrder } = req.body;

    // Check if upload type exists
    const [uploadTypeRows] = await connection.execute(
      "SELECT * FROM activityTypes WHERE id = ?",
      [id]
    );

    if (uploadTypeRows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Upload type not found",
      });
    }

    // If typeName is being updated, check if new name already exists
    if (typeName && typeName.toLowerCase() !== uploadTypeRows[0].typeName) {
      const [existingRows] = await connection.execute(
        "SELECT * FROM activityTypes WHERE typeName = ? AND id != ?",
        [typeName.toLowerCase(), id]
      );

      if (existingRows.length > 0) {
        return res.status(400).json({
          success: false,
          message: "Upload type with this name already exists",
        });
      }
    }

    await connection.beginTransaction();

    // Build update query dynamically
    const updates = [];
    const values = [];

    if (typeName !== undefined) {
      updates.push("typeName = ?");
      // Preserve capitalization: if all lowercase, capitalize first letter; otherwise keep as is
      const processedTypeName = typeName === typeName.toLowerCase()
        ? typeName.charAt(0).toUpperCase() + typeName.slice(1).toLowerCase()
        : typeName;
      values.push(processedTypeName);
    }

    if (folderName !== undefined) {
      updates.push("folderName = ?");
      values.push(folderName);
    }

    if (requiresBrand !== undefined) {
      updates.push("requiresBrand = ?");
      values.push(requiresBrand ? 1 : 0);
    }

    if (requiresCamp !== undefined) {
      updates.push("requiresCamp = ?");
      values.push(requiresCamp ? 1 : 0);
    }

    if (isActive !== undefined) {
      updates.push("isActive = ?");
      values.push(isActive ? 1 : 0);
    }

    if (displayOrder !== undefined) {
      updates.push("displayOrder = ?");
      values.push(parseInt(displayOrder) || 0);
    }

    if (updates.length === 0) {
      return res.status(400).json({
        success: false,
        message: "No fields to update",
      });
    }

    // Always update updatedAt with IST time
    const istDateTimeString = formatISTDateTimeForSQL();
    updates.push("updatedAt = ?");
    values.push(istDateTimeString);
    values.push(id);

    await connection.execute(
      `UPDATE activityTypes SET ${updates.join(", ")} WHERE id = ?`,
      values
    );

    await connection.commit();

    // Fetch updated upload type
    const [updatedRows] = await connection.execute(
      "SELECT * FROM activityTypes WHERE id = ?",
      [id]
    );

    res.status(200).json({
      success: true,
      message: "Upload type updated successfully",
      data: updatedRows[0],
    });
  } catch (error) {
    if (connection) await connection.rollback();
    console.error("Error updating upload type:", error);
    res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  } finally {
    if (connection) connection.release();
  }
};

export const getUploadTypeById = async (req, res) => {
  const connection = await db.getConnection();

  try {
    const { id } = req.params;

    const [uploadTypeRows] = await connection.execute(
      "SELECT * FROM activityTypes WHERE id = ?",
      [id]
    );

    if (uploadTypeRows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Upload type not found",
      });
    }

    res.status(200).json({
      success: true,
      data: uploadTypeRows[0],
    });
  } catch (error) {
    console.error("Error fetching upload type:", error);
    res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  } finally {
    if (connection) connection.release();
  }
};

export const getAllUploadTypes = async (req, res) => {
  const connection = await db.getConnection();

  try {
    const { isActive, search } = req.query;

    let query = "SELECT * FROM activityTypes WHERE 1=1";
    const params = [];

    if (isActive !== undefined) {
      query += " AND isActive = ?";
      params.push(isActive === "true" ? 1 : 0);
    }

    if (search) {
      query += " AND (typeName LIKE ? OR folderName LIKE ?)";
      params.push(`%${search}%`, `%${search}%`);
    }

    query += " ORDER BY displayOrder ASC, typeName ASC";

    const [uploadTypes] = await connection.execute(query, params);

    res.status(200).json({
      success: true,
      data: {
        uploadTypes,
        total: uploadTypes.length,
      },
    });
  } catch (error) {
    console.error("Error fetching upload types:", error);
    res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  } finally {
    if (connection) connection.release();
  }
};

export const deleteUploadType = async (req, res) => {
  const connection = await db.getConnection();

  try {
    const { id } = req.params;

    // Check if upload type exists
    const [uploadTypeRows] = await connection.execute(
      "SELECT * FROM activityTypes WHERE id = ?",
      [id]
    );

    if (uploadTypeRows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Upload type not found",
      });
    }

    // Check if there are any uploads using this type
    const [uploadRows] = await connection.execute(
      "SELECT COUNT(*) as count FROM uploads WHERE type = ?",
      [uploadTypeRows[0].typeName]
    );

    if (uploadRows[0].count > 0) {
      return res.status(400).json({
        success: false,
        message: `Cannot delete upload type. There are ${uploadRows[0].count} upload(s) using this type.`,
      });
    }

    await connection.beginTransaction();

    await connection.execute("DELETE FROM activityTypes WHERE id = ?", [id]);

    await connection.commit();

    res.status(200).json({
      success: true,
      message: "Upload type deleted successfully",
    });
  } catch (error) {
    if (connection) await connection.rollback();
    console.error("Error deleting upload type:", error);
    res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  } finally {
    if (connection) connection.release();
  }
};

export const createActivityType = async (req, res) => {
  const connection = await db.getConnection();

  try {
    const { typeName, folderName, activitySpecificFields, isActive, displayOrder } = req.body;

    if (!typeName) {
      return res.status(400).json({
        success: false,
        message: "Type name is required",
      });
    }

    if (!folderName) {
      return res.status(400).json({
        success: false,
        message: "Folder name is required",
      });
    }

    // Check if activity type already exists (case-insensitive check)
    const [existingRows] = await connection.execute(
      "SELECT * FROM activityTypes WHERE LOWER(typeName) = ?",
      [typeName.toLowerCase()]
    );

    if (existingRows.length > 0) {
      return res.status(400).json({
        success: false,
        message: "Activity type with this name already exists",
      });
    }

    await connection.beginTransaction();

    const activityTypeId = crypto.randomUUID();
    const istDateTimeString = formatISTDateTimeForSQL();
    // Preserve capitalization: if all lowercase, capitalize first letter; otherwise keep as is
    const normalizedTypeName = typeName === typeName.toLowerCase()
      ? typeName.charAt(0).toUpperCase() + typeName.slice(1).toLowerCase()
      : typeName;

    // Handle activitySpecificFields - convert to JSON string if provided
    // Expected format: [{fieldName: "campname", type: "string", required: true}, ...]
    let activitySpecificFieldsJson = null;
    if (activitySpecificFields !== undefined && activitySpecificFields !== null) {
      let parsedFields = null;
      
      if (typeof activitySpecificFields === 'string') {
        try {
          parsedFields = JSON.parse(activitySpecificFields);
        } catch (e) {
          return res.status(400).json({
            success: false,
            message: "activitySpecificFields must be valid JSON",
          });
        }
      } else {
        parsedFields = activitySpecificFields;
      }

      // Validate structure: should be an array of field definitions
      if (!Array.isArray(parsedFields)) {
        return res.status(400).json({
          success: false,
          message: "activitySpecificFields must be an array of field definitions",
        });
      }

      // Validate each field definition
      for (let i = 0; i < parsedFields.length; i++) {
        const field = parsedFields[i];
        if (!field.fieldName || typeof field.fieldName !== 'string') {
          return res.status(400).json({
            success: false,
            message: `activitySpecificFields[${i}]: fieldName is required and must be a string`,
          });
        }
        if (!field.type || typeof field.type !== 'string') {
          return res.status(400).json({
            success: false,
            message: `activitySpecificFields[${i}]: type is required and must be a string`,
          });
        }
        if (field.required !== undefined && typeof field.required !== 'boolean') {
          return res.status(400).json({
            success: false,
            message: `activitySpecificFields[${i}]: required must be a boolean`,
          });
        }
        
        // Validate pointFactor: optional, but if provided must be a number
        if (field.pointFactor !== undefined && (typeof field.pointFactor !== 'number' || isNaN(field.pointFactor))) {
          return res.status(400).json({
            success: false,
            message: `activitySpecificFields[${i}]: pointFactor must be a number`,
          });
        }
        
        // Validate diamonds: optional, but if provided must be a number
        if (field.diamonds !== undefined && (typeof field.diamonds !== 'number' || isNaN(field.diamonds))) {
          return res.status(400).json({
            success: false,
            message: `activitySpecificFields[${i}]: diamonds must be a number`,
          });
        }
        
        // Validate diamonds: optional, but if provided must be a number
        if (field.diamonds !== undefined && (typeof field.diamonds !== 'number' || isNaN(field.diamonds))) {
          return res.status(400).json({
            success: false,
            message: `activitySpecificFields[${i}]: diamonds must be a number`,
          });
        }
        
        // Validate dropdown fields: must have options array
        if (field.type === 'dropdown') {
          if (!field.options || !Array.isArray(field.options)) {
            return res.status(400).json({
              success: false,
              message: `activitySpecificFields[${i}]: dropdown type requires an options array`,
            });
          }
          if (field.options.length === 0) {
            return res.status(400).json({
              success: false,
              message: `activitySpecificFields[${i}]: dropdown options array cannot be empty`,
            });
          }
          // Validate each option: can be string or object with value/label
          for (let j = 0; j < field.options.length; j++) {
            const option = field.options[j];
            if (typeof option === 'string') {
              // String option is valid
              continue;
            } else if (typeof option === 'object' && option !== null) {
              // Object option must have value or label
              if (!option.value && !option.label) {
                return res.status(400).json({
                  success: false,
                  message: `activitySpecificFields[${i}]: options[${j}] must be a string or object with value/label`,
                });
              }
              // Validate pointFactor: optional, can be null, undefined, or a number
              if (option.pointFactor !== undefined && option.pointFactor !== null) {
                if (typeof option.pointFactor !== 'number' || isNaN(option.pointFactor)) {
                  return res.status(400).json({
                    success: false,
                    message: `activitySpecificFields[${i}]: options[${j}].pointFactor must be a number or null`,
                  });
                }
              }
              // Validate diamonds: optional, can be null, undefined, or a number
              if (option.diamonds !== undefined && option.diamonds !== null) {
                if (typeof option.diamonds !== 'number' || isNaN(option.diamonds)) {
                  return res.status(400).json({
                    success: false,
                    message: `activitySpecificFields[${i}]: options[${j}].diamonds must be a number or null`,
                  });
                }
              }
              // Validate diamonds: optional, can be null, undefined, or a number
              if (option.diamonds !== undefined && option.diamonds !== null) {
                if (typeof option.diamonds !== 'number' || isNaN(option.diamonds)) {
                  return res.status(400).json({
                    success: false,
                    message: `activitySpecificFields[${i}]: options[${j}].diamonds must be a number or null`,
                  });
                }
              }
            } else {
              return res.status(400).json({
                success: false,
                message: `activitySpecificFields[${i}]: options[${j}] must be a string or object`,
              });
            }
          }
        }
      }

      activitySpecificFieldsJson = JSON.stringify(parsedFields);
    }

    await connection.execute(
      `INSERT INTO activityTypes (id, typeName, folderName, activitySpecificFields, isActive, displayOrder, createdAt, updatedAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        activityTypeId,
        normalizedTypeName,
        folderName,
       
        activitySpecificFieldsJson,
        isActive !== undefined ? (isActive ? 1 : 0) : 1,
        displayOrder ? parseInt(displayOrder) : 0,
        istDateTimeString,
        istDateTimeString,
      ]
    );

    await connection.commit();

    // Parse activitySpecificFields for response
    let parsedActivitySpecificFields = null;
    if (activitySpecificFieldsJson) {
      try {
        parsedActivitySpecificFields = JSON.parse(activitySpecificFieldsJson);
      } catch (e) {
        parsedActivitySpecificFields = activitySpecificFieldsJson;
      }
    }

    res.status(201).json({
      success: true,
      message: "Activity type created successfully",
      data: {
        id: activityTypeId,
        typeName: normalizedTypeName,
        folderName,
       
        activitySpecificFields: parsedActivitySpecificFields,
        isActive: isActive !== undefined ? (isActive ? true : false) : true,
        displayOrder: displayOrder ? parseInt(displayOrder) : 0,
      },
    });
  } catch (error) {
    if (connection) await connection.rollback();
    console.error("Error creating activity type:", error);
    res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  } finally {
    if (connection) connection.release();
  }
};

export const updateActivityType = async (req, res) => {
  const connection = await db.getConnection();

  try {
    const { id } = req.params;
    const { typeName, folderName, requiresBrand, requiresCamp, activitySpecificFields, isActive, displayOrder } = req.body;

    // Check if activity type exists
    const [activityTypeRows] = await connection.execute(
      "SELECT * FROM activityTypes WHERE id = ?",
      [id]
    );

    if (activityTypeRows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Activity type not found",
      });
    }

    // If typeName is being updated, check if new name already exists
    if (typeName && typeName.toLowerCase() !== activityTypeRows[0].typeName.toLowerCase()) {
      const [existingRows] = await connection.execute(
        "SELECT * FROM activityTypes WHERE LOWER(typeName) = ? AND id != ?",
        [typeName.toLowerCase(), id]
      );

      if (existingRows.length > 0) {
        return res.status(400).json({
          success: false,
          message: "Activity type with this name already exists",
        });
      }
    }

    await connection.beginTransaction();

    // Build update query dynamically
    const updates = [];
    const values = [];

    if (typeName !== undefined) {
      updates.push("typeName = ?");
      // Preserve capitalization: if all lowercase, capitalize first letter; otherwise keep as is
      const processedTypeName = typeName === typeName.toLowerCase()
        ? typeName.charAt(0).toUpperCase() + typeName.slice(1).toLowerCase()
        : typeName;
      values.push(processedTypeName);
    }

    if (folderName !== undefined) {
      updates.push("folderName = ?");
      values.push(folderName);
    }

    if (requiresBrand !== undefined) {
      updates.push("requiresBrand = ?");
      values.push(requiresBrand ? 1 : 0);
    }

    if (requiresCamp !== undefined) {
      updates.push("requiresCamp = ?");
      values.push(requiresCamp ? 1 : 0);
    }

    if (activitySpecificFields !== undefined) {
      let activitySpecificFieldsJson = null;
      if (activitySpecificFields !== null) {
        let parsedFields = null;
        
        if (typeof activitySpecificFields === 'string') {
          try {
            parsedFields = JSON.parse(activitySpecificFields);
          } catch (e) {
            await connection.rollback();
            return res.status(400).json({
              success: false,
              message: "activitySpecificFields must be valid JSON",
            });
          }
        } else {
          parsedFields = activitySpecificFields;
        }

        // Validate structure: should be an array of field definitions
        if (!Array.isArray(parsedFields)) {
          await connection.rollback();
          return res.status(400).json({
            success: false,
            message: "activitySpecificFields must be an array of field definitions",
          });
        }

        // Validate each field definition
        for (let i = 0; i < parsedFields.length; i++) {
          const field = parsedFields[i];
          if (!field.fieldName || typeof field.fieldName !== 'string') {
            await connection.rollback();
            return res.status(400).json({
              success: false,
              message: `activitySpecificFields[${i}]: fieldName is required and must be a string`,
            });
          }
          if (!field.type || typeof field.type !== 'string') {
            await connection.rollback();
            return res.status(400).json({
              success: false,
              message: `activitySpecificFields[${i}]: type is required and must be a string`,
            });
          }
          if (field.required !== undefined && typeof field.required !== 'boolean') {
            await connection.rollback();
            return res.status(400).json({
              success: false,
              message: `activitySpecificFields[${i}]: required must be a boolean`,
            });
          }
          
          // Validate pointFactor: optional, but if provided must be a number
          if (field.pointFactor !== undefined && (typeof field.pointFactor !== 'number' || isNaN(field.pointFactor))) {
            await connection.rollback();
            return res.status(400).json({
              success: false,
              message: `activitySpecificFields[${i}]: pointFactor must be a number`,
            });
          }
          
          // Validate diamonds: optional, but if provided must be a number
          if (field.diamonds !== undefined && (typeof field.diamonds !== 'number' || isNaN(field.diamonds))) {
            await connection.rollback();
            return res.status(400).json({
              success: false,
              message: `activitySpecificFields[${i}]: diamonds must be a number`,
            });
          }
          
          // Validate diamonds: optional, but if provided must be a number
          if (field.diamonds !== undefined && (typeof field.diamonds !== 'number' || isNaN(field.diamonds))) {
            await connection.rollback();
            return res.status(400).json({
              success: false,
              message: `activitySpecificFields[${i}]: diamonds must be a number`,
            });
          }
          
          // Validate dropdown fields: must have options array
          if (field.type === 'dropdown') {
            if (!field.options || !Array.isArray(field.options)) {
              await connection.rollback();
              return res.status(400).json({
                success: false,
                message: `activitySpecificFields[${i}]: dropdown type requires an options array`,
              });
            }
            if (field.options.length === 0) {
              await connection.rollback();
              return res.status(400).json({
                success: false,
                message: `activitySpecificFields[${i}]: dropdown options array cannot be empty`,
              });
            }
            // Validate each option: can be string or object with value/label
            for (let j = 0; j < field.options.length; j++) {
              const option = field.options[j];
              if (typeof option === 'string') {
                // String option is valid
                continue;
              } else if (typeof option === 'object' && option !== null) {
                // Object option must have value or label
                if (!option.value && !option.label) {
                  await connection.rollback();
                  return res.status(400).json({
                    success: false,
                    message: `activitySpecificFields[${i}]: options[${j}] must be a string or object with value/label`,
                  });
                }
                // Validate pointFactor: optional, can be null, undefined, or a number
                if (option.pointFactor !== undefined && option.pointFactor !== null) {
                  if (typeof option.pointFactor !== 'number' || isNaN(option.pointFactor)) {
                    await connection.rollback();
                    return res.status(400).json({
                      success: false,
                      message: `activitySpecificFields[${i}]: options[${j}].pointFactor must be a number or null`,
                    });
                  }
                }
                // Validate diamonds: optional, can be null, undefined, or a number
                if (option.diamonds !== undefined && option.diamonds !== null) {
                  if (typeof option.diamonds !== 'number' || isNaN(option.diamonds)) {
                    await connection.rollback();
                    return res.status(400).json({
                      success: false,
                      message: `activitySpecificFields[${i}]: options[${j}].diamonds must be a number or null`,
                    });
                  }
                }
                // Validate diamonds: optional, can be null, undefined, or a number
                if (option.diamonds !== undefined && option.diamonds !== null) {
                  if (typeof option.diamonds !== 'number' || isNaN(option.diamonds)) {
                    await connection.rollback();
                    return res.status(400).json({
                      success: false,
                      message: `activitySpecificFields[${i}]: options[${j}].diamonds must be a number or null`,
                    });
                  }
                }
              } else {
                await connection.rollback();
                return res.status(400).json({
                  success: false,
                  message: `activitySpecificFields[${i}]: options[${j}] must be a string or object`,
                });
              }
            }
          }
        }

        activitySpecificFieldsJson = JSON.stringify(parsedFields);
      }
      updates.push("activitySpecificFields = ?");
      values.push(activitySpecificFieldsJson);
    }

    if (isActive !== undefined) {
      updates.push("isActive = ?");
      values.push(isActive ? 1 : 0);
    }

    if (displayOrder !== undefined) {
      updates.push("displayOrder = ?");
      values.push(parseInt(displayOrder) || 0);
    }

    if (updates.length === 0) {
      return res.status(400).json({
        success: false,
        message: "No fields to update",
      });
    }

    // Always update updatedAt with IST time
    const istDateTimeString = formatISTDateTimeForSQL();
    updates.push("updatedAt = ?");
    values.push(istDateTimeString);
    values.push(id);

    await connection.execute(
      `UPDATE activityTypes SET ${updates.join(", ")} WHERE id = ?`,
      values
    );

    await connection.commit();

    // Fetch updated activity type
    const [updatedRows] = await connection.execute(
      "SELECT * FROM activityTypes WHERE id = ?",
      [id]
    );

    // Parse activitySpecificFields for response
    const updatedType = updatedRows[0];
    if (updatedType.activitySpecificFields) {
      try {
        updatedType.activitySpecificFields = JSON.parse(updatedType.activitySpecificFields);
      } catch (e) {
        // Keep as string if parsing fails
      }
    }

    res.status(200).json({
      success: true,
      message: "Activity type updated successfully",
      data: updatedType,
    });
  } catch (error) {
    if (connection) await connection.rollback();
    console.error("Error updating activity type:", error);
    res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  } finally {
    if (connection) connection.release();
  }
};

export const getActivityTypeById = async (req, res) => {
  const connection = await db.getConnection();

  try {
    const { id } = req.params;

    const [activityTypeRows] = await connection.execute(
      "SELECT * FROM activityTypes WHERE id = ?",
      [id]
    );

    if (activityTypeRows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Activity type not found",
      });
    }

    // Parse activitySpecificFields for response
    const activityType = activityTypeRows[0];
    if (activityType.activitySpecificFields) {
      try {
        activityType.activitySpecificFields = JSON.parse(activityType.activitySpecificFields);
      } catch (e) {
        // Keep as string if parsing fails
      }
    }

    res.status(200).json({
      success: true,
      data: activityType,
    });
  } catch (error) {
    console.error("Error fetching activity type:", error);
    res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  } finally {
    if (connection) connection.release();
  }
};

export const getAllActivityTypes = async (req, res) => {
  const connection = await db.getConnection();

  try {
    const { isActive, search } = req.query;

    let query = "SELECT * FROM activityTypes WHERE 1=1";
    const params = [];

    if (isActive !== undefined) {
      query += " AND isActive = ?";
      params.push(isActive === "true" ? 1 : 0);
    }

    if (search) {
      query += " AND (typeName LIKE ? OR folderName LIKE ?)";
      params.push(`%${search}%`, `%${search}%`);
    }

    query += " ORDER BY displayOrder ASC, typeName ASC";

    const [activityTypes] = await connection.execute(query, params);

    // Parse activitySpecificFields for each activity type
    activityTypes.forEach(activityType => {
      if (activityType.activitySpecificFields) {
        try {
          activityType.activitySpecificFields = JSON.parse(activityType.activitySpecificFields);
        } catch (e) {
          // Keep as string if parsing fails
        }
      }
    });

    res.status(200).json({
      success: true,
      data: {
        activityTypes,
        total: activityTypes.length,
      },
    });
  } catch (error) {
    console.error("Error fetching activity types:", error);
    res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  } finally {
    if (connection) connection.release();
  }
};

export const deleteActivityType = async (req, res) => {
  const connection = await db.getConnection();

  try {
    const { id } = req.params;

    // Check if activity type exists
    const [activityTypeRows] = await connection.execute(
      "SELECT * FROM activityTypes WHERE id = ?",
      [id]
    );

    if (activityTypeRows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Activity type not found",
      });
    }

    // Check if there are any uploads using this type
    const [uploadRows] = await connection.execute(
      "SELECT COUNT(*) as count FROM uploads WHERE type = ?",
      [activityTypeRows[0].typeName]
    );

    if (uploadRows[0].count > 0) {
      return res.status(400).json({
        success: false,
        message: `Cannot delete activity type. There are ${uploadRows[0].count} upload(s) using this type.`,
      });
    }

    await connection.beginTransaction();

    await connection.execute("DELETE FROM activityTypes WHERE id = ?", [id]);

    await connection.commit();

    res.status(200).json({
      success: true,
      message: "Activity type deleted successfully",
    });
  } catch (error) {
    if (connection) await connection.rollback();
    console.error("Error deleting activity type:", error);
    res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  } finally {
    if (connection) connection.release();
  }
};

export const giveDiceRollsToRole = async (req, res) => {
  const connection = await db.getConnection();

  try {
    const { adminId, userType, diceRolls, hearts, reason } = req.body;

    // ------------------ BASIC VALIDATION ------------------
    if (!adminId) {
      return res.status(400).json({
        success: false,
        message: "Admin ID is required",
      });
    }

    const normalizedUserType = (userType || "flm").toLowerCase();
    if (!["flm", "mr", "slm", "tlm"].includes(normalizedUserType)) {
      return res.status(400).json({
        success: false,
        message: "User type must be 'flm', 'mr', 'slm', or 'tlm'",
      });
    }

    const diceRollsInt =
      diceRolls !== undefined && diceRolls !== null
        ? parseInt(diceRolls, 10)
        : null;

    const heartsInt =
      hearts !== undefined && hearts !== null
        ? parseInt(hearts, 10)
        : null;

    // At least one must be provided
    if (
      (diceRollsInt === null || isNaN(diceRollsInt) || diceRollsInt <= 0) &&
      (heartsInt === null || isNaN(heartsInt) || heartsInt <= 0)
    ) {
      return res.status(400).json({
        success: false,
        message: "Provide at least one of diceRolls or hearts (must be > 0)",
      });
    }

    // ------------------ VERIFY ADMIN ------------------
    const [adminRows] = await connection.execute(
      "SELECT adminId FROM admins WHERE adminId = ?",
      [adminId]
    );

    if (adminRows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Admin not found",
      });
    }

    // ------------------ ROLE MAPPING ------------------
    let recipientTable;
    let userIdField;
    let diceRollBalanceField = "currentDiceRollBalance";
    let heartBalanceField = "currentHeartBalance";

    if (normalizedUserType === "flm") {
      recipientTable = "flms";
      userIdField = "flmId";
    } else if (normalizedUserType === "mr") {
      recipientTable = "mrs";
      userIdField = "mrId";
    } else if (normalizedUserType === "slm") {
      recipientTable = "slms";
      userIdField = "slmId";
    } else if (normalizedUserType === "tlm") {
      recipientTable = "tlms";
      userIdField = "tlmId";
    }

    await connection.beginTransaction();

    // ------------------ FETCH ACTIVE USERS ------------------
    const [playerRows] = await connection.execute(
      `SELECT ${userIdField} AS userId FROM ${recipientTable} WHERE status = 'Active'`
    );

    if (playerRows.length === 0) {
      await connection.rollback();
      return res.status(404).json({
        success: false,
        message: `No active ${normalizedUserType.toUpperCase()} players found`,
      });
    }

    const istDateTimeString = formatISTDateTimeForSQL();
    const updatedPlayers = [];
    const failedPlayers = [];

    // ------------------ UPDATE LOOP ------------------
    for (const player of playerRows) {
      try {
        const [currentRows] = await connection.execute(
          `SELECT 
             ${diceRollBalanceField} AS diceBalance,
             ${heartBalanceField} AS heartBalance
           FROM ${recipientTable}
           WHERE ${userIdField} = ?`,
          [player.userId]
        );

        const currentDice = currentRows[0]?.diceBalance || 0;
        const currentHearts = currentRows[0]?.heartBalance || 0;

        let updateFields = [];
        let updateValues = [];

        if (diceRollsInt && diceRollsInt > 0) {
          updateFields.push(
            `${diceRollBalanceField} = ${diceRollBalanceField} + ?`
          );
          updateValues.push(diceRollsInt);
        }

        if (heartsInt && heartsInt > 0) {
          updateFields.push(
            `${heartBalanceField} = ${heartBalanceField} + ?`
          );
          updateValues.push(heartsInt);
        }

        updateValues.push(istDateTimeString, player.userId);

        await connection.execute(
          `UPDATE ${recipientTable}
           SET ${updateFields.join(", ")}, updatedAt = ?
           WHERE ${userIdField} = ?`,
          updateValues
        );

        // -------- LOG DICE ROLLS (IF ANY) --------
        if (diceRollsInt && diceRollsInt > 0) {
          await connection.execute(
            `INSERT INTO adminDiceRolls (
              id, adminId, userId, userType,
              diceRolls, previousBalance, newBalance,
              reason, mode, createdAt, updatedAt
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              crypto.randomUUID(),
              adminId,
              player.userId,
              normalizedUserType,
              diceRollsInt,
              currentDice,
              currentDice + diceRollsInt,
              reason || null,
              "role",
              istDateTimeString,
              istDateTimeString,
            ]
          );
        }

        updatedPlayers.push({
          userId: player.userId,
          previousDiceRollBalance: currentDice,
          newDiceRollBalance:
            diceRollsInt ? currentDice + diceRollsInt : currentDice,
          previousHeartBalance: currentHearts,
          newHeartBalance:
            heartsInt ? currentHearts + heartsInt : currentHearts,
        });
      } catch (err) {
        failedPlayers.push({
          userId: player.userId,
          error: err.message,
        });
      }
    }

    await connection.commit();

    res.status(200).json({
      success: true,
      message: "Rewards added successfully",
      data: {
        adminId,
        userType: normalizedUserType,
        diceRollsGiven: diceRollsInt || 0,
        heartsGiven: heartsInt || 0,
        totalPlayers: playerRows.length,
        updatedPlayers: updatedPlayers.length,
        failedPlayers: failedPlayers.length,
        players: updatedPlayers,
        failures: failedPlayers.length ? failedPlayers : undefined,
        reason: reason || null,
        createdAt: istDateTimeString,
      },
    });
  } catch (error) {
    if (connection) await connection.rollback();
    console.error("Error giving rewards to role:", error);
    res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  } finally {
    if (connection) connection.release();
  }
};


export const giveDiceRollsToPlayers = async (req, res) => {
  const connection = await db.getConnection();

  try {
    const { adminId, diceRolls, hearts, players, reason } = req.body;

    // ------------------ BASIC VALIDATION ------------------
    if (!adminId) {
      return res.status(400).json({
        success: false,
        message: "Admin ID is required",
      });
    }

    if (!players || !Array.isArray(players) || players.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Players array is required and must not be empty",
      });
    }

    const globalDice =
      diceRolls !== undefined && diceRolls !== null
        ? parseInt(diceRolls, 10)
        : null;

    const globalHearts =
      hearts !== undefined && hearts !== null
        ? parseInt(hearts, 10)
        : null;

    if (
      (globalDice === null || isNaN(globalDice) || globalDice <= 0) &&
      (globalHearts === null || isNaN(globalHearts) || globalHearts <= 0)
    ) {
      return res.status(400).json({
        success: false,
        message: "Provide at least one of diceRolls or hearts (global or per player)",
      });
    }

    // ------------------ VERIFY ADMIN ------------------
    const [adminRows] = await connection.execute(
      "SELECT adminId FROM admins WHERE adminId = ?",
      [adminId]
    );

    if (adminRows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Admin not found",
      });
    }

    await connection.beginTransaction();

    const istDateTimeString = formatISTDateTimeForSQL();
    const updatedPlayers = [];
    const failedPlayers = [];

    // ------------------ PROCESS PLAYERS ------------------
    for (const player of players) {
      try {
        if (!player.userId) {
          failedPlayers.push({ player, error: "userId is required" });
          continue;
        }

        const diceInt =
          globalDice ??
          (player.diceRolls !== undefined
            ? parseInt(player.diceRolls, 10)
            : null);

        const heartsInt =
          globalHearts ??
          (player.hearts !== undefined
            ? parseInt(player.hearts, 10)
            : null);

        if (
          (diceInt === null || isNaN(diceInt) || diceInt <= 0) &&
          (heartsInt === null || isNaN(heartsInt) || heartsInt <= 0)
        ) {
          failedPlayers.push({
            userId: player.userId,
            error: "Each player must receive diceRolls or hearts",
          });
          continue;
        }

        const normalizedUserType = (player.userType || "flm").toLowerCase();
        if (!["flm", "mr"].includes(normalizedUserType)) {
          failedPlayers.push({
            userId: player.userId,
            error: "Only FLM and MR are supported",
          });
          continue;
        }

        // ------------------ ROLE MAPPING ------------------
        const recipientTable = normalizedUserType === "flm" ? "flms" : "mrs";
        const userIdField = normalizedUserType === "flm" ? "flmId" : "mrId";

        // ------------------ FETCH CURRENT BALANCES ------------------
        const [rows] = await connection.execute(
          `SELECT 
             currentDiceRollBalance AS diceBalance,
             currentHeartBalance AS heartBalance
           FROM ${recipientTable}
           WHERE ${userIdField} = ?`,
          [player.userId]
        );

        if (rows.length === 0) {
          failedPlayers.push({
            userId: player.userId,
            error: `${normalizedUserType.toUpperCase()} not found`,
          });
          continue;
        }

        const currentDice = rows[0].diceBalance || 0;
        const currentHearts = rows[0].heartBalance || 0;

        let updateFields = [];
        let updateValues = [];

        if (diceInt && diceInt > 0) {
          updateFields.push(
            `currentDiceRollBalance = currentDiceRollBalance + ?`
          );
          updateValues.push(diceInt);
        }

        if (heartsInt && heartsInt > 0) {
          updateFields.push(
            `currentHeartBalance = currentHeartBalance + ?`
          );
          updateValues.push(heartsInt);
        }

        updateValues.push(istDateTimeString, player.userId);

        await connection.execute(
          `UPDATE ${recipientTable}
           SET ${updateFields.join(", ")}, updatedAt = ?
           WHERE ${userIdField} = ?`,
          updateValues
        );

        // ------------------ LOG DICE (OPTIONAL) ------------------
        if (diceInt && diceInt > 0) {
          await connection.execute(
            `INSERT INTO adminDiceRolls (
              id, adminId, userId, userType,
              diceRolls, previousBalance, newBalance,
              reason, mode, createdAt, updatedAt
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              crypto.randomUUID(),
              adminId,
              player.userId,
              normalizedUserType,
              diceInt,
              currentDice,
              currentDice + diceInt,
              reason || null,
              "player",
              istDateTimeString,
              istDateTimeString,
            ]
          );
        }

        updatedPlayers.push({
          userId: player.userId,
          userType: normalizedUserType,
          previousDiceRollBalance: currentDice,
          newDiceRollBalance:
            diceInt ? currentDice + diceInt : currentDice,
          previousHeartBalance: currentHearts,
          newHeartBalance:
            heartsInt ? currentHearts + heartsInt : currentHearts,
        });
      } catch (err) {
        failedPlayers.push({
          userId: player.userId || "unknown",
          error: err.message,
        });
      }
    }

    await connection.commit();

    res.status(200).json({
      success: true,
      message: "Rewards given successfully",
      data: {
        adminId,
        totalPlayers: players.length,
        updatedPlayers: updatedPlayers.length,
        failedPlayers: failedPlayers.length,
        players: updatedPlayers,
        failures: failedPlayers.length ? failedPlayers : undefined,
        reason: reason || null,
        createdAt: istDateTimeString,
      },
    });
  } catch (error) {
    if (connection) await connection.rollback();
    console.error("Error giving rewards to players:", error);
    res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  } finally {
    if (connection) connection.release();
  }
};


//03-01
export const getAllUploads = async (req, res) => {
  const connection = await db.getConnection();

  try {
    const {
      adminId,
      search,
      type,
      status,
      mrId,
      mrName,
      hq,
      region,
      zone,
      teamName,
      drName,
      speciality,
      mobNo,
      scCode,
      brandName,
      campName,
      dateFrom,
      dateTo,
      limit = 1000,
      offset = 0
    } = req.query;

    // 🔐 Step 1 — Validate admin
    if (!adminId) {
      return res.status(400).json({
        success: false,
        message: "adminId is required",
      });
    }

    const [adminRows] = await connection.execute(
      "SELECT adminId FROM admins WHERE adminId = ? LIMIT 1",
      [adminId]
    );

    if (adminRows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Admin does not exist",
      });
    }

    // Helper function to get first value if array, or value itself
    const getValue = (val) => {
      if (Array.isArray(val)) {
        return val[0]; // Use first value if array
      }
      return val;
    };

    // --- Step 2 — Build main uploads query ---
    let query = `
      SELECT
        u.id,
        u.type,
        u.mrId,
        m.mrName AS mrName,
        m.hq,
        m.region,
        m.zone,
        m.teamName,
        u.uploadImage,
        u.dateOfUpload,
        u.timeOfUpload,
        u.status,
        u.reason,
        u.approverId,
        u.approverRole,
        u.attempts,
        u.reviewDate,
        u.points,
        u.diceRollBalance,
        u.diceValue,
        u.isCalculated,
        u.activitySpecificDetails,
        u.drName,
        u.speciality,
        u.mobNo,
        u.scCode,
        JSON_UNQUOTE(JSON_EXTRACT(u.activitySpecificDetails, '$.brandName')) AS brandName,
        JSON_UNQUOTE(JSON_EXTRACT(u.activitySpecificDetails, '$.campName')) AS campName
      FROM uploads u
      LEFT JOIN mrs m ON u.mrId = m.mrId
      WHERE 1=1
    `;

    const params = [];

    // Global search
    const searchValue = getValue(search);
    if (searchValue && searchValue !== "" && searchValue !== null && searchValue !== undefined) {
      query += `
        AND (
          u.mrId LIKE ? OR 
          m.mrName LIKE ? OR 
          m.hq LIKE ? OR 
          m.region LIKE ? OR 
          m.zone LIKE ?
        )
      `;
      const searchPattern = `%${String(searchValue)}%`;
      params.push(searchPattern, searchPattern, searchPattern, searchPattern, searchPattern);
    }

    // Column filters
    const filters = {
      "u.mrId": getValue(mrId),
      "m.mrName": getValue(mrName),
      "m.hq": getValue(hq),
      "m.region": getValue(region),
      "m.zone": getValue(zone),
      "m.teamName": getValue(teamName),
      "u.drName": getValue(drName),
      "u.speciality": getValue(speciality),
      "u.mobNo": getValue(mobNo),
      "u.scCode": getValue(scCode),
      "u.type": getValue(type),
      "u.status": getValue(status)
    };

    for (const [column, value] of Object.entries(filters)) {
      if (value && value !== "" && value !== null && value !== undefined) {
        query += ` AND ${column} = ?`;
        params.push(String(value));
      }
    }

    // JSON filters (safe)
    const brandNameValue = getValue(brandName);
    if (brandNameValue && brandNameValue !== "" && brandNameValue !== null && brandNameValue !== undefined) {
      query += ` AND JSON_UNQUOTE(JSON_EXTRACT(u.activitySpecificDetails, '$.brandName')) = ?`;
      params.push(String(brandNameValue));
    }

    const campNameValue = getValue(campName);
    if (campNameValue && campNameValue !== "" && campNameValue !== null && campNameValue !== undefined) {
      query += ` AND JSON_UNQUOTE(JSON_EXTRACT(u.activitySpecificDetails, '$.campName')) = ?`;
      params.push(String(campNameValue));
    }

    // Date filters
    const dateFromValue = getValue(dateFrom);
    if (dateFromValue && dateFromValue !== "" && dateFromValue !== null && dateFromValue !== undefined) {
      query += ` AND DATE(u.dateOfUpload) >= ?`;
      params.push(String(dateFromValue));
    }

    const dateToValue = getValue(dateTo);
    if (dateToValue && dateToValue !== "" && dateToValue !== null && dateToValue !== undefined) {
      query += ` AND DATE(u.dateOfUpload) <= ?`;
      params.push(String(dateToValue));
    }

    // Pagination
    const limitInt = Math.max(1, Math.min(parseInt(getValue(limit)) || 1000, 10000));
    const offsetInt = Math.max(0, parseInt(getValue(offset)) || 0);

    query += ` ORDER BY u.dateOfUpload DESC LIMIT ${limitInt} OFFSET ${offsetInt}`;

    const [uploads] = await connection.execute(query, params);

    // --- Step 3 — Count Query ---
    let countQuery = `
      SELECT COUNT(*) AS total
      FROM uploads u
      LEFT JOIN mrs m ON u.mrId = m.mrId
      WHERE 1=1
    `;

    const countParams = [];

    // Global search
    if (searchValue && searchValue !== "" && searchValue !== null && searchValue !== undefined) {
      countQuery += `
        AND (
          u.mrId LIKE ? OR 
          m.mrName LIKE ? OR 
          m.hq LIKE ? OR 
          m.region LIKE ? OR 
          m.zone LIKE ?
        )
      `;
      const searchPattern = `%${String(searchValue)}%`;
      countParams.push(searchPattern, searchPattern, searchPattern, searchPattern, searchPattern);
    }

    // Column filters
    for (const [column, value] of Object.entries(filters)) {
      if (value && value !== "" && value !== null && value !== undefined) {
        countQuery += ` AND ${column} = ?`;
        countParams.push(String(value));
      }
    }

    // JSON filters
    if (brandNameValue && brandNameValue !== "" && brandNameValue !== null && brandNameValue !== undefined) {
      countQuery += ` AND JSON_UNQUOTE(JSON_EXTRACT(u.activitySpecificDetails, '$.brandName')) = ?`;
      countParams.push(String(brandNameValue));
    }

    if (campNameValue && campNameValue !== "" && campNameValue !== null && campNameValue !== undefined) {
      countQuery += ` AND JSON_UNQUOTE(JSON_EXTRACT(u.activitySpecificDetails, '$.campName')) = ?`;
      countParams.push(String(campNameValue));
    }

    // Date filters
    if (dateFromValue && dateFromValue !== "" && dateFromValue !== null && dateFromValue !== undefined) {
      countQuery += ` AND DATE(u.dateOfUpload) >= ?`;
      countParams.push(String(dateFromValue));
    }

    if (dateToValue && dateToValue !== "" && dateToValue !== null && dateToValue !== undefined) {
      countQuery += ` AND DATE(u.dateOfUpload) <= ?`;
      countParams.push(String(dateToValue));
    }

    const [countRows] = await connection.execute(countQuery, countParams);

    res.status(200).json({
      success: true,
      data: {
        uploads,
        total: countRows[0]?.total || 0,
        limit: limitInt,
        offset: offsetInt,
      },
    });
  } catch (error) {
    console.error("Error fetching uploads:", error);
    res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  } finally {
    if (connection) connection.release();
  }
};

export const getAllPlayers = async (req, res) => {
  const connection = await db.getConnection();
  try{
    const {adminId} = req.query;

    const [adminRows] = await connection.execute(
      "SELECT adminId FROM admins WHERE adminId = ?",
      [adminId]
    );
    
    if (adminRows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Admin does not exist",
      });
    }


    const [tlms] = await connection.execute(
      `
      SELECT * from tlms
      `
    )

    const [slms] = await connection.execute(
      `
      SELECT * from slms
      `
    )


    const [flms] = await connection.execute(
      `
      SELECT * from flms
      `
    )

    const [mrs] = await connection.execute(
      `
      SELECT * from mrs
      `
    )

 
    res.status(200).json({
      success:true,
      data:{
        mrs,
        flms,
        slms,
        tlms
      }
    })
  }catch(error){
 console.error("Error fetching players:", error);
    res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  } finally {
    if (connection) connection.release();
  }
}

export const getAllGames = async (req, res) => {
  const connection = await db.getConnection();
  try {
    const { adminId } = req.query;
   
    const [admins] = await connection.execute(
      `SELECT * FROM admins WHERE adminId=?`,
      [adminId]
    );
 
    if (admins.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Admin does not exist",
      });
    }
 
    // Query with JOINs to get team names for all players
    const [allGames] = await connection.execute(`
  SELECT
    b.*,

    -- Player team names
    f1.teamName AS player1TeamName,
    f2.teamName AS player2TeamName,
    f3.teamName AS player3TeamName,
    f4.teamName AS player4TeamName,

    -- Winner team names
    wf1.teamName AS winner1TeamName,
    wf2.teamName AS winner2TeamName,
    wf3.teamName AS winner3TeamName,
    wf4.teamName AS winner4TeamName

  FROM boards b

  -- Players
  LEFT JOIN flms f1 ON b.player1 = f1.flmId
  LEFT JOIN flms f2 ON b.player2 = f2.flmId
  LEFT JOIN flms f3 ON b.player3 = f3.flmId
  LEFT JOIN flms f4 ON b.player4 = f4.flmId

  -- Winners
  LEFT JOIN flms wf1 ON b.winner1 = wf1.flmId
  LEFT JOIN flms wf2 ON b.winner2 = wf2.flmId
  LEFT JOIN flms wf3 ON b.winner3 = wf3.flmId
  LEFT JOIN flms wf4 ON b.loser = wf4.flmId

  ORDER BY b.startTime ASC
`);

 
    res.status(200).json({
      success: "true",
      data: {
        allGames
      }
    });
 
  } catch (error) {
    console.error("error fetching games:", error);
    res.status(500).json({
      success: "false",
      message: "Internal server error",
      error: error.message,
    });
  } finally {
    if (connection) connection.release();
  }
};

//03-01
export const downloadUploadImageAdmin = async (req, res) => {
  const connection = await db.getConnection();

  try {
    const { uploadId } = req.params;
    let adminId = req.query.adminId;

    // If adminId not in query, try to extract from JWT token
    if (!adminId) {
      try {
        const authHeader = req.headers.authorization;
        if (authHeader && authHeader.startsWith("Bearer ")) {
          const token = authHeader.substring(7);
          const decoded = jwt.verify(token, process.env.JWT_SECRET || "supersecretkey");
          if (decoded.role === "Admin") {
            adminId = decoded.id;
          }
        }
      } catch (tokenError) {
        console.error("Token verification error:", tokenError);
      }
    }

    // Validate admin if adminId is provided
    if (adminId) {
      const [admin] = await connection.execute(
        "SELECT adminId FROM admins WHERE adminId = ? LIMIT 1",
        [adminId]
      );
      if (admin.length === 0) {
        return res.status(404).json({ success: false, message: "Admin not found" });
      }
    }

    // Fetch upload
    const [rows] = await connection.execute(
      "SELECT uploadImage, type FROM uploads WHERE id = ? LIMIT 1",
      [uploadId]
    );

    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: "Upload not found" });
    }

    const { uploadImage, type } = rows[0];
    if (!uploadImage) {
      return res.status(404).json({ success: false, message: "No file available" });
    }

    // Handle different formats of uploadImage
    let imagePaths = [];
    
    // Check if uploadImage is already an array
    if (Array.isArray(uploadImage)) {
      imagePaths = uploadImage;
    }
    // Check if it's a JSON string
    else if (typeof uploadImage === 'string') {
      try {
        // Try to parse as JSON
        const parsed = JSON.parse(uploadImage);
        if (Array.isArray(parsed)) {
          imagePaths = parsed;
        } else {
          // Single string path
          imagePaths = [uploadImage];
        }
      } catch (e) {
        // Not JSON, treat as single string path
        imagePaths = [uploadImage];
      }
    }
    // Fallback: convert to array
    else {
      imagePaths = [String(uploadImage)];
    }

    // Filter out empty/null values
    imagePaths = imagePaths.filter(path => path && path.trim());

    if (imagePaths.length === 0) {
      return res.status(404).json({ success: false, message: "No valid file paths found" });
    }

    // If single image, download directly
    if (imagePaths.length === 1) {
      const imagePath = imagePaths[0];
      const normalizedPath = imagePath.startsWith("/") ? imagePath.slice(1) : imagePath;
      const absolutePath = path.join(__dirname, "..", "..", normalizedPath);

      if (!fs.existsSync(absolutePath)) {
        return res.status(404).json({ success: false, message: "File not found" });
      }

      const ext = path.extname(absolutePath);
      const fileName = `${type}_${uploadId}${ext}`;

      return res.download(absolutePath, fileName);
    }

    // Multiple images - create ZIP
    const archive = archiver('zip', { zlib: { level: 9 } });

    // Handle archive errors
    archive.on('error', (err) => {
      console.error('Archive error:', err);
      if (!res.headersSent) {
        res.status(500).json({ success: false, message: "Failed to create ZIP archive" });
      }
    });

    // Set response headers for ZIP download before piping
    const zipFileName = `${type || 'upload'}_${uploadId}_images.zip`;
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="${zipFileName}"`);
    
    archive.pipe(res);

    let fileCount = 0;
    for (let i = 0; i < imagePaths.length; i++) {
      const imagePath = imagePaths[i];
      const normalizedPath = imagePath.startsWith("/") ? imagePath.slice(1) : imagePath;
      const absolutePath = path.join(__dirname, "..", "..", normalizedPath);

      if (fs.existsSync(absolutePath)) {
        try {
          const ext = path.extname(absolutePath) || path.extname(imagePath) || '.jpg';
          const fileName = `image_${i + 1}${ext}`;
          archive.file(absolutePath, { name: fileName });
          fileCount++;
        } catch (fileError) {
          console.error(`Error adding file ${imagePath} to archive:`, fileError);
        }
      } else {
        console.warn(`File not found: ${absolutePath}`);
      }
    }

    if (fileCount === 0) {
      archive.abort();
      if (!res.headersSent) {
        return res.status(404).json({ success: false, message: "No files found" });
      }
      return;
    }

    await archive.finalize();
  } catch (error) {
    console.error("Admin download error:", error);
    res.status(500).json({ success: false, message: "Server error" });
  } finally {
    if (connection) connection.release();
  }
};

//03-01
export const getDashboardStats = async (req, res) => {
  const connection = await db.getConnection();
  try {
    const { adminId, type } = req.query;
 
    // Verify admin exists
    const [admins] = await connection.execute(
      `SELECT * FROM admins WHERE adminId=?`,
      [adminId]
    );
 
    if (admins.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Admin does not exist",
      });
    }
 
    // Build WHERE clause based on type
    let whereClauses = ['u.status = "approved"'];
    let queryParams = [];
 
    if (type && type !== "all") {
      whereClauses.push("u.type = ?");
      queryParams.push(type);
    }
 
    const whereSql = whereClauses.length
      ? "WHERE " + whereClauses.join(" AND ")
      : "";
 
    // 1. Get highest scoring team
    // const [highestTeam] = await connection.execute(
    //   `
    //   SELECT
    //     m.teamName,
    //     SUM(u.points) as totalPoints,
    //     COUNT(u.id) as totalUploads
    //   FROM uploads u
    //   INNER JOIN mrs m ON u.mrId = m.mrId
    //   ${whereSql}
    //   GROUP BY m.teamName
    //   ORDER BY totalPoints DESC
    //   LIMIT 1
    // `,
    //   queryParams
    // );

    const [highestTeam] = await connection.execute(
      `
      SELECT
        m.teamName,
        SUM(u.points) as totalPoints,
        COUNT(u.id) as totalUploads
      FROM uploads u
      INNER JOIN mrs m ON u.mrId = m.mrId
      ${whereSql}
      GROUP BY m.teamName
      ORDER BY totalPoints DESC
      LIMIT 1
    `,
      queryParams
    );
 
//     // 2. Get lowest scoring team
//     const [lowestTeam] = await connection.execute(
//       `
//   SELECT
//     m.teamName,
//     COALESCE(SUM(u.points),0) as totalPoints,
//     COUNT(u.id) as totalUploads
//   FROM uploads u
//   INNER JOIN mrs m ON u.mrId = m.mrId
//   ${whereSql}
//   GROUP BY m.teamName
//   ORDER BY totalPoints ASC
//   LIMIT 1
// `,
//       queryParams
//     );

    const [lowestTeam] = await connection.execute(
      `
  SELECT
  m.teamName,
  COALESCE(SUM(u.points), 0) AS totalPoints,
  COUNT(u.id) AS totalUploads
FROM mrs m
LEFT JOIN uploads u 
  ON u.mrId = m.mrId
  AND u.status = 'approved'   -- move filters HERE
  AND u.isCalculated = 1
 
GROUP BY m.teamName
ORDER BY totalPoints ASC
LIMIT 1;

`,
      queryParams
    );
    // 3. Get top MR (player)
    const [topMR] = await connection.execute(
      `
  SELECT
    m.mrId,
    m.mrName,
    m.teamName,
    m.zone,
    m.hq,
    SUM(u.points) as totalPoints,
    COUNT(u.id) as totalUploads
  FROM uploads u
  INNER JOIN mrs m ON u.mrId = m.mrId
  ${whereSql}
  GROUP BY m.mrId, m.mrName, m.teamName, m.zone, m.hq
  ORDER BY totalPoints DESC
  LIMIT 1
`,
      queryParams
    );
 
    // 4. Get lowest MR (player)
    const [lowestMR] = await connection.execute(
      `
  SELECT
    m.mrId,
    m.mrName,
    m.teamName,
    m.zone,
    m.hq,
    SUM(u.points) as totalPoints,
    COUNT(u.id) as totalUploads
  FROM uploads u
  INNER JOIN mrs m ON u.mrId = m.mrId
  ${whereSql}
  GROUP BY m.mrId, m.mrName, m.teamName, m.zone, m.hq
  ORDER BY totalPoints ASC
  LIMIT 1
`,
      queryParams
    );
 
    // 5. Total stats
    const [totalStats] = await connection.execute(
      `
  SELECT
    SUM(u.points) as totalPoints,
    COUNT(u.id) as totalUploads
  FROM uploads u
  ${whereSql}
`,
      queryParams
    );
 
//     // 6. All teams ranking
//     const [allTeamsRanking] = await connection.execute(
//       `
//   SELECT
//     m.teamName,
//     SUM(u.points) as totalPoints,
//     COUNT(u.id) as totalUploads,
//     AVG(u.points) as avgPoints
//   FROM uploads u
//   INNER JOIN mrs m ON u.mrId = m.mrId
//   ${whereSql}
//   GROUP BY m.teamName
//   ORDER BY totalPoints DESC
// `,
//       queryParams
//     );

const [allTeamsRanking] = await connection.execute(
  `
  SELECT
    m.teamName,
    COALESCE(SUM(u.points), 0) AS totalPoints,
    COUNT(u.id) AS totalUploads,
    COALESCE(AVG(u.points), 0) AS avgPoints
  FROM mrs m
  LEFT JOIN uploads u
    ON u.mrId = m.mrId
    ${whereSql ? `AND ${whereSql.replace(/^WHERE\s+/i, "")}` : ""}
  GROUP BY m.teamName
  ORDER BY totalPoints DESC
  `,
  queryParams
);

 
    // 7. All MRs ranking
    const [allMRsRanking] = await connection.execute(
      `
  SELECT
    m.mrId,
    m.mrName,
    m.teamName,
    m.zone,
    m.hq,
    SUM(u.points) as totalPoints,
    COUNT(u.id) as totalUploads,
    AVG(u.points) as avgPoints
  FROM uploads u
  INNER JOIN mrs m ON u.mrId = m.mrId
  ${whereSql}
  GROUP BY m.mrId, m.mrName, m.teamName, m.zone, m.hq
  ORDER BY totalPoints DESC
`,
      queryParams
    );
 
    // 8. Get breakdown by type (if 'all' is selected)
    let typeBreakdown = null;
    if (!type || type === "all") {
      const [breakdown] = await connection.execute(`
        SELECT
          u.type,
          COUNT(u.id) as count,
          SUM(u.points) as totalPoints,
          AVG(u.points) as avgPoints
        FROM uploads u
        WHERE u.status = 'approved'
        GROUP BY u.type
      `);
      typeBreakdown = breakdown;
    }
 
    // 9. Status breakdown – decide if you want only approved or all
    const [statusBreakdown] = await connection.execute(
      `
  SELECT
    u.status,
    COUNT(u.id) as count,
    SUM(u.points) as totalPoints
  FROM uploads u
  ${whereSql}   -- or build a separate clause if you want all statuses
  GROUP BY u.status
`,
      queryParams
    );
 
// 10. Get prescriptions count per brand (approved + optional type)
const [brandWiseCounts] = await connection.execute(
  `
  SELECT
    JSON_UNQUOTE(JSON_EXTRACT(u.activitySpecificDetails, '$.brandId')) AS brandId,
    JSON_UNQUOTE(JSON_EXTRACT(u.activitySpecificDetails, '$.brandName')) AS brandName,
    COUNT(u.id) AS totalPrescriptions
  FROM uploads u
  ${whereSql}
  GROUP BY brandId, brandName
  ORDER BY totalPrescriptions DESC
  `,
  queryParams
);

    // 11. Get top 10 players overall based on points
    const [top10Players] = await connection.execute(
      `
      SELECT
        m.mrId,
        m.mrName,
        m.teamName,
        m.zone,
        m.hq,
        SUM(u.points) as totalPoints,
        COUNT(u.id) as totalUploads,
        AVG(u.points) as avgPoints
      FROM uploads u
      INNER JOIN mrs m ON u.mrId = m.mrId
      ${whereSql}
      GROUP BY m.mrId, m.mrName, m.teamName, m.zone, m.hq
      ORDER BY totalPoints DESC
      LIMIT 10
    `,
      queryParams
    );
 
    // Prepare response
    const dashboardData = {
      filterType: type || "all",
      summary: {
        totalPoints: totalStats[0]?.totalPoints || 0,
        totalUploads: totalStats[0]?.totalUploads || 0,
      },
      teams: {
        highest: highestTeam[0] || null,
        lowest: lowestTeam[0] || null,
        ranking: allTeamsRanking,
      },
      mrs: {
        top: topMR[0] || null,
        lowest: lowestMR[0] || null,
        ranking: allMRsRanking,
        top10: top10Players,
      },
      statusBreakdown: statusBreakdown,
      brands: brandWiseCounts,
    };
 
    // Add type breakdown if 'all' is selected
    if (typeBreakdown) {
      dashboardData.typeBreakdown = typeBreakdown;
    }
 
    res.status(200).json({
      success: true,
      data: dashboardData,
    });
  } catch (error) {
    console.error("Error fetching dashboard stats:", error);
    res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  } finally {
    if (connection) connection.release();
  }
};
 




/**
 * Get comprehensive team details by team name
 * Similar to cricket team stats API but adapted for Ludo game metrics
 */
export const getTeamDetailsByTeamName = async (req, res) => {
  const connection = await db.getConnection();

  try {
    const { teamName } = req.params;
    const { startDate, endDate } = req.query; // Optional date filters

    if (!teamName) {
      return res.status(400).json({
        success: false,
        message: "Team name is required",
      });
    }

    const decodedTeamName = decodeURIComponent(teamName.toString().trim().replace(/\+/g, " "));

    // Initialize statistics
    let totalTeamPoints = 0;
    let teamHighestPoints = 0;
    let teamLowestPoints = Infinity;
    let totalMoves = 0;
    let totalKills = 0;
    let totalHomes = 0;
    let totalMovesGained = 0;
    let totalMovesLost = 0;
    let totalUploads = 0;
    let totalApprovedUploads = 0;
    let playerPoints = {}; // Track individual player points
    let topPointsScorer = {}; // Track top points scorer
    let topMovesPlayer = {}; // Track top moves player
    let topKillsPlayer = {}; // Track top kills player

    // Date filter setup
    let dateWhereClause = "";
    let dateParams = [];
    if (startDate && endDate) {
      const parsedStart = parseIsoDate(startDate, false);
      const parsedEnd = parseIsoDate(endDate, true);
      if (parsedStart && parsedEnd) {
        dateWhereClause = "AND p.reviewDate BETWEEN ? AND ?";
        dateParams = [formatDateForSql(parsedStart), formatDateForSql(parsedEnd)];
      }
    }

    // Step 1: Get team members (MRs) and FLM (captain)
    const [teamMembers] = await connection.execute(
      `SELECT 
        m.mrId,
        m.mrName,
        m.zone,
        m.points AS currentPoints,
        m.moves AS currentMoves,
        m.kills AS currentKills,
        m.currentMoveBalance,
        f.flmId,
        f.flmName AS captainName,
        f.teamName
      FROM mrs m
      LEFT JOIN flms f ON m.flmId = f.flmId
      WHERE m.teamName = ? AND m.status = 'Active'`,
      [decodedTeamName]
    );

    if (teamMembers.length === 0) {
      return res.status(404).json({
        success: false,
        message: `Team '${decodedTeamName}' not found or has no active members`,
      });
    }

    const captainInfo = teamMembers.find((m) => m.flmId) || {};
    const zones = [...new Set(teamMembers.map((m) => m.zone).filter(Boolean))];

    // Step 2: Calculate total points from uploads (approved and calculated)
    const uploadsQuery = `
      SELECT 
        p.mrId,
        p.points,
        p.reviewDate,
        p.status,
        m.mrName
      FROM uploads p
      JOIN mrs m ON p.mrId = m.mrId
      WHERE m.teamName = ?
        AND p.status = 'approved'
        AND p.isCalculated = 1
        AND p.type IN ('prescription', 'pob', 'camp')
        ${dateWhereClause}
      ORDER BY p.reviewDate DESC
    `;

    const [uploads] = await connection.execute(uploadsQuery, [
      decodedTeamName,
      ...dateParams,
    ]);

    // Process uploads to calculate statistics
    uploads.forEach((upload) => {
      const points = parseInt(upload.points) || 0;
      totalTeamPoints += points;
      totalUploads++;
      totalApprovedUploads++;

      // Track individual player points
      if (!playerPoints[upload.mrId]) {
        playerPoints[upload.mrId] = {
          mrId: upload.mrId,
          mrName: upload.mrName,
          totalPoints: 0,
          uploadCount: 0,
        };
      }
      playerPoints[upload.mrId].totalPoints += points;
      playerPoints[upload.mrId].uploadCount++;

      // Track top points scorer
      if (!topPointsScorer[upload.mrId]) {
        topPointsScorer[upload.mrId] = 0;
      }
      topPointsScorer[upload.mrId] += points;

      // Track highest and lowest points per upload
      if (points > teamHighestPoints) {
        teamHighestPoints = points;
      }
      if (points < teamLowestPoints) {
        teamLowestPoints = points;
      }
    });

    // Step 3: Calculate game statistics from moveLogs
    let moveLogDateWhereClause = "";
    let moveLogDateParams = [];
    if (startDate && endDate) {
      const parsedStart = parseIsoDate(startDate, false);
      const parsedEnd = parseIsoDate(endDate, true);
      if (parsedStart && parsedEnd) {
        moveLogDateWhereClause = "AND ml.moveTime BETWEEN ? AND ?";
        moveLogDateParams = [
          formatDateForSql(parsedStart),
          formatDateForSql(parsedEnd),
        ];
      }
    }

    const moveLogsQuery = `
      SELECT 
        ml.playerId,
        m.mrName,
        SUM(CASE WHEN ml.actualMoves > 0 THEN ml.actualMoves ELSE 0 END) AS movesGained,
        SUM(CASE WHEN ml.gotCaptured = 1 THEN ml.diceValue ELSE 0 END) AS movesLost,
        SUM(CASE WHEN ml.toPosition = 'finished' THEN 1 ELSE 0 END) AS homes,
        SUM(CASE WHEN ml.actualMoves IS NOT NULL THEN ABS(ml.actualMoves) ELSE 0 END) AS moves,
        SUM(CASE WHEN ml.hasCaptured = 1 THEN 1 ELSE 0 END) AS kills
      FROM moveLogs ml
      JOIN mrs m ON ml.playerId = m.mrId
      WHERE m.teamName = ?
        AND ml.role = 'MR'
        ${moveLogDateWhereClause}
      GROUP BY ml.playerId, m.mrName
    `;

    const [moveLogsStats] = await connection.execute(moveLogsQuery, [
      decodedTeamName,
      ...moveLogDateParams,
    ]);

    // Process move logs statistics
    moveLogsStats.forEach((stat) => {
      const moves = parseInt(stat.moves) || 0;
      const kills = parseInt(stat.kills) || 0;
      const movesGained = parseInt(stat.movesGained) || 0;
      const movesLost = parseInt(stat.movesLost) || 0;
      const homes = parseInt(stat.homes) || 0;

      totalMoves += moves;
      totalKills += kills;
      totalMovesGained += movesGained;
      totalMovesLost += movesLost;
      totalHomes += homes;

      // Track top performers
      if (!topMovesPlayer[stat.playerId]) {
        topMovesPlayer[stat.playerId] = {
          mrId: stat.playerId,
          mrName: stat.mrName,
          moves: 0,
        };
      }
      topMovesPlayer[stat.playerId].moves += moves;

      if (!topKillsPlayer[stat.playerId]) {
        topKillsPlayer[stat.playerId] = {
          mrId: stat.playerId,
          mrName: stat.mrName,
          kills: 0,
        };
      }
      topKillsPlayer[stat.playerId].kills += kills;
    });

    // Step 4: Get current team statistics from mrs table (if no date filter)
    if (!startDate || !endDate) {
      const [currentStats] = await connection.execute(
        `SELECT 
          SUM(points) AS totalPoints,
          SUM(moves) AS totalMoves,
          SUM(kills) AS totalKills,
          COUNT(*) AS memberCount
        FROM mrs
        WHERE teamName = ? AND status = 'Active'`,
        [decodedTeamName]
      );

      if (currentStats[0] && totalTeamPoints === 0) {
        totalTeamPoints = parseInt(currentStats[0].totalPoints) || 0;
      }
      if (currentStats[0] && totalMoves === 0) {
        totalMoves = parseInt(currentStats[0].totalMoves) || 0;
      }
      if (currentStats[0] && totalKills === 0) {
        totalKills = parseInt(currentStats[0].totalKills) || 0;
      }
    }

    // Step 5: Find top performers
    const topPointsScorerArray = Object.entries(topPointsScorer)
      .map(([mrId, points]) => {
        const member = teamMembers.find((m) => m.mrId === mrId);
        return {
          mrId,
          mrName: member?.mrName || "Unknown",
          totalPoints: points,
        };
      })
      .sort((a, b) => b.totalPoints - a.totalPoints)
      .slice(0, 1);

    const topMovesPlayerArray = Object.values(topMovesPlayer)
      .sort((a, b) => b.moves - a.moves)
      .slice(0, 1);

    const topKillsPlayerArray = Object.values(topKillsPlayer)
      .sort((a, b) => b.kills - a.kills)
      .slice(0, 1);

    // Step 6: Calculate averages
    const memberCount = teamMembers.length;
    const avgPointsPerMember =
      memberCount > 0 ? Math.round((totalTeamPoints / memberCount) * 100) / 100 : 0;
    const avgMovesPerMember =
      memberCount > 0 ? Math.round((totalMoves / memberCount) * 100) / 100 : 0;
    const avgKillsPerMember =
      memberCount > 0 ? Math.round((totalKills / memberCount) * 100) / 100 : 0;

    // Handle lowest points (if no uploads found, set to 0)
    if (teamLowestPoints === Infinity) {
      teamLowestPoints = 0;
    }

    // Step 7: Get team performance summary
    const playerStatsSummary = Object.values(playerPoints)
      .map((player) => ({
        mrId: player.mrId,
        mrName: player.mrName,
        totalPoints: player.totalPoints,
        uploadCount: player.uploadCount,
        avgPointsPerUpload:
          player.uploadCount > 0
            ? Math.round((player.totalPoints / player.uploadCount) * 100) / 100
            : 0,
      }))
      .sort((a, b) => b.totalPoints - a.totalPoints);

    return res.status(200).json({
      success: true,
      teamName: decodedTeamName,
      captain: {
        flmId: captainInfo.flmId || null,
        captainName: captainInfo.captainName || null,
      },
      zones: zones,
      totalMembers: memberCount,
      // Points Statistics
      totalTeamPoints: totalTeamPoints,
      teamHighestPoints: teamHighestPoints,
      teamLowestPoints: teamLowestPoints,
      avgPointsPerMember: avgPointsPerMember,
      totalUploads: totalUploads,
      totalApprovedUploads: totalApprovedUploads,
      // Game Statistics
      totalMoves: totalMoves,
      totalKills: totalKills,
      totalHomes: totalHomes,
      totalMovesGained: totalMovesGained,
      totalMovesLost: totalMovesLost,
      avgMovesPerMember: avgMovesPerMember,
      avgKillsPerMember: avgKillsPerMember,
      // Top Performers
      topPointsScorer:
        topPointsScorerArray.length > 0 ? topPointsScorerArray[0] : null,
      topMovesPlayer:
        topMovesPlayerArray.length > 0 ? topMovesPlayerArray[0] : null,
      topKillsPlayer:
        topKillsPlayerArray.length > 0 ? topKillsPlayerArray[0] : null,
      // Player Statistics
      playerStats: playerStatsSummary,
      // Date Filter Info
      dateFilter: startDate && endDate ? { startDate, endDate } : null,
    });
  } catch (error) {
    console.error("Error in getTeamDetailsByTeamName:", error);
    return res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  } finally {
    if (connection) connection.release();
  }
};

/**
 * Get points table by team name
 * Returns all team members (MRs) sorted by points in descending order
 * Similar to cricket points table API but adapted for Ludo game metrics
 */
export const getPointsTableByTeamName = async (req, res) => {
  const connection = await db.getConnection();

  try {
    const { teamName } = req.params;
    const { startDate, endDate } = req.query; // Optional date filters

    if (!teamName) {
      return res.status(400).json({
        success: false,
        message: "Team name is required",
      });
    }

    const decodedTeamName = decodeURIComponent(teamName.toString().trim().replace(/\+/g, " "));

    // Date filter setup for uploads
    let dateWhereClause = "";
    let dateParams = [];
    if (startDate && endDate) {
      const parsedStart = parseIsoDate(startDate, false);
      const parsedEnd = parseIsoDate(endDate, true);
      if (parsedStart && parsedEnd) {
        dateWhereClause = "AND p.reviewDate BETWEEN ? AND ?";
        dateParams = [formatDateForSql(parsedStart), formatDateForSql(parsedEnd)];
      }
    }

    // Build query to get MRs with their points and game statistics
    let pointsQuery = "";
    let queryParams = [];

    if (startDate && endDate && dateParams.length > 0) {
      // If date filter is provided, calculate points from uploads in that date range
      pointsQuery = `
        SELECT 
          m.mrId,
          m.mrName,
          m.teamName,
          m.zone,
          m.status,
          COALESCE(SUM(p.points), 0) AS totalPoints,
          COUNT(p.id) AS totalUploads,
          COALESCE(SUM(CASE WHEN p.status = 'approved' AND p.isCalculated = 1 THEN p.points ELSE 0 END), 0) AS approvedPoints,
          COUNT(CASE WHEN p.status = 'approved' AND p.isCalculated = 1 THEN 1 END) AS approvedUploads
        FROM mrs m
        LEFT JOIN uploads p ON m.mrId = p.mrId 
          AND p.status = 'approved' 
          AND p.isCalculated = 1
          AND p.type IN ('prescription', 'pob', 'camp')
          ${dateWhereClause}
        WHERE m.teamName = ? AND m.status = 'Active'
        GROUP BY m.mrId, m.mrName, m.teamName, m.zone, m.status
        ORDER BY totalPoints DESC, m.mrName ASC
      `;
      queryParams = [decodedTeamName, ...dateParams];
    } else {
      // If no date filter, use current points from mrs table
      pointsQuery = `
        SELECT 
          m.mrId,
          m.mrName,
          m.teamName,
          m.zone,
          m.status,
          COALESCE(m.points, 0) AS totalPoints,
          (
            SELECT COUNT(*) 
            FROM uploads p 
            WHERE p.mrId = m.mrId 
              AND p.status = 'approved' 
              AND p.isCalculated = 1
              AND p.type IN ('prescription', 'pob', 'camp')
          ) AS totalUploads,
          COALESCE(m.points, 0) AS approvedPoints,
          (
            SELECT COUNT(*) 
            FROM uploads p 
            WHERE p.mrId = m.mrId 
              AND p.status = 'approved' 
              AND p.isCalculated = 1
              AND p.type IN ('prescription', 'pob', 'camp')
          ) AS approvedUploads
        FROM mrs m
        WHERE m.teamName = ? AND m.status = 'Active'
        ORDER BY totalPoints DESC, m.mrName ASC
      `;
      queryParams = [decodedTeamName];
    }

    const [teamMembers] = await connection.execute(pointsQuery, queryParams);

    if (teamMembers.length === 0) {
      return res.status(404).json({
        success: false,
        message: `No active members found for team '${decodedTeamName}'`,
      });
    }

    // Get game statistics (moves, kills, homes) for each member
    let moveLogDateWhereClause = "";
    let moveLogDateParams = [];
    if (startDate && endDate) {
      const parsedStart = parseIsoDate(startDate, false);
      const parsedEnd = parseIsoDate(endDate, true);
      if (parsedStart && parsedEnd) {
        moveLogDateWhereClause = "AND ml.moveTime BETWEEN ? AND ?";
        moveLogDateParams = [
          formatDateForSql(parsedStart),
          formatDateForSql(parsedEnd),
        ];
      }
    }

    const mrIds = teamMembers.map((m) => m.mrId);
    const placeholders = mrIds.map(() => "?").join(",");

    const gameStatsQuery = `
      SELECT 
        ml.playerId,
        SUM(CASE WHEN ml.actualMoves > 0 THEN ml.actualMoves ELSE 0 END) AS movesGained,
        SUM(CASE WHEN ml.gotCaptured = 1 THEN ml.diceValue ELSE 0 END) AS movesLost,
        SUM(CASE WHEN ml.toPosition = 'finished' THEN 1 ELSE 0 END) AS homes,
        SUM(CASE WHEN ml.actualMoves IS NOT NULL THEN ABS(ml.actualMoves) ELSE 0 END) AS moves,
        SUM(CASE WHEN ml.hasCaptured = 1 THEN 1 ELSE 0 END) AS kills
      FROM moveLogs ml
      WHERE ml.playerId IN (${placeholders})
        AND ml.role = 'MR'
        ${moveLogDateWhereClause}
      GROUP BY ml.playerId
    `;

    const [gameStats] = await connection.execute(gameStatsQuery, [
      ...mrIds,
      ...moveLogDateParams,
    ]);

    // Create a map of game stats by playerId
    const gameStatsMap = new Map();
    gameStats.forEach((stat) => {
      gameStatsMap.set(stat.playerId, {
        moves: parseInt(stat.moves) || 0,
        kills: parseInt(stat.kills) || 0,
        homes: parseInt(stat.homes) || 0,
        movesGained: parseInt(stat.movesGained) || 0,
        movesLost: parseInt(stat.movesLost) || 0,
      });
    });

    // Combine team members with their game statistics
    const pointsTable = teamMembers.map((member, index) => {
      const gameStat = gameStatsMap.get(member.mrId) || {
        moves: 0,
        kills: 0,
        homes: 0,
        movesGained: 0,
        movesLost: 0,
      };

      return {
        rank: index + 1,
        mrId: member.mrId,
        mrName: member.mrName || "Unassigned",
        teamName: member.teamName,
        zone: member.zone || null,
        totalPoints: parseInt(member.totalPoints) || 0,
        totalUploads: parseInt(member.totalUploads) || 0,
        approvedPoints: parseInt(member.approvedPoints) || 0,
        approvedUploads: parseInt(member.approvedUploads) || 0,
        // Game statistics
        moves: gameStat.moves,
        kills: gameStat.kills,
        homes: gameStat.homes,
        movesGained: gameStat.movesGained,
        movesLost: gameStat.movesLost,
      };
    });

    return res.status(200).json({
      success: true,
      teamName: decodedTeamName,
      totalMembers: pointsTable.length,
      dateFilter: startDate && endDate ? { startDate, endDate } : null,
      data: pointsTable,
    });
  } catch (error) {
    console.error("Error in getPointsTableByTeamName:", error);
    return res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  } finally {
    if (connection) connection.release();
  }
};

/**
 * Get team statistics by team name
 * Similar to dashboardStats API but filtered by team name
 * Returns: games played (count of finished boards), total points, top point scorer, best scorer (highest avgPoints showing totalPoints), best average, players' scores, and MRs
 * Used by TeamWise Stats page
 */
export const 
getTeamStatsByTeamName = async (req, res) => {
  const connection = await db.getConnection();
  try {
    const { teamName } = req.params;
    const { type } = req.query; // Optional type filter (prescription, pob, camp, or all)

    if (!teamName) {
      return res.status(400).json({
        success: false,
        message: "Team name is required",
      });
    }

    const decodedTeamName = decodeURIComponent(teamName.toString().trim().replace(/\+/g, " "));

    // Build filters for uploads (used in JOIN conditions)
    let uploadJoinConditions = ['u.status = "approved"', 'u.isCalculated = 1'];
    let uploadQueryParams = [];

    if (type && type !== "all") {
      uploadJoinConditions.push("u.type = ?");
      uploadQueryParams.push(type);
    }

    const uploadJoinSql = uploadJoinConditions.length
      ? "AND " + uploadJoinConditions.join(" AND ")
      : "";

    // Build WHERE clause for MR filters (used in WHERE clause)
    const mrWhereSql = "WHERE m.teamName = ?";
    const mrQueryParams = [decodedTeamName];

    // Combined WHERE clause for queries using INNER JOIN (backward compatibility)
    let whereClauses = ['u.status = "approved"', 'u.isCalculated = 1', 'm.teamName = ?'];
    let queryParams = [decodedTeamName];
    if (type && type !== "all") {
      whereClauses.push("u.type = ?");
      queryParams.push(type);
    }
    const whereSql = whereClauses.length
      ? "WHERE " + whereClauses.join(" AND ")
      : "";

    // 1. Get total games played (count of finished boards where team participated)
    const [gamesPlayedResult] = await connection.execute(
      `
      SELECT COUNT(DISTINCT b.id) as gamesPlayed
      FROM boards b
      WHERE b.status = 'finished'
        AND (
          EXISTS (SELECT 1 FROM flms f WHERE f.flmId = b.player1 AND f.teamName = ?)
          OR EXISTS (SELECT 1 FROM flms f WHERE f.flmId = b.player2 AND f.teamName = ?)
          OR EXISTS (SELECT 1 FROM flms f WHERE f.flmId = b.player3 AND f.teamName = ? AND b.player3 IS NOT NULL)
          OR EXISTS (SELECT 1 FROM flms f WHERE f.flmId = b.player4 AND f.teamName = ? AND b.player4 IS NOT NULL)
        )
      `,
      [decodedTeamName, decodedTeamName, decodedTeamName, decodedTeamName]
    );

    // 2. Get total points from uploads
    const [totalStats] = await connection.execute(
      `
      SELECT
        SUM(u.points) as totalPoints
      FROM uploads u
      INNER JOIN mrs m ON u.mrId = m.mrId
      ${whereSql}
      `,
      queryParams
    );

    // 3. Get top point scorer (highest MR in the team)
    const [topPointScorer] = await connection.execute(
      `
      SELECT
        m.mrId,
        m.mrName,
        m.teamName,
        m.zone,
        m.hq,
        SUM(u.points) as totalPoints,
        COUNT(u.id) as totalUploads
      FROM uploads u
      INNER JOIN mrs m ON u.mrId = m.mrId
      ${whereSql}
      GROUP BY m.mrId, m.mrName, m.teamName, m.zone, m.hq
      ORDER BY totalPoints DESC
      LIMIT 1
      `,
      queryParams
    );

    // 4. Get best scorer (MR with highest avgPoints, but we'll show totalPoints) - similar to dashboardStats
    const [bestScorer] = await connection.execute(
      `
      SELECT
        m.mrId,
        m.mrName,
        m.teamName,
        m.zone,
        m.hq,
        SUM(u.points) as totalPoints,
        COUNT(u.id) as totalUploads,
        AVG(u.points) as avgPoints
      FROM uploads u
      INNER JOIN mrs m ON u.mrId = m.mrId
      ${whereSql}
      GROUP BY m.mrId, m.mrName, m.teamName, m.zone, m.hq
      ORDER BY avgPoints DESC
      LIMIT 1
      `,
      queryParams
    );

    // 5. Get best average (MR with highest avgPoints) - same as bestScorer but for clarity
    const [bestAverage] = await connection.execute(
      `
      SELECT
        m.mrId,
        m.mrName,
        m.teamName,
        m.zone,
        m.hq,
        SUM(u.points) as totalPoints,
        COUNT(u.id) as totalUploads,
        AVG(u.points) as avgPoints
      FROM uploads u
      INNER JOIN mrs m ON u.mrId = m.mrId
      ${whereSql}
      GROUP BY m.mrId, m.mrName, m.teamName, m.zone, m.hq
      ORDER BY avgPoints DESC
      LIMIT 1
      `,
      queryParams
    );

    // 6. Get all players' scores (all MRs in the team with their scores)
    const [playersScores] = await connection.execute(
      `
      SELECT
        m.mrId,
        m.mrName,
        m.teamName,
        m.zone,
        m.hq,
        COALESCE(SUM(u.points), 0) AS totalPoints,
        COALESCE(COUNT(u.id), 0) AS totalUploads,
        COALESCE(AVG(u.points), 0) AS avgPoints
      FROM mrs m
      LEFT JOIN uploads u
        ON u.mrId = m.mrId
        ${uploadJoinSql}
      ${mrWhereSql}
      GROUP BY
        m.mrId,
        m.mrName,
        m.teamName,
        m.zone,
        m.hq
      ORDER BY totalPoints DESC
      `,
      [...uploadQueryParams, ...mrQueryParams]
    );

    // 7. Get all MRs in the team (even if they have no uploads)
    const [teamMRs] = await connection.execute(
      `
      SELECT
        m.mrId,
        m.mrName,
        m.teamName,
        m.zone,
        m.hq,
        m.points AS currentPoints,
        m.moves AS currentMoves,
        m.kills AS currentKills,
        f.flmId,
        f.flmName AS captainName
      FROM mrs m
      LEFT JOIN flms f ON m.flmId = f.flmId
      WHERE m.teamName = ? AND m.status = 'Active'
      ORDER BY m.mrName ASC
      `,
      [decodedTeamName]
    );

    // 8. Get position counts (1st, 2nd, 3rd, 4th place finishes)
    // Position 1 (winner1)
    const [position1Count] = await connection.execute(
      `
      SELECT COUNT(*) as count
      FROM boards b
      INNER JOIN flms f ON b.winner1 = f.flmId
      WHERE b.status = 'finished'
        AND b.winner1 IS NOT NULL
        AND f.teamName = ?
      `,
      [decodedTeamName]
    );

    // Position 2 (winner2)
    const [position2Count] = await connection.execute(
      `
      SELECT COUNT(*) as count
      FROM boards b
      INNER JOIN flms f ON b.winner2 = f.flmId
      WHERE b.status = 'finished'
        AND b.winner2 IS NOT NULL
        AND f.teamName = ?
      `,
      [decodedTeamName]
    );

    // Position 3 (winner3)
    const [position3Count] = await connection.execute(
      `
      SELECT COUNT(*) as count
      FROM boards b
      INNER JOIN flms f ON b.winner3 = f.flmId
      WHERE b.status = 'finished'
        AND b.winner3 IS NOT NULL
        AND f.teamName = ?
      `,
      [decodedTeamName]
    );

    // Position 4 (loser)
    const [position4Count] = await connection.execute(
      `
      SELECT COUNT(*) as count
      FROM boards b
      INNER JOIN flms f ON b.loser = f.flmId
      WHERE b.status = 'finished'
        AND b.loser IS NOT NULL
        AND f.teamName = ?
      `,
      [decodedTeamName]
    );

    // 9. Get best moves (highest total moves in a single game)
    const [bestMovesResult] = await connection.execute(
      `
      SELECT 
        teamPlayers.boardId,
        SUM(CASE WHEN ml.actualMoves > 0 THEN ml.actualMoves ELSE 0 END) as totalMoves
      FROM (
        SELECT DISTINCT b.id as boardId, f.flmId
        FROM boards b
        INNER JOIN flms f ON (
          f.flmId = b.player1 OR 
          f.flmId = b.player2 OR 
          (f.flmId = b.player3 AND b.player3 IS NOT NULL) OR 
          (f.flmId = b.player4 AND b.player4 IS NOT NULL)
        )
        WHERE b.status = 'finished'
          AND f.teamName = ?
      ) teamPlayers
      INNER JOIN mrs m ON m.flmId = teamPlayers.flmId
      LEFT JOIN moveLogs ml ON ml.boardId = teamPlayers.boardId AND ml.playerId = m.mrId
      GROUP BY teamPlayers.boardId
      ORDER BY totalMoves DESC
      LIMIT 1
      `,
      [decodedTeamName]
    );

    // 10. Get lowest moves (lowest total moves in a single game)
    const [lowestMovesResult] = await connection.execute(
      `
      SELECT 
        teamPlayers.boardId,
        SUM(CASE WHEN ml.actualMoves > 0 THEN ml.actualMoves ELSE 0 END) as totalMoves
      FROM (
        SELECT DISTINCT b.id as boardId, f.flmId
        FROM boards b
        INNER JOIN flms f ON (
          f.flmId = b.player1 OR 
          f.flmId = b.player2 OR 
          (f.flmId = b.player3 AND b.player3 IS NOT NULL) OR 
          (f.flmId = b.player4 AND b.player4 IS NOT NULL)
        )
        WHERE b.status = 'finished'
          AND f.teamName = ?
      ) teamPlayers
      INNER JOIN mrs m ON m.flmId = teamPlayers.flmId
      LEFT JOIN moveLogs ml ON ml.boardId = teamPlayers.boardId AND ml.playerId = m.mrId
      GROUP BY teamPlayers.boardId
      HAVING totalMoves > 0
      ORDER BY totalMoves ASC
      LIMIT 1
      `,
      [decodedTeamName]
    );

    // Format players scores for frontend (matching TeamWise Stats page format)
    const formattedPlayersScores = playersScores.map((player, index) => ({
      Rk: index + 1,
      USERNAME: player.mrName,
      mrId: player.mrId,
      TotalScore: parseInt(player.totalPoints) || 0,
      TotalMatches: parseInt(player.totalUploads) || 0,
      AVG: parseFloat(player.avgPoints) || 0,
      teamName: player.teamName,
      zone: player.zone,
      hq: player.hq,
    }));

    // Prepare response
    const teamStatsData = {
      teamName: decodedTeamName,
      filterType: type || "all",
      summary: {
        gamesPlayed: gamesPlayedResult[0]?.gamesPlayed || 0,
        totalPoints: totalStats[0]?.totalPoints || 0,
        TotalMatchesByTeam: gamesPlayedResult[0]?.gamesPlayed || 0, // For backward compatibility
      },
      positionCounts: {
        position1: parseInt(position1Count[0]?.count) || 0,
        position2: parseInt(position2Count[0]?.count) || 0,
        position3: parseInt(position3Count[0]?.count) || 0,
        position4: parseInt(position4Count[0]?.count) || 0,
      },
      highestMoves: bestMovesResult[0] ? parseInt(bestMovesResult[0].totalMoves) || 0 : 0,
      lowestMoves: lowestMovesResult[0] ? parseInt(lowestMovesResult[0].totalMoves) || 0 : 0,
      topPointScorer: topPointScorer[0] && parseInt(topPointScorer[0].totalPoints) > 0 ? {
        mrId: topPointScorer[0].mrId,
        mrName: topPointScorer[0].mrName,
        teamName: topPointScorer[0].teamName,
        totalPoints: parseInt(topPointScorer[0].totalPoints) || 0,
        totalUploads: parseInt(topPointScorer[0].totalUploads) || 0,
      } : null,
      bestScorer: bestScorer[0] && parseInt(bestScorer[0].totalPoints) > 0 ? {
        mrId: bestScorer[0].mrId,
        mrName: bestScorer[0].mrName,
        teamName: bestScorer[0].teamName,
        totalPoints: parseInt(bestScorer[0].totalPoints) || 0, // Show totalPoints (like dashboard)
        avgPoints: parseFloat(bestScorer[0].avgPoints) || 0,
        totalUploads: parseInt(bestScorer[0].totalUploads) || 0,
      } : null,
      bestAverage: bestAverage[0] && parseInt(bestAverage[0].totalPoints) > 0 ? {
        mrId: bestAverage[0].mrId,
        mrName: bestAverage[0].mrName,
        teamName: bestAverage[0].teamName,
        avgPoints: parseFloat(bestAverage[0].avgPoints) || 0,
        totalPoints: parseInt(bestAverage[0].totalPoints) || 0,
        totalUploads: parseInt(bestAverage[0].totalUploads) || 0,
      } : null,
      playersScores: formattedPlayersScores,
      mrs: teamMRs || [],
    };

    res.status(200).json({
      success: true,
      data: teamStatsData,
    });
  } catch (error) {
    console.error("Error fetching team stats by team name:", error);
    res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  } finally {
    if (connection) connection.release();
  }
};

/**
 * Get all distinct team names from the database
 * Returns list of all unique team names from flms table
 */
export const getAllTeamNames = async (req, res) => {
  const connection = await db.getConnection();
  try {
    // Get distinct team names from flms table
    const [teams] = await connection.execute(
      `SELECT DISTINCT teamName 
       FROM flms 
       WHERE teamName IS NOT NULL AND teamName != ''
       ORDER BY teamName ASC`
    );

    const teamNames = teams.map((team) => team.teamName);

    res.status(200).json({
      success: true,
      data: {
        allTeam: teamNames,
      },
    });
  } catch (error) {
    console.error("Error fetching team names:", error);
    res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  } finally {
    if (connection) connection.release();
  }
};
