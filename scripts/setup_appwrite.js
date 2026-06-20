const { Client, Databases, ID, Permission, Role } = require('node-appwrite');
require('dotenv').config();

// Configuration from your .env
const ENDPOINT = 'https://cloud.appwrite.io/v1';
const PROJECT_ID = process.env.EXPO_PUBLIC_APPWRITE_PROJECT_ID;
const API_KEY = process.env.APPWRITE_API_KEY;
const DATABASE_ID = process.env.EXPO_PUBLIC_APPWRITE_DATABASE_ID || 'main';

if (!PROJECT_ID || !API_KEY) {
    console.error('❌ Error: EXPO_PUBLIC_APPWRITE_PROJECT_ID or APPWRITE_API_KEY missing in .env');
    process.exit(1);
}

const client = new Client()
    .setEndpoint(ENDPOINT)
    .setProject(PROJECT_ID)
    .setKey(API_KEY);

const databases = new Databases(client);

// Default permissions for our collections:
// Anyone can READ, but only logged-in USERS can CREATE/UPDATE/DELETE
const DEFAULT_PERMISSIONS = [
    Permission.read(Role.any()),
    Permission.create(Role.users()),
    Permission.update(Role.users()),
    Permission.delete(Role.users()),
];

async function setupAppwrite() {
    try {
        console.log('🚀 Initializing Appwrite Database Setup...');

        // 1. Create Database if not exists (Catch error if it exists)
        try {
            await databases.create(DATABASE_ID, 'OllOyHi App Database');
            console.log('✅ Database Created');
        } catch (e) {
            console.log('ℹ️ Database already exists or error:', e.message);
        }

        // 2. Profiles Collection
        await setupCollection('profiles', 'User Profiles', [
            { key: 'username', type: 'string', size: 100, required: true },
            { key: 'full_name', type: 'string', size: 255, required: false },
            { key: 'avatar_url', type: 'url', required: false },
            { key: 'xp', type: 'integer', required: true, default: 0 },
            { key: 'bio', type: 'string', size: 1000, required: false },
            { key: 'role', type: 'string', size: 20, required: true, default: 'user' },
            { key: 'post_count', type: 'integer', default: 0 },
            { key: 'friend_count', type: 'integer', default: 0 },
            { key: 'email', type: 'string', size: 255, required: false },
            { key: 'phone_number', type: 'string', size: 50, required: false },
            { key: 'location', type: 'string', size: 100, required: false },
            { key: 'gender', type: 'string', size: 20, required: false },
            { key: 'last_seen_at', type: 'string', size: 50, required: false }
        ]);

        // 3. Posts Collection
        await setupCollection('posts', 'User Posts', [
            { key: 'user_id', type: 'string', size: 50, required: true },
            { key: 'caption', type: 'string', size: 5000, required: false },
            { key: 'image_url', type: 'url', required: false },
            { key: 'video_url', type: 'url', required: false },
            { key: 'visibility', type: 'string', size: 20, required: true, default: 'everyone' },
            { key: 'location', type: 'string', size: 100, required: false },
            { key: 'tagged_user_ids', type: 'string', size: 50, array: true, required: false }
        ]);

        // 4. Post Reactions Collection
        await setupCollection('reactions', 'Post Reactions', [
            { key: 'user_id', type: 'string', size: 50, required: true },
            { key: 'post_id', type: 'string', size: 50, required: true },
            { key: 'type', type: 'string', size: 20, required: true }
        ]);

        // 5. Comments Collection
        await setupCollection('comments', 'Post Comments', [
            { key: 'user_id', type: 'string', size: 50, required: true },
            { key: 'post_id', type: 'string', size: 50, required: true },
            { key: 'content', type: 'string', size: 2000, required: true },
            { key: 'parent_id', type: 'string', size: 50, required: false }
        ]);

        // 5b. Comment Reactions
        await setupCollection('comment_reactions', 'Comment Reactions', [
            { key: 'user_id', type: 'string', size: 50, required: true },
            { key: 'comment_id', type: 'string', size: 50, required: true },
            { key: 'type', type: 'string', size: 20, required: true }
        ]);

        // 6. Friendships Collection
        await setupCollection('friendships', 'User Friendships', [
            { key: 'user_id', type: 'string', size: 50, required: true },
            { key: 'friend_id', type: 'string', size: 50, required: true },
            { key: 'status', type: 'string', size: 20, required: true, default: 'pending' }
        ]);

        // 7. Chat Rooms
        await setupCollection('rooms', 'Chat Rooms', [
            { key: 'participant_ids', type: 'string', size: 50, array: true, required: true },
            { key: 'last_message', type: 'string', size: 1000, required: false },
            { key: 'last_message_at', type: 'string', size: 50, required: false }
        ]);

        // 8. Messages
        await setupCollection('messages', 'Chat Messages', [
            { key: 'room_id', type: 'string', size: 50, required: true },
            { key: 'sender_id', type: 'string', size: 50, required: true },
            { key: 'content', type: 'string', size: 5000, required: true },
            { key: 'is_read', type: 'boolean', default: false },
            { key: 'reply_to_id', type: 'string', size: 50, required: false },
            { key: 'post_id', type: 'string', size: 50, required: false }
        ]);

        // 8b. Message Reactions
        await setupCollection('message_reactions', 'Message Reactions', [
            { key: 'user_id', type: 'string', size: 50, required: true },
            { key: 'message_id', type: 'string', size: 50, required: true },
            { key: 'reaction', type: 'string', size: 20, required: true }
        ]);

        // 9. Notifications
        await setupCollection('notifications', 'Notifications', [
            { key: 'user_id', type: 'string', size: 50, required: true },
            { key: 'actor_id', type: 'string', size: 50, required: true },
            { key: 'type', type: 'string', size: 20, required: true },
            { key: 'post_id', type: 'string', size: 50, required: false },
            { key: 'comment_id', type: 'string', size: 50, required: false },
            { key: 'is_read', type: 'boolean', default: false }
        ]);

        // 10. XP Config
        await setupCollection('xp_config', 'XP Thresholds', [
            { key: 'rank_index', type: 'integer', required: true },
            { key: 'star_level', type: 'integer', required: true },
            { key: 'xp_required', type: 'integer', required: true }
        ]);

        // 11. Stories
        await setupCollection('stories', 'Stories', [
            { key: 'user_id', type: 'string', size: 50, required: true },
            { key: 'media_url', type: 'url', required: true },
            { key: 'type', type: 'string', size: 20, required: true },
            { key: 'created_at', type: 'string', size: 50, required: true },
            { key: 'view_user_ids', type: 'string', size: 50, array: true, required: false }
        ]);

        console.log('\n✨ All collections initialized successfully!');
        console.log('⚠️ IMPORTANT: Now go to the Appwrite Console and SET PERMISSIONS (Any: Read, Users: Create/Update/Delete) for each collection.');

    } catch (e) {
        console.error('❌ Setup Failed:', e.message);
    }
}

