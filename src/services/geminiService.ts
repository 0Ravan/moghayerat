import type { Transaction, AISuggestion } from '../types';

export const suggestMatch = async (
    target: Transaction, 
    candidates: Transaction[]
): Promise<AISuggestion> => {
    // The endpoint for our Netlify function, using the clean redirect
    const endpoint = '/api/gemini-proxy';

    try {
        const response = await fetch(endpoint, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            // The body contains the data our function needs.
            // JSON.stringify will convert Date objects to ISO strings.
            body: JSON.stringify({ target, candidates }),
        });

        if (!response.ok) {
            // If the server response is not ok, we try to parse the error message
            const errorData = await response.json().catch(() => ({ error: 'An unknown error occurred on the server.' }));
            console.error("Error from proxy function:", response.status, errorData);
            throw new Error(`خطا در ارتباط با سرور: ${errorData.error || response.statusText}`);
        }

        const suggestion: AISuggestion = await response.json();
        return suggestion;

    } catch (error) {
        console.error("Error calling suggestMatch proxy:", error);
        // Re-throw a user-friendly error
        throw new Error("ارتباط با سرویس هوش مصنوعی برقرار نشد. لطفاً اتصال اینترنت خود را بررسی کنید.");
    }
};
