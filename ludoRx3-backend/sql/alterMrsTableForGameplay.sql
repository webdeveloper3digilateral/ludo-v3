-- =====================================================
-- ALTER mrs TABLE TO ADD GAMEPLAY TRACKING COLUMNS
-- Run this script to add dice roll and move tracking for MRs
-- =====================================================

-- Add diceRolled column (all-time count of dice rolled by this MR)
ALTER TABLE mrs 
ADD COLUMN IF NOT EXISTS diceRolled INT DEFAULT 0 
COMMENT 'All-time count of dice rolled by this MR';

-- Rename diceRollBalance to currentDiceRollBalance for consistency with flms table
-- First check if diceRollBalance exists and currentDiceRollBalance doesn't
-- If diceRollBalance exists, rename it. Otherwise, add currentDiceRollBalance.

-- Option 1: If diceRollBalance exists, rename it
-- ALTER TABLE mrs CHANGE COLUMN diceRollBalance currentDiceRollBalance INT DEFAULT 0;

-- Option 2: If you want to keep both or add fresh (safer approach)
ALTER TABLE mrs 
ADD COLUMN IF NOT EXISTS currentDiceRollBalance INT DEFAULT 0 
COMMENT 'Current dice roll balance - gets decremented on roll, incremented via hearts/uploads';

-- Add moves column (all-time moves earned)
ALTER TABLE mrs 
ADD COLUMN IF NOT EXISTS moves INT DEFAULT 0 
COMMENT 'All-time total moves earned by this MR';

-- Add currentMoveBalance column (current balance that gets used)
ALTER TABLE mrs 
ADD COLUMN IF NOT EXISTS currentMoveBalance INT DEFAULT 0 
COMMENT 'Current move balance - gets decremented on pawn move';

-- Add kills column (for tracking captures/kills)
ALTER TABLE mrs 
ADD COLUMN IF NOT EXISTS kills INT DEFAULT 0 
COMMENT 'Number of opponent pawns captured/killed by this MR';

-- =====================================================
-- SUMMARY OF NEW COLUMNS:
-- =====================================================
-- diceRolled           - All-time count of dice rolled (never decreases)
-- currentDiceRollBalance - Current available dice rolls (decreases on roll, increases via hearts/uploads)
-- moves                - All-time total moves earned (never decreases)
-- currentMoveBalance   - Current available moves (decreases on move)
-- kills                - Number of opponent pawns killed (never decreases)
-- hearts               - Already exists - heart count
-- =====================================================

-- If you want to copy existing diceRollBalance values to currentDiceRollBalance:
-- UPDATE mrs SET currentDiceRollBalance = diceRollBalance WHERE diceRollBalance > 0;

-- Optional: Drop the old diceRollBalance column after migration
-- ALTER TABLE mrs DROP COLUMN IF EXISTS diceRollBalance;

