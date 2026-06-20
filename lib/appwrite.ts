import { Account, Avatars, Client, Databases, Query, Storage } from 'react-native-appwrite';

const client = new Client();

client
    .setEndpoint('https://cloud.appwrite.io/v1')
    .setProject(process.env.EXPO_PUBLIC_APPWRITE_PROJECT_ID || '')
    .setPlatform('com.wpemmanuel.olloyhi'); // Must match the platform in Appwrite Console

export const account = new Account(client);
export const databases = new Databases(client);
export const storage = new Storage(client);
export const avatars = new Avatars(client);
export { client, Query };

