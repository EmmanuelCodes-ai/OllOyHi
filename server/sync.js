const { Client, Databases, Query } = require('node-appwrite');
const { initDb } = require('./db');
require('dotenv').config({ path: require('path').join(__dirname, '.env') });

const client = new Client()
    .setEndpoint(process.env.APPWRITE_ENDPOINT)
    .setProject(process.env.APPWRITE_PROJECT_ID)
    .setKey(process.env.APPWRITE_API_KEY);

const databases = new Databases(client);

async function syncToAppwrite() {
    console.log('🔄 Starting Appwrite Sync Engine...');
    console.log(`📡 Connecting to Project: ${process.env.APPWRITE_PROJECT_ID}`);
    const db = await initDb();

    try {
        // 1. Sync XP Logs
        const unsyncedLogs = await db.all('SELECT * FROM xp_logs WHERE synced = 0');
        console.log(`Found ${unsyncedLogs.length} unsynced XP records.`);

        for (const log of unsyncedLogs) {
            try {
                // Get current profile from Appwrite
                const profile = await databases.getDocument(
                    process.env.APPWRITE_DATABASE_ID,
                    'profiles',
                    log.user_id
                );

                const newXp = (profile.xp || 0) + log.amount;

                // Update Appwrite
                await databases.updateDocument(
                    process.env.APPWRITE_DATABASE_ID,
                    'profiles',
                    log.user_id,
                    { xp: newXp }
                );

                // Mark as synced locally
                await db.run('UPDATE xp_logs SET synced = 1 WHERE id = ?', [log.id]);
                console.log(`✅ Synced XP for user ${log.user_id}`);
            } catch (err) {
                console.error(`❌ Failed to sync XP for user ${log.user_id}:`, err.message);
            }
        }

        // 2. Sync Active Users (Heartbeat) - update profiles with last_seen
        try {
            const activeUsers = await db.all('SELECT id, last_seen_at, deletion_scheduled_at, status FROM users WHERE is_online = 1');
            for (const user of activeUsers) {
                try {
                    await databases.updateDocument(
                        process.env.APPWRITE_DATABASE_ID,
                        'profiles',
                        user.id,
                        {
                            last_seen_at: user.last_seen_at,
                            deletion_scheduled_at: user.deletion_scheduled_at,
                            status: user.status
                        }
                    );
                } catch (err) {
                    console.error(`❌ Failed to sync presence/status for user ${user.id}`);
                }
            }
        } catch (err) {
            console.warn('⚠️ Skipping presence sync (columns might be missing):', err.message);
        }

        // 3. Sync Top Rankings from Appwrite (Ensures Leaderboard Accuracy)
        console.log('🏆 Fetching Top 100 rankings from Appwrite...');
        const top100 = await databases.listDocuments(
            process.env.APPWRITE_DATABASE_ID,
            'profiles',
            [
                Query.orderDesc('xp'),
                Query.limit(100)
            ]
        );

        for (const profile of top100.documents) {
            try {
                await db.run(`
                    INSERT INTO users (id, username, email, full_name, avatar_url, xp, last_seen_at, deletion_scheduled_at, status)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                    ON CONFLICT(id) DO UPDATE SET
                        username = excluded.username,
                        email = excluded.email,
                        full_name = excluded.full_name,
                        avatar_url = excluded.avatar_url,
                        xp = excluded.xp,
                        deletion_scheduled_at = excluded.deletion_scheduled_at,
                        status = excluded.status
                `, [
                    profile.$id,
                    profile.username || 'user' + profile.$id.slice(-4),
                    profile.email || null,
                    profile.full_name || 'Anonymous User',
                    profile.avatar_url || null,
                    profile.xp || 0,
                    profile.last_seen_at || null,
                    profile.deletion_scheduled_at || null,
                    profile.status || 'active'
                ]);
            } catch (err) {
                console.error(`❌ Failed to sync profile for user ${profile.$id || 'unknown'}:`, err.message);
            }
        }
        console.log(`✅ Synced ${top100.documents.length} top profiles.`);

        // 4. Process Pending Deletions
        await processPendingDeletions(db);

        console.log('✨ Sync cycle complete.');
    } catch (error) {
        console.error('🚨 Sync Engine Error:', error);
    }
}

async function processPendingDeletions(db) {
    console.log('🧹 Checking for pending account deletions...');
    const gracePeriodMs = 15 * 24 * 60 * 60 * 1000; // 15 days
    const now = new Date();

    try {
        const pendingUsers = await db.all('SELECT * FROM users WHERE deletion_scheduled_at IS NOT NULL');

        for (const user of pendingUsers) {
            const scheduledAt = new Date(user.deletion_scheduled_at);
            const diffMs = now - scheduledAt;
            const daysScheduled = Math.floor(diffMs / (24 * 60 * 60 * 1000));

            if (diffMs >= gracePeriodMs) {
                console.log(`🗑️ Permanently deleting account for user ${user.id} after grace period.`);
                try {
                    // 1. Delete Appwrite Auth Account (Requires Admin Key which we have)
                    // Note: node-appwrite Users API is needed here
                    const { Users } = require('node-appwrite');
                    const usersAPI = new Users(client);
                    await usersAPI.delete(user.id);

                    // 2. Profile and Posts are usually handled by Appwrite cascade if configured, 
                    // but we'll manually ensure they are gone or just let the sync handle it.
                    // Actually, deleting the user in Appwrite should be enough for Auth.
                    // We should also delete the profile document.
                    await databases.deleteDocument(process.env.APPWRITE_DATABASE_ID, 'profiles', user.id);

                    // 3. Delete from local SQLite
                    await db.run('DELETE FROM users WHERE id = ?', [user.id]);
                    await db.run('DELETE FROM messages WHERE sender_id = ? OR receiver_id = ?', [user.id, user.id]);

                    console.log(`✅ Permanently deleted user ${user.id}`);
                } catch (err) {
                    console.error(`❌ Failed permanent deletion for user ${user.id}:`, err.message);
                }
            } else {
                // Send "We missed you" messages periodically
                // e.g., on day 3, 7, and 12
                if ([3, 7, 12].includes(daysScheduled)) {
                    console.log(`📧 Sending "We missed you" retention message to ${user.id} (Day ${daysScheduled})`);
                    // In a real app, this would trigger an email or push notification
                    // For now, we'll log it as simulated behavior
                }
            }
        }
    } catch (error) {
        console.error('🚨 Deletion Processor Error:', error);
    }
}

// Export for manual trigger or interval
module.exports = { syncToAppwrite, processPendingDeletions };
