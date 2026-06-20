const HATE_WORDS = [
    'nigger', 'nigga', 'faggot', 'kike', 'tranny', 'retard', 
    'porn', 'hentai', 'sex', 'naked', 'gore', 'kill myself',
    // Add more common offensive/sensitive terms as needed
];

/**
 * Checks if a string contains any banned words.
 * Returns { allowed: boolean, reason: string | null }
 */
function moderateText(text) {
    if (!text) return { allowed: true, reason: null };
    
    const lowerText = text.toLowerCase();
    
    for (const word of HATE_WORDS) {
        if (lowerText.includes(word)) {
            return { 
                allowed: false, 
                reason: `Content contains sensitive or offensive language ("${word}").` 
            };
        }
    }
    
    return { allowed: true, reason: null };
}

module.exports = {
    moderateText,
    HATE_WORDS
};
