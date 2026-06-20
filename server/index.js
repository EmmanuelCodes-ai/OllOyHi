require('dotenv').config({ path: require('path').join(__dirname, '.env') });
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const { v4: uuidv4 } = require('uuid');
const { initDb } = require('./db');
const { syncToAppwrite } = require('./sync');
const { moderateText } = require('./moderation');
const { Client, Databases, Query, Users } = require('node-appwrite');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
    cors: {
        origin: "*",
        methods: ["GET", "POST"],
        allowedHeaders: ["bypass-tunnel-reminder"],
        credentials: true
    },
    transports: ['websocket', 'polling']
});

app.use(cors());
app.use(express.json());

let db;

// Appwrite Setup for Server-Side Fallbacks
const appwriteClient = new Client()
    .setEndpoint(process.env.APPWRITE_ENDPOINT || 'https://cloud.appwrite.io/v1')
    .setProject(process.env.APPWRITE_PROJECT_ID)
    .setKey(process.env.APPWRITE_API_KEY);

const appwriteDatabases = new Databases(appwriteClient);
const appwriteUsers = new Users(appwriteClient);
const APPWRITE_DATABASE_ID = process.env.APPWRITE_DATABASE_ID || 'main';
const PROFILES_COLLECTION_ID = 'profiles'; // Collection ID for profile documents

const lastAppwriteUpdate = new Map(); // Track last time Appwrite was updated per user

// Socket.io Real-time Logic
io.on('connection', (socket) => {
    console.log('User connected:', socket.id);

    socket.on('join', async (data) => {
        const { userId, profile } = data;
        socket.userId = userId; // Store for disconnect handling
        socket.join(userId);
        console.log(`User ${userId} joined their channel (Socket: ${socket.id})`);

        // Upsert user info for Leaderboard and Search
        const now = new Date().toISOString();
        if (db && profile) {
            await db.run(`
                INSERT INTO users (id, username, email, full_name, avatar_url, xp, last_seen_at, is_online, deletion_scheduled_at, status)
                VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
                ON CONFLICT(id) DO UPDATE SET
                    username = excluded.username,
                    email = excluded.email,
                    full_name = excluded.full_name,
                    avatar_url = excluded.avatar_url,
                    xp = excluded.xp,
                    last_seen_at = excluded.last_seen_at,
                    is_online = 1,
                    deletion_scheduled_at = excluded.deletion_scheduled_at,
                    status = excluded.status
            `, [
                userId,
                profile.username,
                profile.email || null,
                profile.full_name,
                profile.avatar_url,
                profile.xp || 0,
                now,
                profile.deletion_scheduled_at || null,
                profile.status || 'active'
            ]);
        } else if (db) {
            await db.run('UPDATE users SET is_online = 1, last_seen_at = ? WHERE id = ?',
                [now, userId]
            );
        }

        // Broadcast status change
        io.emit('user_status_change', {
            userId,
            is_online: true,
            last_seen_at: now
        });
    });

    socket.on('heartbeat', async (data) => {
        const { user_id } = data;
        const now = new Date();
        const nowIso = now.toISOString();

        if (db) {
            await db.run('UPDATE users SET last_seen_at = ?, is_online = 1 WHERE id = ?',
                [nowIso, user_id]
            );
        }

        // Periodically sync to Appwrite (Throttle to once every 5 minutes)
        const lastSync = lastAppwriteUpdate.get(user_id);
        if (!lastSync || (now - lastSync) > 5 * 60 * 1000) {
            try {
                await appwriteDatabases.updateDocument(
                    APPWRITE_DATABASE_ID,
                    PROFILES_COLLECTION_ID,
                    user_id,
                    { last_seen_at: nowIso }
                );
                lastAppwriteUpdate.set(user_id, now);
                console.log(`[Presence] Synced user ${user_id} to Appwrite`);
            } catch (err) {
                console.error(`[Presence] Failed to sync user ${user_id} to Appwrite:`, err.message);
            }
        }
    });

    socket.on('send_message', async (data) => {
        const { sender_id, receiver_id, room_id, content, type = 'text', reply_to_id } = data;
        const messageId = uuidv4();
        const createdAt = new Date().toISOString();

        if (db) {
            await db.run(
                'INSERT INTO messages (id, sender_id, receiver_id, room_id, content, type, created_at, reply_to_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
                [messageId, sender_id, receiver_id, room_id, content, type, createdAt, reply_to_id || null]
            );
        }

        // Deliver to receiver and sender (for multi-device sync)
        const payload = {
            id: messageId,
            sender_id,
            receiver_id,
            room_id,
            content,
            type,
            created_at: createdAt,
            reply_to_id
        };

        // Moderate message content
        const mod = moderateText(content);
        if (!mod.allowed && type === 'text') {
            socket.emit('message_error', {
                error: mod.reason,
                room_id: room_id
            });
            return;
        }

        // Update room's last message metadata locally
        if (db && room_id) {
            await db.run(
                'UPDATE rooms SET last_message = ?, last_message_at = ? WHERE id = ?',
                [content, createdAt, room_id]
            );
        }

        if (room_id) {
            io.to(room_id).emit('new_message', payload);
        } else {
            io.to(receiver_id).emit('new_message', payload);
        }

        io.to(sender_id).emit('message_sent', { id: messageId });
    });

    socket.on('join_room', (roomId) => {
        socket.join(roomId);
        console.log(`Socket ${socket.id} joined room ${roomId}`);
    });

    socket.on('typing', (data) => {
        io.to(data.receiver_id).emit('user_typing', { sender_id: data.sender_id });
    });

    socket.on('disconnect', async () => {
        const userId = socket.userId;
        console.log('User disconnected:', socket.id, userId || 'anonymous');
        if (userId && db) {
            const now = new Date().toISOString();
            await db.run('UPDATE users SET is_online = 0, last_seen_at = ? WHERE id = ?', [now, userId]);
            
            // Broadcast status change
            io.emit('user_status_change', {
                userId,
                is_online: false,
                last_seen_at: now
            });
        }
    });
});

