import { GoogleGenAI, Type } from "@google/genai";
import type { Transaction, AISuggestion } from '../../src/types';

// Helper function to format date, which arrives as an ISO string from the client
const formatDateForAI = (dateStr: string): string => {
    return new Date(dateStr).toISOString().split('T')[0]; // YYYY-MM-DD
}

// Netlify serverless function handler
export const handler = async (event: any) => {
    if (event.httpMethod !== 'POST') {
        return {
            statusCode: 405,
            body: 'Method Not Allowed',
        };
    }

    try {
        const { target, candidates } = JSON.parse(event.body || '{}');

        if (!target || !candidates) {
            return {
                statusCode: 400,
                body: JSON.stringify({ error: 'Missing target or candidates in request body.' })
            };
        }
        
        // The API key is securely used from environment variables on the server-side
        const apiKey = process.env.API_KEY;
        if (!apiKey) {
            console.error("API_KEY environment variable not set in Netlify.");
            return {
                statusCode: 500,
                body: JSON.stringify({ error: 'Server configuration error: API key is missing.' })
            };
        }
    
        const ai = new GoogleGenAI({ apiKey });

        const targetAmount = target.debit > 0 ? target.debit : target.credit;
        
        const prompt = `
            You are an expert accounting assistant from Iran, specializing in transaction reconciliation. Your language is Persian.
            Given a target transaction and a list of potential matching transactions, find the single most likely match.
            Consider these factors in order of importance:
            1.  Very similar or identical amounts.
            2.  Close proximity of dates (within a few days is a strong signal).
            3.  Semantic similarity in descriptions (e.g., matching invoice numbers, names, or concepts).

            Target Transaction:
            - Date: ${formatDateForAI(target.date)}
            - Description: "${target.description}"
            - Amount: ${targetAmount}

            Potential Matches (select only one):
            ${candidates.map((c: Transaction, i: number) => `
            ${i}. Date: ${formatDateForAI(c.date as unknown as string)}, Description: "${c.description}", Amount: ${c.debit > 0 ? c.debit : c.credit}`).join('')}

            Respond ONLY with a JSON object that follows this schema. Do not add any other text or markdown formatting.
        `;
        
        const response = await ai.models.generateContent({
            model: "gemini-2.5-flash",
            contents: prompt,
            config: {
                responseMimeType: "application/json",
                responseSchema: {
                    type: Type.OBJECT,
                    properties: {
                        bestMatchIndex: {
                          type: Type.INTEGER,
                          description: "The 0-based index of the best match from the list. Respond with -1 if no suitable match is found.",
                        },
                        confidence: {
                          type: Type.STRING,
                          description: "Your confidence level in this match. Can be 'High', 'Medium', or 'Low'.",
                        },
                        reasoning: {
                          type: Type.STRING,
                          description: "A brief, one-sentence explanation in Persian for your choice.",
                        },
                    }
                }
            }
        });

        const jsonText = response.text.trim();
        const suggestion = JSON.parse(jsonText);
        
        if (typeof suggestion.bestMatchIndex !== 'number' || typeof suggestion.reasoning !== 'string') {
            throw new Error("Invalid JSON structure from AI.");
        }

        return {
            statusCode: 200,
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(suggestion),
        };

    } catch (error: any) {
        console.error("Error in Netlify function:", error);
        return {
            statusCode: 500,
            body: JSON.stringify({ error: "Failed to get suggestion from AI.", message: error.message }),
        };
    }
};
