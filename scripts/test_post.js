const { Client, Databases, ID } = require('node-appwrite');
const fs = require('fs');
const path = require('path');

async function run() {
    try {
        const envPath = path.join(__dirname, '../.env');
        const envContent = fs.readFileSync(envPath, 'utf8');
        const env = {};
        envContent.split(/\r?\n/).forEach(line => {
            const parts = line.split('=');
            if (parts.length >= 2) {
                const key = parts[0].trim();
                const value = parts.slice(1).join('=').trim();
                env[key] = value;
            }
        });

        const project = env.EXPO_PUBLIC_APPWRITE_PROJECT_ID;
        const database = env.EXPO_PUBLIC_APPWRITE_DATABASE_ID;
        const collection = env.EXPO_PUBLIC_APPWRITE_POSTS_COLLECTION_ID;
        const key = env.APPWRITE_API_KEY;

        const client = new Client()
            .setEndpoint('https://cloud.appwrite.io/v1')
            .setProject(project)
            .setKey(key);

        const databases = new Databases(client);

        console.log(`Attempting to create a test post with 'media' attribute...`);
        
        const doc = await databases.createDocument(
            database,
            collection,
            ID.unique(),
            {
                user_id: 'test_user',
                caption: 'Test multi-media post',
                media: JSON.stringify([{ url: 'https://example.com/test.jpg', type: 'image' }]),
                visibility: 'everyone'
            }
        );

        console.log(`\nSUCCESS: Test post created with ID: ${doc.$id}`);
        
        // Clean up
        await databases.deleteDocument(database, collection, doc.$id);
        console.log(`CLEANUP: Test post deleted.`);

    } catch (e) {
        console.error("\nFAILURE: Could not create test post.");
        console.error("Error Message:", e.message);
        console.error("Error Code:", e.code);
    }
}

run();
