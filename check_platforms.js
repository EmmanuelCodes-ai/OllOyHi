const sdk = require('node-appwrite');

const client = new sdk.Client()
    .setEndpoint('https://fra.cloud.appwrite.io/v1')
    .setProject('69bd59b6002e07a06ac0')
    // I need an API key for the new project. Wait, do I have one?
    // Let me check if there's an API key in the environment or other scripts.
