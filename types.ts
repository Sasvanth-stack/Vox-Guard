
export enum Classification {
  AI_GENERATED = 'AI_GENERATED',
  HUMAN = 'HUMAN',
  UNKNOWN = 'UNKNOWN'
}

export interface DetectionResult {
  classification: Classification;
  confidence: number;
  language: string;
  explanation: string;
  metadata?: {
    samplingRate?: number;
    duration?: number;
    fileType?: string;
  };
}

export type SupportedLanguage = 'Tamil' | 'English' | 'Hindi' | 'Malayalam' | 'Telugu' | 'Auto-detect';

export interface HistoryItem {
  id: string;
  timestamp: number;
  fileName: string;
  result: DetectionResult;
}