// Presence Endpoint - Direct from Local DB
app.get('/api/users/:id/presence', async (req, res) => {
    try {
        const { id } = req.params;
        if (!db) return res.status(503).json({ error: 'Database not initialized' });

        const user = await db.get('SELECT last_seen_at, is_online FROM users WHERE id = ?', [id]);
        if (!user) return res.status(404).json({ error: 'User not found' });

        res.json({
            id,
            last_seen_at: user.last_seen_at,
            is_online: !!user.is_online
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// --- Chat Room APIs ---

// 1. Get user's rooms
app.get('/api/rooms', async (req, res) => {
    try {
        const { userId } = req.query;
        if (!userId) return res.status(400).json({ error: 'userId is required' });
        if (!db) return res.status(503).json({ error: 'Database not initialized' });

        // 1. Fetch Local Rooms
        let localRooms = await db.all(`
            SELECT r.*, 
                   u.id as other_id, u.username, u.full_name, u.avatar_url, u.last_seen_at, u.is_online
            FROM rooms r
            JOIN room_participants rp ON r.id = rp.room_id
            JOIN room_participants rp2 ON r.id = rp2.room_id AND rp2.user_id != rp.user_id
            JOIN users u ON rp2.user_id = u.id
            WHERE rp.user_id = ?
            ORDER BY r.last_message_at DESC
        `, [userId]);

        // 2. Migration Check: If no rooms locally, or occasionally, sync from Appwrite
        // For the sake of this migration, let's always check Appwrite if local list is small or on first load
        try {
            const ROOMS_COLLECTION_ID = 'chat_rooms'; // Verify this ID
            const appwriteRooms = await appwriteDatabases.listDocuments(
                APPWRITE_DATABASE_ID,
                'rooms', // Use the correct collection ID from your Appwrite setup
                [Query.contains('participant_ids', userId)]
            );

            for (const room of appwriteRooms.documents) {
                // Check if this room exists locally
                const exists = await db.get('SELECT id FROM rooms WHERE id = ?', [room.$id]);
                if (!exists) {
                    console.log(`[Migration] Mirroring room ${room.$id} from Appwrite...`);
                    await db.run('INSERT INTO rooms (id, last_message, last_message_at, created_at) VALUES (?, ?, ?, ?)',
                        [room.$id, room.last_message || 'No messages yet', room.last_message_at || room.$updatedAt, room.$createdAt]);
                    
                    for (const uid of room.participant_ids) {
                        // Ensure user exists locally for foreign key
                        const userExists = await db.get('SELECT id FROM users WHERE id = ?', [uid]);
                        if (!userExists) {
                            try {
                                const profile = await appwriteDatabases.getDocument(APPWRITE_DATABASE_ID, PROFILES_COLLECTION_ID, uid);
                                await db.run(`
                                    INSERT INTO users (id, username, full_name, avatar_url, xp)
                                    VALUES (?, ?, ?, ?, ?)
                                `, [uid, profile.username, profile.full_name, profile.avatar_url, profile.xp || 0]);
                            } catch (e) { /* skip */ }
                        }
                        await db.run('INSERT OR IGNORE INTO room_participants (room_id, user_id) VALUES (?, ?)', [room.$id, uid]);
                    }
                }
            }

            // If we added new rooms, re-fetch from local DB
            if (appwriteRooms.documents.length > 0) {
                localRooms = await db.all(`
                    SELECT r.*, 
                           u.id as other_id, u.username, u.full_name, u.avatar_url, u.last_seen_at, u.is_online
                    FROM rooms r
                    JOIN room_participants rp ON r.id = rp.room_id
                    JOIN room_participants rp2 ON r.id = rp2.room_id AND rp2.user_id != rp.user_id
                    JOIN users u ON rp2.user_id = u.id
                    WHERE rp.user_id = ?
                    ORDER BY r.last_message_at DESC
                `, [userId]);
            }
        } catch (appwriteErr) {
            console.error('[Migration] Failed to sync from Appwrite:', appwriteErr.message);
        }

        res.json(localRooms.map(row => ({
            id: row.id,
            last_message: row.last_message,
            last_message_at: row.last_message_at,
            otherParticipant: {
                id: row.other_id,
                username: row.username,
                full_name: row.full_name,
                avatar_url: row.avatar_url,
                last_seen_at: row.last_seen_at,
                is_online: !!row.is_online
            }
        })));
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// 2. Start or get a room
app.post('/api/rooms', async (req, res) => {
    try {
        const { participantIds } = req.body;
        if (!participantIds || participantIds.length !== 2) {
            return res.status(400).json({ error: 'Exactly two participantIds required' });
        }

        if (!db) return res.status(503).json({ error: 'Database not initialized' });

        // Ensure both users exist in the local DB
        for (const uid of participantIds) {
            const localUser = await db.get('SELECT id FROM users WHERE id = ?', [uid]);
            if (!localUser) {
                console.log(`[Chat] User ${uid} missing locally, syncing from Appwrite...`);
                try {
                    const profile = await appwriteDatabases.getDocument(
                        APPWRITE_DATABASE_ID,
                        PROFILES_COLLECTION_ID,
                        uid
                    );
                    if (profile) {
                        await db.run(`
                            INSERT INTO users (id, username, email, full_name, avatar_url, xp, status)
                            VALUES (?, ?, ?, ?, ?, ?, ?)
                        `, [uid, profile.username, profile.email || null, profile.full_name, profile.avatar_url, profile.xp || 0, profile.status || 'active']);
                    }
                } catch (syncErr) {
                    console.error(`[Chat] Failed to sync missing user ${uid}:`, syncErr.message);
                }
            }
        }

        // Check if room exists
        const existingRoom = await db.get(`
            SELECT rp1.room_id 
            FROM room_participants rp1
            JOIN room_participants rp2 ON rp1.room_id = rp2.room_id
            WHERE rp1.user_id = ? AND rp2.user_id = ?
        `, [participantIds[0], participantIds[1]]);

        if (existingRoom) {
            return res.json({ roomId: existingRoom.room_id, isNew: false });
        }

        // Create new room
        const roomId = uuidv4();
        const now = new Date().toISOString();

        await db.run('INSERT INTO rooms (id, last_message_at, created_at) VALUES (?, ?, ?)', 
            [roomId, now, now]);
        
        for (const uid of participantIds) {
            await db.run('INSERT INTO room_participants (room_id, user_id) VALUES (?, ?)', 
                [roomId, uid]);
        }

        res.json({ roomId, isNew: true });
    } catch (error) {
        console.error('[Chat] Room creation failed:', error.message);
        res.status(500).json({ error: error.message });
    }
});

// 3. Get messages for a room
app.get('/api/rooms/:id/messages', async (req, res) => {
    try {
        const { id: roomId } = req.params;
        const { limit = 50, offset = 0 } = req.query;

        if (!db) return res.status(503).json({ error: 'Database not initialized' });

        // 1. Fetch Local Messages
        let messages = await db.all(`
            SELECT * FROM messages 
            WHERE room_id = ? 
            ORDER BY created_at ASC 
            LIMIT ? OFFSET ?
        `, [roomId, limit, offset]);

        // 2. Lazy Migration: If no messages locally, try fetching from Appwrite
        if (messages.length === 0 && offset === 0) {
            console.log(`[Migration] No local messages for room ${roomId}, checking Appwrite...`);
            try {
                const appwriteMessages = await appwriteDatabases.listDocuments(
                    APPWRITE_DATABASE_ID,
                    'messages', // Verify this ID
                    [
                        Query.equal('room_id', roomId),
                        Query.orderDesc('$createdAt'),
                        Query.limit(100)
                    ]
                );

                if (appwriteMessages.documents.length > 0) {
                    // Mirror them locally
                    for (const msg of appwriteMessages.documents) {
                        await db.run(`
                            INSERT OR IGNORE INTO messages (id, sender_id, room_id, content, type, created_at, is_read)
                            VALUES (?, ?, ?, ?, ?, ?, ?)
                        `, [
                            msg.$id, 
                            msg.sender_id, 
                            roomId, 
                            msg.content, 
                            msg.type || 'text', 
                            msg.$createdAt, 
                            msg.is_read ? 1 : 0
                        ]);
                    }

                    // Re-fetch locally
                    messages = await db.all(`
                        SELECT * FROM messages 
                        WHERE room_id = ? 
                        ORDER BY created_at ASC 
                        LIMIT ? OFFSET ?
                    `, [roomId, limit, offset]);
                    
                    console.log(`[Migration] Successfully mirrored ${appwriteMessages.documents.length} messages for room ${roomId}`);
                }
            } catch (err) {
                console.error(`[Migration] Failed to fetch messages for room ${roomId}:`, err.message);
            }
        }

        res.json(messages);
    } catch (error) {
        console.error('[Chat] Failed to fetch messages:', error.message);
        res.status(500).json({ error: error.message });
    }
});

// 4. Mark messages as read
app.post('/api/messages/mark-read', async (req, res) => {
    try {
        const { roomId, userId } = req.body;
        await db.run('UPDATE messages SET is_read = 1 WHERE room_id = ? AND receiver_id = ?', 
            [roomId, userId]);
        res.json({ success: true });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// API Endpoints
app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', server: 'olloyhi-scale-v1' });
});

// Content Moderation Endpoint
app.post('/api/moderate/content', (req, res) => {
    const { text } = req.body;
    const result = moderateText(text);
    res.json(result);
});

// Leaderboard Endpoint - Fast Read with User Exact Rank
app.get('/api/leaderboard', async (req, res) => {
    try {
        const { userId } = req.query;
        // 1. Get Top 100
        const users = await db.all('SELECT id, username, full_name, avatar_url, xp FROM users ORDER BY xp DESC LIMIT 100');

        let userExactRank = null;

        // 2. If a specific user was requested, fetch their actual rank
        if (userId) {
            // First check if they are in the top 100 to save a query
            const idx = users.findIndex(u => u.id === userId);
            if (idx >= 0) {
                userExactRank = idx + 1;
            } else {
                // Not in top 100, calculate exact position
                // We need to know their XP first
                const userRow = await db.get('SELECT xp FROM users WHERE id = ?', [userId]);
                if (userRow) {
                    // Count how many people have STRICTLY MORE XP than them
                    const rankRow = await db.get('SELECT COUNT(*) as rank FROM users WHERE xp > ?', [userRow.xp]);

                    // Tie-breaker: Same XP but joined earlier (lower rowid or id-based string comparison)
                    // For simplicity, just XP + 1 for people with same XP is fine for an exact rank approximation, 
                    // or rankRow.rank + 1 will mean they are tied for that position.
                    userExactRank = (rankRow.rank || 0) + 1;
                }
            }
        }

        res.json({
            top100: users,
            userExactRank: userExactRank
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Resolve username/identifier to email for login
app.get('/api/auth/resolve-identifier', async (req, res) => {
    const { identifier } = req.query;
    console.log(`\n--- [RESOLVE-START] Searching for: "${identifier}" ---`);

    try {
        if (!identifier) return res.status(400).json({ error: 'Identifier required' });

        let cleanId = identifier.trim();
        if (cleanId.startsWith('@')) cleanId = cleanId.substring(1);
        const lowerId = cleanId.toLowerCase();

        // 1. Is it an email?
        if (cleanId.includes('@') && !identifier.trim().startsWith('@')) {
            console.log(`[Resolve] ✅ Detected as email: ${cleanId}`);
            return res.json({ email: lowerId });
        }

        // 2. SQLite Cache Check
        console.log(`[Resolve] 🔍 Stage 1: Checking SQLite cache for username: "${cleanId}"`);
        const cachedUser = await db.get('SELECT id, email FROM users WHERE username = ? COLLATE NOCASE', [cleanId]);
        
        if (cachedUser) {
            if (cachedUser.email) {
                console.log(`[Resolve] ✅ Stage 1 Success: Found in SQLite: ${cachedUser.email}`);
                return res.json({ email: cachedUser.email });
            } else {
                console.log(`[Resolve] ⚠️  Stage 1 Warning: Record found for "${cleanId}" but EMAIL IS NULL in SQLite.`);
            }
        } else {
            console.log(`[Resolve] ℹ️  Stage 1: No record for "${cleanId}" in SQLite cache.`);
        }

        // 3. Appwrite fallback
        console.log(`[Resolve] 🔍 Stage 2: Querying Appwrite Profiles (DB: ${APPWRITE_DATABASE_ID}, Col: ${PROFILES_COLLECTION_ID})...`);
        try {
            const allProfilesRes = await appwriteDatabases.listDocuments(
                APPWRITE_DATABASE_ID,
                PROFILES_COLLECTION_ID,
                [Query.limit(100)]
            );

            console.log(`[Resolve] Stage 2: Received ${allProfilesRes.documents.length} profiles from Appwrite.`);
            const profiles = allProfilesRes.documents;
            
            let matchedProfile = profiles.find(p => (p.username || '').toLowerCase() === lowerId);

            if (!matchedProfile) {
                console.log(`[Resolve] ℹ️  Stage 2: No exact match in Appwrite. Trying loose match...`);
                const looseId = lowerId.replace(/[^a-z0-9]/g, '');
                matchedProfile = profiles.find(p => {
                    const pLoose = (p.username || '').toLowerCase().replace(/[^a-z0-9]/g, '');
                    return pLoose === looseId && looseId.length > 0;
                });
            }

            if (matchedProfile) {
                console.log(`[Resolve] ✅ Stage 2 Success: Found profile @${matchedProfile.username} (ID: ${matchedProfile.$id})`);
                let foundEmail = matchedProfile.email;

                if (!foundEmail) {
                    console.log(`[Resolve] 🔍 Stage 2.5: Profile missing email. Querying Auth API for ID: ${matchedProfile.$id}`);
                    try {
                        const authUser = await appwriteUsers.get(matchedProfile.$id);
                        foundEmail = authUser.email;
                    } catch (authErr) {
                        console.error(`[Resolve] ❌ Stage 2.5 Failed: ${authErr.message}`);
                    }
                }

                if (foundEmail) {
                    console.log(`[Resolve] ✅ Final Resolution: ${foundEmail}`);
                    await db.run('INSERT INTO users (id, username, email) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET email = excluded.email', 
                        [matchedProfile.$id, matchedProfile.username, foundEmail]);
                    return res.json({ email: foundEmail });
                }
            } else {
                console.log(`[Resolve] ❌ Stage 2: No profiles matching "${cleanId}" found in Appwrite.`);
            }

            // Resolution failed — do not log user data in production

        } catch (appwriteError) {
            console.error('[Resolve] ❌ Appwrite API Error:', appwriteError.message);
            return res.status(500).json({ error: 'Appwrite resolution failed', detail: appwriteError.message });
        }

        console.log(`[Resolve] 🛑 Resolution Failed for: "${cleanId}"`);
        res.status(404).json({ 
            error: 'Username not found',
            suggestion: 'Double check the spelling. The username might be different than you remember.',
            searchedFor: cleanId
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// XP Award Endpoint
app.post('/api/xp/award', async (req, res) => {
    const { user_id, amount, reason } = req.body;
    try {
        await db.run('UPDATE users SET xp = xp + ? WHERE id = ?', [amount, user_id]);
        await db.run('INSERT INTO xp_logs (user_id, amount, reason, created_at) VALUES (?, ?, ?, ?)',
            [user_id, amount, reason, new Date().toISOString()]
        );
        res.json({ success: true });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Schedule Deletion
app.post('/api/user/schedule-deletion', async (req, res) => {
    const { user_id } = req.body;
    try {
        const timestamp = new Date().toISOString();
        await db.run('UPDATE users SET deletion_scheduled_at = ?, status = ? WHERE id = ?', [timestamp, 'deactivated', user_id]);
        res.json({ success: true, scheduled_at: timestamp });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Cancel Deletion
app.post('/api/user/cancel-deletion', async (req, res) => {
    const { user_id } = req.body;
    try {
        await db.run('UPDATE users SET deletion_scheduled_at = NULL, status = ? WHERE id = ?', ['active', user_id]);
        res.json({ success: true });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// System Status Diagnostic — protected by DEBUG_SECRET env var
app.get('/api/debug/system', async (req, res) => {
    const secret = process.env.DEBUG_SECRET;
    if (!secret || req.headers['x-debug-secret'] !== secret) {
        return res.status(403).json({ error: 'Forbidden' });
    }
    try {
        const users = await db.all('SELECT COUNT(*) as count FROM users');
        res.json({
            status: 'online',
            db: 'connected',
            local_user_count: users[0].count
        });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

const PORT = process.env.PORT || 3001;

async function start() {
    db = await initDb();

    // Migration: Add columns if they don't exist
    try {
        await db.run('ALTER TABLE users ADD COLUMN deletion_scheduled_at TEXT');
        await db.run('ALTER TABLE users ADD COLUMN status TEXT DEFAULT "active"');
        await db.run('ALTER TABLE users ADD COLUMN email TEXT');
    } catch (e) {
        // Columns probably already exist
    }

    // Run sync every hour (3600000 ms)
    setInterval(syncToAppwrite, 3600000);
    // Initial sync on startup
    syncToAppwrite();

    server.listen(PORT, '0.0.0.0', () => {
        console.log('\n------------------------------------------');
        console.log(`🚀 OllOyHi Backend is ONLINE`);
        console.log(`📡 Local URL: http://localhost:${PORT}`);
        console.log(`🔧 Health Check: http://localhost:${PORT}/api/health`);
        console.log('------------------------------------------\n');
    });
}

start();
