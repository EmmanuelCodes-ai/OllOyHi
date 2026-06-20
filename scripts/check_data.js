const { Client, Databases, Query } = require('node-appwrite');
const sqlite3 = require('sqlite3').verbose();
const { open } = require('sqlite');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../server/.env') });

async function checkConsistency() {
    console.log('🔍 Starting Data Consistency Check...');

    // 1. Setup Appwrite
    const client = new Client()
        .setEndpoint(process.env.APPWRITE_ENDPOINT || 'https://cloud.appwrite.io/v1')
        .setProject(process.env.APPWRITE_PROJECT_ID)
        .setKey(process.env.APPWRITE_API_KEY);

    const databases = new Databases(client);
    const DATABASE_ID = process.env.APPWRITE_DATABASE_ID || 'main';

    // 2. Setup SQLite
    const db = await open({
        filename: path.join(__dirname, '../server/database.sqlite'),
        driver: sqlite3.Database
    });

    try {
        console.log('\n--- Appwrite Profiles ---');
        const appwriteRes = await databases.listDocuments(DATABASE_ID, 'profiles', [Query.limit(10)]);
        console.log(`Total Profiles found (sample): ${appwriteRes.documents.length}`);
        
        const appwriteUsers = appwriteRes.documents.map(doc => ({
            id: doc.$id,
            username: doc.username,
            email: doc.email
        }));

        appwriteUsers.forEach(u => {
            console.log(`- ID: ${u.id}, Username: ${u.username || 'N/A'}, Email: ${u.email || 'MISSING'}`);
        });

        console.log('\n--- SQLite Local Users ---');
        const sqliteUsers = await db.all('SELECT id, username, email FROM users LIMIT 10');
        console.log(`Total Local Users found (sample): ${sqliteUsers.length}`);

        sqliteUsers.forEach(u => {
            console.log(`- ID: ${u.id}, Username: ${u.username}, Email: ${u.email || 'MISSING'}`);
        });

        console.log('\n--- Comparison ---');
        for (const au of appwriteUsers) {
            const local = sqliteUsers.find(lu => lu.id === au.id);
            if (!local) {
                console.log(`⚠️ User ${au.username} (${au.id}) exists in Appwrite but NOT in local SQLite cache.`);
            } else {
                const usernameMatch = local.username === au.username;
                const emailMatch = local.email === au.email;
                if (!usernameMatch || !emailMatch) {
                    console.log(`❌ Mismatch for ${au.id}:`);
                    if (!usernameMatch) console.log(`   Username: Appwrite="${au.username}", SQLite="${local.username}"`);
                    if (!emailMatch) console.log(`   Email: Appwrite="${au.email}", SQLite="${local.email}"`);
                } else {
                    console.log(`✅ ${au.username} is consistent.`);
                }
            }
        }

    } catch (err) {
        console.error('❌ Diagnostic Error:', err.message);
    } finally {
        await db.close();
    }
}

checkConsistency();
