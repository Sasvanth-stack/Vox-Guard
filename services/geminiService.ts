
import { GoogleGenAI, Type } from "@google/genai";
import { Classification, DetectionResult, SupportedLanguage } from "../types";

export const analyzeVoiceSample = async (
  base64Audio: string,
  mimeType: string,
  targetLanguage: SupportedLanguage
): Promise<DetectionResult> => {
  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY || '' });
  
  const isAutoDetect = targetLanguage === 'Auto-detect';

  const systemInstruction = `
    You are a world-class audio forensic expert specializing in deepfake voice detection and multilingual linguistics.
    Your task is to analyze the provided audio sample and determine if it is "AI_GENERATED" or "HUMAN".
    
    CRITICAL STEP 1: Language Identification
    ${isAutoDetect 
      ? "Identify the primary language spoken in the audio. Supported languages are: Tamil, English, Hindi, Malayalam, Telugu. If it's none of these, identify the closest match." 
      : `The primary language is expected to be ${targetLanguage}. Confirm this during analysis.`}

    CRITICAL STEP 2: Forensic Analysis
    Evaluate the following criteria for authenticity:
    1. Spectral consistency and anomalies (check for abrupt transitions in the frequency domain).
    2. Breath patterns and emotional prosody (AI often lacks subtle, inconsistent human breathing).
    3. Artifacts typical of vocoders or neural synthesis (check for phased or metallic qualities).
    4. Background noise coherence (is the noise floor consistent with the voice modulation?).
  `;

  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: {
        parts: [
          {
            inlineData: {
              data: base64Audio,
              mimeType: mimeType
            }
          },
          {
            text: `Perform a full forensic audit on this audio sample. ${isAutoDetect ? "First, identify the spoken language." : ""} Then classify as AI_GENERATED or HUMAN. Provide a confidence score (0.0 to 1.0), the confirmed/detected language, and a detailed technical explanation.`
          }
        ]
      },
      config: {
        systemInstruction,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            classification: {
              type: Type.STRING,
              description: "Must be exactly 'AI_GENERATED' or 'HUMAN'."
            },
            confidence: {
              type: Type.NUMBER,
              description: "Forensic confidence score from 0.0 to 1.0."
            },
            language: {
              type: Type.STRING,
              description: "The identified or confirmed language (e.g., 'Tamil', 'English')."
            },
            explanation: {
              type: Type.STRING,
              description: "Brief technical justification focusing on spectral or prosodic markers."
            }
          },
          required: ["classification", "confidence", "language", "explanation"]
        }
      }
    });

    const resultStr = response.text;
    if (!resultStr) throw new Error("No response from AI model.");
    
    const parsed = JSON.parse(resultStr);
    
    return {
      classification: parsed.classification.toUpperCase() === 'AI_GENERATED' ? Classification.AI_GENERATED : Classification.HUMAN,
      confidence: Math.min(Math.max(parsed.confidence || 0, 0), 1),
      language: parsed.language || (isAutoDetect ? 'Unknown' : targetLanguage),
      explanation: parsed.explanation || "No explanation provided."
    };
  } catch (error) {
    console.error("Error analyzing audio:", error);
    return {
      classification: Classification.UNKNOWN,
      confidence: 0,
      language: targetLanguage,
      explanation: "Analysis failed due to a system error. Please try again with a different format or length."
    };
  }
};
