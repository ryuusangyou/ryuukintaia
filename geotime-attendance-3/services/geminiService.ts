import { GoogleGenAI } from "@google/genai";
import { TimeRecord, User } from "../types";
import { differenceInMinutes, parseISO } from "date-fns";

const getClient = () => {
  const apiKey = process.env.API_KEY;
  if (!apiKey) return null;
  return new GoogleGenAI({ apiKey });
};

export const analyzeAttendance = async (user: User, records: TimeRecord[]): Promise<string> => {
  const ai = getClient();
  if (!ai) return "API Key not configured. Cannot generate report.";

  // Format data for the prompt
  const dataSummary = records.map(r => {
    let totalWorkMinutes = 0;
    if (r.clockIn && r.clockOut) {
      const start = parseISO(r.clockIn);
      const end = parseISO(r.clockOut);
      const rawDiff = differenceInMinutes(end, start);
      
      const totalBreak = r.breaks.reduce((acc, b) => {
        if (b.start && b.end) {
          return acc + differenceInMinutes(parseISO(b.end), parseISO(b.start));
        }
        return acc;
      }, 0);

      totalWorkMinutes = rawDiff - totalBreak;
    }

    return `Date: ${r.date}, In: ${r.clockIn ? new Date(r.clockIn).toLocaleTimeString() : 'N/A'}, Out: ${r.clockOut ? new Date(r.clockOut).toLocaleTimeString() : 'N/A'}, Net Minutes: ${totalWorkMinutes}`;
  }).join('\n');

  const prompt = `
    Analyze the attendance records for employee "${user.name}".
    Here is the data:
    ${dataSummary}

    Please provide a concise professional summary in Japanese including:
    1. Total estimated working hours for this period.
    2. Any observations on punctuality or irregular hours.
    3. A brief positive encouragement or area for improvement.
    Keep it within 200 words.
  `;

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
    });
    return response.text || "No analysis generated.";
  } catch (error) {
    console.error("Gemini Error:", error);
    return "Error generating report. Please check API configuration.";
  }
};
