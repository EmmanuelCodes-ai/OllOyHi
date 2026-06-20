const { Client, Databases } = require('node-appwrite');
const fs = require('fs');
const path = require('path');

async function run() {
    const envPath = path.join(__dirname, '../.env');
    const envContent = fs.readFileSync(envPath, 'utf8');
    const env = {};
    envContent.split(/\r?\n/).forEach(line => {
        const parts = line.split('=');
        if (parts.length >= 2) {
            env[parts[0].trim()] = parts.slice(1).join('=').trim();
        }
    });

    const client = new Client()
        .setEndpoint('https://cloud.appwrite.io/v1')
        .setProject(env.EXPO_PUBLIC_APPWRITE_PROJECT_ID)
        .setKey(env.APPWRITE_API_KEY);

    const databases = new Databases(client);
    const DATABASE_ID = env.EXPO_PUBLIC_APPWRITE_DATABASE_ID;
    const COLLECTION_ID = env.EXPO_PUBLIC_APPWRITE_PROFILES_COLLECTION_ID;

    const attrs = [
        { key: 'referral_code', size: 20 },
        { key: 'referred_by',  size: 20 },
    ];

    for (const attr of attrs) {
        try {
            await databases.createStringAttribute(DATABASE_ID, COLLECTION_ID, attr.key, attr.size, false);
            console.log(`✅ Created attribute: ${attr.key}`);
        } catch (e) {
            if (e.message.includes('already exists')) {
                console.log(`⚠️  Attribute already exists: ${attr.key}`);
            } else {
                console.error(`❌ Failed to create ${attr.key}:`, e.message);
            }
        }
    }

    console.log('\nDone! Checking collection attributes...');
    const col = await databases.getCollection(DATABASE_ID, COLLECTION_ID);
    const keys = col.attributes.map(a => `${a.key} (${a.status})`);
    console.log('Attributes:', keys.join(', '));
}

run();
