const sqlite3 = require('sqlite3').verbose();
const { open } = require('sqlite');
const path = require('path');

async function initDb() {
    const db = await open({
        filename: path.join(__dirname, 'database.sqlite'),
        driver: sqlite3.Database
    });

    // Users table - mirrors Appwrite profile for quick access
    await db.exec(`
        CREATE TABLE IF NOT EXISTS users (
            id TEXT PRIMARY KEY,
            username TEXT,
            email TEXT,
            full_name TEXT,
            avatar_url TEXT,
            xp INTEGER DEFAULT 0,
            last_seen_at TEXT,
            is_online BOOLEAN DEFAULT 0,
            deletion_scheduled_at TEXT,
            status TEXT DEFAULT 'active'
        )
    `);

    // Rooms table
    await db.exec(`
        CREATE TABLE IF NOT EXISTS rooms (
            id TEXT PRIMARY KEY,
            last_message TEXT,
            last_message_at TEXT,
            created_at TEXT
        )
    `);

    // Room participants junction table
    await db.exec(`
        CREATE TABLE IF NOT EXISTS room_participants (
            room_id TEXT,
            user_id TEXT,
            PRIMARY KEY(room_id, user_id),
            FOREIGN KEY(room_id) REFERENCES rooms(id),
            FOREIGN KEY(user_id) REFERENCES users(id)
        )
    `);

    // Messages table - high speed storage
    await db.exec(`
        CREATE TABLE IF NOT EXISTS messages (
            id TEXT PRIMARY KEY,
            sender_id TEXT,
            receiver_id TEXT,
            room_id TEXT,
            content TEXT,
            type TEXT DEFAULT 'text',
            created_at TEXT,
            is_read BOOLEAN DEFAULT 0,
            reply_to_id TEXT,
            FOREIGN KEY(sender_id) REFERENCES users(id),
            FOREIGN KEY(receiver_id) REFERENCES users(id),
            FOREIGN KEY(room_id) REFERENCES rooms(id)
        )
    `);

    // XP Logs - for auditing/sync
    await db.exec(`
        CREATE TABLE IF NOT EXISTS xp_logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id TEXT,
            amount INTEGER,
            reason TEXT,
            created_at TEXT,
            synced BOOLEAN DEFAULT 0
        )
    `);

    return db;
}

module.exports = { initDb };
