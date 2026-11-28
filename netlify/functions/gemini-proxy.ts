
import { GoogleGenAI, Type } from "@google/genai";
import type { Transaction, AISuggestion } from '../../src/types';

const formatDateForAI = (dateStr: string): string => {
    return new Date(dateStr).toISOString().split('T')[0]; // YYYY-MM-DD
}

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
        
        if (!(process.env.GEMINI_API_KEY || process.env.API_KEY)) {
            console.error("API_KEY environment variable not set.");
            return {
                statusCode: 500,
                body: JSON.stringify({ error: 'Server configuration error: API key is missing.' })
            };
        }
    
        const ai = new GoogleGenAI({ apiKey: (process.env.GEMINI_API_KEY || process.env.API_KEY) });

        const targetAmount = target.debit > 0 ? target.debit : target.credit;
        
        // Specialized prompt for Iranian Banking Reconciliation
        const prompt = `
            You are a Senior Financial Auditor AI specializing in the reconciliation of Iranian banking transactions (Sheba, Satna, Paya, Cheques).
            Your task is to identify if the "Target Transaction" matches any of the "Candidate Transactions".

            Context:
            - Descriptions often contain transliterated Persian (Finglish) or mix English/Persian.
            - "Tozih", "Babat", "Sharh" mean Description.
            - Amounts usually match exactly, but small floating-point errors (epsilon) are acceptable.
            - Dates might have a 1-3 day lag due to banking holidays or processing times (Satna/Paya cycles).
            - Look for matching reference numbers (Tracking ID, Check Number) inside the description text if the amount matches.

            Target Transaction:
            - Date: ${formatDateForAI(target.date)}
            - Description: "${target.description}"
            - Amount: ${targetAmount}

            Candidate Transactions:
            ${candidates.map((c: Transaction, i: number) => `
            [Index ${i}] Date: ${formatDateForAI(c.date as unknown as string)} | Desc: "${c.description}" | Amount: ${c.debit > 0 ? c.debit : c.credit}`).join('')}

            Instructions:
            1. Analyze candidates. Prioritize EXACT amount matches first.
            2. If amounts match, check date proximity (Target Date +/- 3 days).
            3. If multiple candidates have same amount/date, use semantic description matching (common names, invoice numbers).
            4. If no candidate is a strong match, return bestMatchIndex: -1.

            Return JSON ONLY. No markdown.
        `;
        
        const response = await ai.models.generateContent({
            model: "gemini-3-flash-preview",
            contents: prompt,
            config: {
                responseMimeType: "application/json",
                responseSchema: {
                    type: Type.OBJECT,
                    properties: {
                        bestMatchIndex: {
                          type: Type.INTEGER,
                          description: "The index of the best candidate. -1 if no match found.",
                        },
                        confidence: {
                          type: Type.STRING,
                          description: "High, Medium, or Low.",
                        },
                        reasoning: {
                          type: Type.STRING,
                          description: "A short explanation in Persian (Farsi) explaining why this match was chosen or why no match was found.",
                        },
                    }
                }
            }
        });

        const jsonText = response.text.trim();
        const suggestion = JSON.parse(jsonText);
        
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
