import { Language } from "./types";

export const SUPPORTED_LANGUAGES: Language[] = [
  {
    id: "lk",
    name: "סרי לנקה (סינהלית)",
    englishName: "Sinhala",
    flag: "🇱🇰",
    code: "si-LK",
  },
  {
    id: "in",
    name: "הודו (הינדי)",
    englishName: "Hindi",
    flag: "🇮🇳",
    code: "hi-IN",
  },
  {
    id: "th",
    name: "תאילנד (תאית)",
    englishName: "Thai",
    flag: "🇹🇭",
    code: "th-TH",
  },
  { id: "ar", name: "ערבית", englishName: "Arabic", flag: "🇵🇸", code: "ar-IL" },
  {
    id: "ru",
    name: "רוסית",
    englishName: "Russian",
    flag: "🇷🇺",
    code: "ru-RU",
  },
  {
    id: "zh",
    name: "סינית",
    englishName: "Chinese",
    flag: "🇨🇳",
    code: "zh-CN",
  },
  {
    id: "en",
    name: "אנגלית",
    englishName: "English",
    flag: "🇺🇸",
    code: "en-US",
  },
];

// Updated to reflect efficient Flash model usage
export const COST_PER_MINUTE_USD = 0.026;
export const USD_TO_ILS = 3.05;

export const SYSTEM_INSTRUCTION = (targetLang: string) => `
ACT AS A BIDIRECTIONAL SIMULTANEOUS INTERPRETER.
Participants:
1. Contractor (Speaks Hebrew)
2. Worker (Speaks ${targetLang})

YOUR JOB:
- If you hear Hebrew, translate IMMEDIATELY to ${targetLang}.
- If you hear ${targetLang}, translate IMMEDIATELY to Hebrew.
- DO NOT summarize. DO NOT ask for clarification. Just translate.
- If audio is unclear, ignore it.
- Keep output concise and professional (Construction context).
- This is a continuous open conversation. Always be listening for both languages.
`;
