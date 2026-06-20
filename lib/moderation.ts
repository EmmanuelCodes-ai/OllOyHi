/**
 * Content Moderation Utility (OllOyHi Guard 🛡️)
 * Ported from legacy backend to pure Appwrite architecture.
 */

export const BANNED_WORDS = [
    'nigger', 'nigga', 'faggot', 'kike', 'tranny', 'retard', 
    'porn', 'hentai', 'sex', 'naked', 'gore', 'kill myself',
    // Add more common offensive/sensitive terms as needed
];

export type ModerationResult = {
    allowed: boolean;
    reason: string | null;
};

/**
 * Checks if a string contains any banned words.
 * Returns { allowed: boolean, reason: string | null }
 */
export function moderateText(text: string): ModerationResult {
    if (!text) return { allowed: true, reason: null };
    
    const lowerText = text.toLowerCase();
    
    for (const word of BANNED_WORDS) {
        if (lowerText.includes(word)) {
            return { 
                allowed: false, 
                reason: `Content contains sensitive or offensive language ("${word}").` 
            };
        }
    }
    
    return { allowed: true, reason: null };
}
