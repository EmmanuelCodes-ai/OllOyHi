const { Client, Databases } = require('node-appwrite');
require('dotenv').config();

const client = new Client()
    .setEndpoint('https://cloud.appwrite.io/v1')
    .setProject(process.env.EXPO_PUBLIC_APPWRITE_PROJECT_ID)
    .setKey(process.env.APPWRITE_API_KEY);

const databases = new Databases(client);

async function checkCollection() {
    try {
        const collection = await databases.getCollection(
            process.env.EXPO_PUBLIC_APPWRITE_DATABASE_ID || 'main',
            process.env.EXPO_PUBLIC_APPWRITE_PROFILES_COLLECTION_ID || 'profiles'
        );
        console.log('Collection Permissions:', collection.$permissions);
        console.log('Document Security Enabled:', collection.documentSecurity);
    } catch (e) {
        console.error('Error fetching collection:', e.message);
    }
}

checkCollection();