async function setupCollection(id, name, attributes) {
    try {
        console.log(`\n📦 Initializing Collection: ${name} (${id})`);

        try {
            await databases.createCollection(DATABASE_ID, id, name, DEFAULT_PERMISSIONS);
            console.log('  ✅ Collection Created');
        } catch (e) {
            console.log('  ℹ️ Collection exists, updating permissions...');
            await databases.updateCollection(DATABASE_ID, id, name, DEFAULT_PERMISSIONS);
            console.log('  ✅ Permissions Updated');
        }

        for (const attr of attributes) {
            try {
                if (attr.type === 'string') {
                    await databases.createStringAttribute(DATABASE_ID, id, attr.key, attr.size || 255, attr.required || false, attr.default === undefined ? null : attr.default, attr.array || false);
                } else if (attr.type === 'integer') {
                    await databases.createIntegerAttribute(DATABASE_ID, id, attr.key, attr.required || false, 0, 10000000, attr.default === undefined ? null : attr.default, attr.array || false);
                } else if (attr.type === 'url') {
                    await databases.createUrlAttribute(DATABASE_ID, id, attr.key, attr.required || false, attr.default === undefined ? null : attr.default, attr.array || false);
                } else if (attr.type === 'boolean') {
                    await databases.createBooleanAttribute(DATABASE_ID, id, attr.key, attr.required || false, attr.default === undefined ? null : attr.default, attr.array || false);
                }
                console.log(`  🔹 Created Attribute: ${attr.key}`);
            } catch (e) {
                console.log(`  ℹ️ Attribute ${attr.key} skipped: ${e.message}`);
            }
        }
    } catch (e) {
        console.warn(`  ⚠️ Error setting up ${id}:`, e.message);
    }
}

setupAppwrite();
