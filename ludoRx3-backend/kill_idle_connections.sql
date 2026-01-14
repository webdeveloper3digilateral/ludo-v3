-- Kill idle connections that have been sleeping for more than 300 seconds (5 minutes)
-- This will help free up connection slots

-- First, let's see which connections are idle for too long
SELECT 
    Id, 
    User, 
    Host, 
    db, 
    Command, 
    Time, 
    State, 
    Info
FROM information_schema.processlist
WHERE db = 'ludo' 
  AND Command = 'Sleep' 
  AND Time > 300
ORDER BY Time DESC;

-- Kill the idle connections (uncomment to execute)
-- KILL 6407;
-- KILL 6409;
-- KILL 6435;
-- KILL 6436;
-- KILL 6437;
-- KILL 6438;
-- KILL 6439;
-- KILL 6440;
-- KILL 6442;
-- KILL 6443;
-- KILL 6446;
-- KILL 6447;
-- KILL 6448;
-- KILL 6449;
-- KILL 6450;
-- KILL 6451;
-- KILL 6452;
-- KILL 6453;
-- KILL 6454;
-- KILL 6455;
-- KILL 6457;
-- KILL 6459;
-- KILL 6461;
-- KILL 6465;
-- KILL 6466;
-- KILL 6467;
-- KILL 6468;
-- KILL 6469;
-- KILL 6470;
-- KILL 6471;

-- Check for active transactions and locks
SELECT * FROM information_schema.innodb_trx;
SELECT * FROM information_schema.innodb_lock_waits;

