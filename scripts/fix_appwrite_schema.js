const { Client, Databases } = require('node-appwrite');
const fs = require('fs');
const path = require('path');

async function run() {
    try {
        // Manually parse .env (handling \r\n)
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

        console.log("Config Found:");
        console.log("- Project:", project);
        console.log("- Database:", database);
        console.log("- Collection:", collection);
        console.log("- Key Length:", key ? key.length : 0);

        if (!project || !database || !collection || !key) {
            throw new Error("Missing required config in .env");
        }

        const client = new Client()
            .setEndpoint('https://cloud.appwrite.io/v1')
            .setProject(project)
            .setKey(key);

        const databases = new Databases(client);

        console.log("Attempting to create 'media' attribute...");
        
        await databases.createStringAttribute(
            database,
            collection,
            'media',
            2000,
            false
        );

        console.log("Success! 'media' attribute created. 🧗‍♂️✨");
    } catch (e) {
        if (e.message && e.message.includes('already exists')) {
            console.log("Attribute already exists. ✅");
        } else {
            console.error("Critical Failure:", e);
            process.exit(1);
        }
    }
}

run();
