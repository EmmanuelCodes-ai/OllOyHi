const { Client, Databases } = require('node-appwrite');
require('dotenv').config();

const client = new Client()
    .setEndpoint('https://cloud.appwrite.io/v1')
    .setProject(process.env.EXPO_PUBLIC_APPWRITE_PROJECT_ID)
    .setKey(process.env.APPWRITE_API_KEY);

const databases = new Databases(client);

async function testUpdate() {
    try {
        const response = await databases.listDocuments(
            process.env.EXPO_PUBLIC_APPWRITE_DATABASE_ID || 'main',
            process.env.EXPO_PUBLIC_APPWRITE_PROFILES_COLLECTION_ID || 'profiles',
            []
        );

        if (response.documents.length === 0) {
            console.log('No profiles found to test.');
            return;
        }

        const profileToTest = response.documents[0];
        console.log(`Attempting to update profile: ${profileToTest.$id} (Name: ${profileToTest.full_name})`);

        const now = new Date().toISOString();
        const updated = await databases.updateDocument(
            process.env.EXPO_PUBLIC_APPWRITE_DATABASE_ID || 'main',
            process.env.EXPO_PUBLIC_APPWRITE_PROFILES_COLLECTION_ID || 'profiles',
            profileToTest.$id,
            { last_seen_at: now }
        );

        console.log(`✅ Success! last_seen_at updated to: ${updated.last_seen_at}`);
    } catch (e) {
        console.error('❌ Error updating profile:', e.message);
    }
}

testUpdate();
