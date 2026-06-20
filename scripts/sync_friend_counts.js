const { Client, Databases, Query } = require('node-appwrite');
require('dotenv').config();

const client = new Client()
    .setEndpoint('https://cloud.appwrite.io/v1')
    .setProject(process.env.EXPO_PUBLIC_APPWRITE_PROJECT_ID)
    .setKey(process.env.APPWRITE_API_KEY);

const databases = new Databases(client);

const DATABASE_ID = process.env.EXPO_PUBLIC_APPWRITE_DATABASE_ID || 'main';
const PROFILES_COLLECTION = process.env.EXPO_PUBLIC_APPWRITE_PROFILES_COLLECTION_ID || 'profiles';
const FRIENDSHIPS_COLLECTION = process.env.EXPO_PUBLIC_APPWRITE_FRIENDSHIPS_COLLECTION_ID || 'friendships';

async function syncFriendCounts() {
    try {
        console.log('🔄 Starting Friend Count Synchronization...');

        // 1. Fetch all profiles
        let allProfiles = [];
        let cursor = null;
        let limit = 100;

        while (true) {
            const queries = [Query.limit(limit)];
            if (cursor) queries.push(Query.cursorAfter(cursor));

            const response = await databases.listDocuments(DATABASE_ID, PROFILES_COLLECTION, queries);
            allProfiles = allProfiles.concat(response.documents);

            if (response.documents.length < limit) break;
            cursor = response.documents[response.documents.length - 1].$id;
        }

        console.log(`📊 Found ${allProfiles.length} total profiles.`);

        // 2. Fetch all accepted friendships
        let allFriendships = [];
        cursor = null;

        while (true) {
            const queries = [
                Query.equal('status', 'accepted'),
                Query.limit(limit)
            ];
            if (cursor) queries.push(Query.cursorAfter(cursor));

            const response = await databases.listDocuments(DATABASE_ID, FRIENDSHIPS_COLLECTION, queries);
            allFriendships = allFriendships.concat(response.documents);

            if (response.documents.length < limit) break;
            cursor = response.documents[response.documents.length - 1].$id;
        }

        console.log(`🤝 Found ${allFriendships.length} accepted friendships.`);

        // 3. Count friends for each user
        const counts = {};
        allProfiles.forEach(p => counts[p.$id] = 0);

        allFriendships.forEach(f => {
            if (counts[f.user_id] !== undefined) counts[f.user_id]++;
            if (counts[f.friend_id] !== undefined) counts[f.friend_id]++;
        });

        // 4. Update profiles that have counts different from what's stored
        let updatedCount = 0;
        for (const profile of allProfiles) {
            const correctCount = counts[profile.$id] || 0;
            const currentCount = profile.friend_count || 0;

            if (correctCount !== currentCount) {
                console.log(`   Updating ${profile.username} (${profile.$id}): ${currentCount} -> ${correctCount}`);
                await databases.updateDocument(DATABASE_ID, PROFILES_COLLECTION, profile.$id, {
                    friend_count: correctCount
                });
                updatedCount++;
            }
        }

        console.log(`✅ Synchronization complete. Updated ${updatedCount} profiles.`);

    } catch (e) {
        console.error('❌ Error synchronizing friend counts:', e);
    }
}

syncFriendCounts();
