export interface Language {
  id: string;
  name: string; // Hebrew name
  englishName: string;
  flag: string;
  code: string; // For TTS/STT hints
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'model'; // 'user' is the contractor (Hebrew), 'model' is the worker (Target Language)
  text: string;
  translation?: string;
  timestamp: Date;
  isFinal?: boolean;
}

export interface SessionStats {
  durationSeconds: number;
  costEstimate: number;
  status: 'idle' | 'connecting' | 'connected' | 'error';
}
