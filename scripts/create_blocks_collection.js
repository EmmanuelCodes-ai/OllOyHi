const { Client, Databases, Permission, Role } = require('node-appwrite');
require('dotenv').config();

const client = new Client()
    .setEndpoint('https://cloud.appwrite.io/v1')
    .setProject(process.env.EXPO_PUBLIC_APPWRITE_PROJECT_ID)
    .setKey(process.env.APPWRITE_API_KEY);

const databases = new Databases(client);
const DATABASE_ID = process.env.EXPO_PUBLIC_APPWRITE_DATABASE_ID || 'main';
const COLLECTION_ID = 'blocks';

async function run() {
    try {
        console.log('🔧 Creating `blocks` collection...');

        // Create collection
        try {
            await databases.createCollection(
                DATABASE_ID,
                COLLECTION_ID,
                'Blocked Users',
                [
                    Permission.read(Role.users()),
                    Permission.create(Role.users()),
                    Permission.update(Role.users()),
                    Permission.delete(Role.users()),
                ]
            );
            console.log('✅ Collection created');
        } catch (e) {
            console.log('ℹ️  Collection already exists:', e.message);
        }

        // Add blocker_id attribute
        try {
            await databases.createStringAttribute(DATABASE_ID, COLLECTION_ID, 'blocker_id', 50, true);
            console.log('✅ Attribute: blocker_id');
        } catch (e) {
            console.log('ℹ️  blocker_id:', e.message);
        }

        // Add blocked_id attribute
        try {
            await databases.createStringAttribute(DATABASE_ID, COLLECTION_ID, 'blocked_id', 50, true);
            console.log('✅ Attribute: blocked_id');
        } catch (e) {
            console.log('ℹ️  blocked_id:', e.message);
        }

        // Wait a moment for attributes to be ready, then create index
        await new Promise(r => setTimeout(r, 3000));

        try {
            await databases.createIndex(
                DATABASE_ID,
                COLLECTION_ID,
                'blocker_idx',
                'key',
                ['blocker_id'],
                ['ASC']
            );
            console.log('✅ Index: blocker_idx');
        } catch (e) {
            console.log('ℹ️  Index:', e.message);
        }

        console.log('\n🎉 Done! `blocks` collection is ready.');
    } catch (e) {
        console.error('❌ Error:', e.message);
    }
}

run();
