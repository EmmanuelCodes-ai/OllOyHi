const { Client, Databases } = require('node-appwrite');
require('dotenv').config();

const ENDPOINT = 'https://cloud.appwrite.io/v1';
const PROJECT_ID = process.env.EXPO_PUBLIC_APPWRITE_PROJECT_ID;
const API_KEY = process.env.APPWRITE_API_KEY;
const DATABASE_ID = process.env.EXPO_PUBLIC_APPWRITE_DATABASE_ID || 'main';
const COLLECTION_ID = 'profiles';

if (!PROJECT_ID || !API_KEY) {
    console.error('❌ Error: EXPO_PUBLIC_APPWRITE_PROJECT_ID or APPWRITE_API_KEY missing in .env');
    process.exit(1);
}

const client = new Client()
    .setEndpoint(ENDPOINT)
    .setProject(PROJECT_ID)
    .setKey(API_KEY);

const databases = new Databases(client);

async function addDeletionAttributes() {
    console.log('🚀 Adding Deletion Attributes to Appwrite...');

    try {
        // 1. Add deletion_scheduled_at
        try {
            await databases.createStringAttribute(DATABASE_ID, COLLECTION_ID, 'deletion_scheduled_at', 50, false, null, false);
            console.log('✅ Added deletion_scheduled_at attribute');
        } catch (e) {
            console.log('ℹ️ deletion_scheduled_at already exists or error:', e.message);
        }

        // 2. Add status
        try {
            await databases.createStringAttribute(DATABASE_ID, COLLECTION_ID, 'status', 20, false, 'active', false);
            console.log('✅ Added status attribute');
        } catch (e) {
            console.log('ℹ️ status already exists or error:', e.message);
        }

        console.log('\n✨ Finished adding attributes!');
    } catch (e) {
        console.error('❌ Setup Failed:', e.message);
    }
}

addDeletionAttributes();
