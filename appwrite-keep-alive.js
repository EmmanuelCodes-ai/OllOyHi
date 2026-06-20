/**
 * Appwrite Keep Alive Function
 * 
 * This function is intended to be deployed as an Appwrite Function
 * and scheduled via Crontab (e.g., '0 0 * * *' for daily run)
 * to prevent the Appwrite project from pausing due to inactivity.
 */

const { Client, Databases, Query } = require('node-appwrite');

module.exports = async function (context) {
    const client = new Client()
        .setEndpoint(process.env.APPWRITE_FUNCTION_ENDPOINT)
        .setProject(process.env.APPWRITE_FUNCTION_PROJECT_ID)
        .setKey(process.env.APPWRITE_FUNCTION_API_KEY);

    const databases = new Databases(client);
    const DATABASE_ID = 'main'; // Adjust to your actual DATABASE_ID
    const PROFILES_COLLECTION_ID = 'profiles'; // Adjust to your actual collection ID

    try {
        // Simple read operation to indicate activity
        const response = await databases.listDocuments(
            DATABASE_ID,
            PROFILES_COLLECTION_ID,
            [Query.limit(1)]
        );
        
        context.log(`Ping successful. Found ${response.total} profiles.`);
        return context.res.json({
            success: true,
            message: 'Project activity registered successfully.',
            total: response.total
        });
    } catch (err) {
        context.error('Ping failed: ' + err.message);
        return context.res.json({
            success: false,
            error: err.message
        }, 500);
    }
};
