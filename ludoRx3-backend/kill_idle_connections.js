/**
 * Script to kill idle MySQL connections
 * Run this with: node kill_idle_connections.js
 */

import mysql from "mysql2/promise";
import dotenv from "dotenv";

dotenv.config();

async function killIdleConnections() {
  let connection = null;
  
  try {
    // Connect to MySQL
    connection = await mysql.createConnection({
      host: process.env.DB_HOST,
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
      database: process.env.DB_NAME,
    });

    console.log("Connected to MySQL. Checking for idle connections...");

    // Get all idle connections for the ludo database that have been sleeping > 5 minutes
    const [rows] = await connection.execute(
      `SELECT Id, User, Host, db, Command, Time, State 
       FROM information_schema.processlist
       WHERE db = 'ludo' 
         AND Command = 'Sleep' 
         AND Time > 300
         AND User = ?
       ORDER BY Time DESC`,
      [process.env.DB_USER]
    );

    console.log(`Found ${rows.length} idle connections to kill:`);
    
    if (rows.length === 0) {
      console.log("No idle connections found. All good!");
      return;
    }

    // Kill each idle connection
    let killed = 0;
    for (const row of rows) {
      try {
        await connection.execute(`KILL ?`, [row.Id]);
        console.log(`✓ Killed connection ${row.Id} (idle for ${row.Time}s)`);
        killed++;
      } catch (err) {
        console.error(`✗ Failed to kill connection ${row.Id}:`, err.message);
      }
    }

    console.log(`\nSuccessfully killed ${killed} idle connections.`);

    // Check for active transactions
    const [trx] = await connection.execute(
      `SELECT * FROM information_schema.innodb_trx`
    );
    
    if (trx.length > 0) {
      console.log(`\n⚠️  Warning: Found ${trx.length} active transaction(s):`);
      trx.forEach(t => {
        console.log(`  - Transaction ID: ${t.trx_id}, MySQL Thread ID: ${t.trx_mysql_thread_id}`);
      });
    } else {
      console.log("\n✓ No active transactions found.");
    }

    // Check for lock waits
    const [locks] = await connection.execute(
      `SELECT * FROM information_schema.innodb_lock_waits`
    );
    
    if (locks.length > 0) {
      console.log(`\n⚠️  Warning: Found ${locks.length} lock wait(s):`);
      locks.forEach(l => {
        console.log(`  - Requesting: ${l.requesting_trx_id}, Blocking: ${l.blocking_trx_id}`);
      });
    } else {
      console.log("\n✓ No lock waits found.");
    }

  } catch (error) {
    console.error("Error:", error);
  } finally {
    if (connection) {
      await connection.end();
      console.log("\nConnection closed.");
    }
  }
}

killIdleConnections();

