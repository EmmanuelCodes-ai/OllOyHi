const { Client, Databases } = require('node-appwrite');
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

        console.log(`Checking Collection: ${collection}`);
        const col = await databases.getCollection(database, collection);
        
        console.log(`\nAttributes Found:`);
        col.attributes.forEach(attr => {
            console.log(`- ${attr.key}: type=${attr.type}, array=${attr.array || false}, status=${attr.status}`);
        });

    } catch (e) {
        console.error("Critical Failure:", e);
    }
}

run();
