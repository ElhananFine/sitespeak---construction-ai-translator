import React, { useState, useEffect, useRef } from "react";
import { GoogleGenAI, LiveServerMessage, Modality } from "@google/genai";
import {
  Mic,
  MicOff,
  Settings,
  Globe,
  Clock,
  DollarSign,
  X,
  RefreshCw,
  Volume2,
  ArrowLeftRight,
  Lock,
  Key,
} from "lucide-react";
import {
  SUPPORTED_LANGUAGES,
  COST_PER_MINUTE_USD,
  USD_TO_ILS,
  SYSTEM_INSTRUCTION,
} from "./constants";
import { Language, SessionStats } from "./types";
import { AudioVisualizer } from "./components/AudioVisualizer";
import {
  arrayBufferToBase64,
  base64ToUint8Array,
  convertFloat32ToInt16,
  getVolume,
} from "./utils/audio";

const App: React.FC = () => {
  // State
  const [targetLang, setTargetLang] = useState<Language>(
    SUPPORTED_LANGUAGES[0],
  ); // Default to Sri Lanka
  const [isConnected, setIsConnected] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [stats, setStats] = useState<SessionStats>({
    durationSeconds: 0,
    costEstimate: 0,
    status: "idle",
  });
  const [audioVolume, setAudioVolume] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [hasApiKey, setHasApiKey] = useState(false);

  // Refs for Audio & AI
  const audioContextRef = useRef<AudioContext | null>(null);
  const audioInputRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const wsRef = useRef<any>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const nextStartTimeRef = useRef<number>(0);

  // Check for API Key on mount
  useEffect(() => {
    const checkKey = async () => {
      if (
        (window as any).aistudio &&
        (window as any).aistudio.hasSelectedApiKey
      ) {
        const has = await (window as any).aistudio.hasSelectedApiKey();
        setHasApiKey(has);
      } else {
        setHasApiKey(true); // Fallback for environments without the helper
      }
    };
    checkKey();
  }, []);

  const handleApiKeySelect = async () => {
    if ((window as any).aistudio && (window as any).aistudio.openSelectKey) {
      try {
        await (window as any).aistudio.openSelectKey();
        setHasApiKey(true);
        setError(null);
      } catch (e) {
        console.error(e);
      }
    }
  };

  // Initialize Audio Context
  const initAudio = () => {
    if (!audioContextRef.current) {
      audioContextRef.current = new (
        window.AudioContext || (window as any).webkitAudioContext
      )({ sampleRate: 16000 });
    } else if (audioContextRef.current.state === "suspended") {
      audioContextRef.current.resume();
    }
  };

  const handleLanguageSelect = (lang: Language) => {
    if (targetLang.id === lang.id) return;

    setTargetLang(lang);

    // If connected, we must stop the session because the system instruction (language)
    // is set at the start of the connection.
    if (isConnected) {
      stopSession();
    }
  };

  // Start Session
  const startSession = async () => {
    if (!hasApiKey) {
      handleApiKeySelect();
      return;
    }

    setError(null);
    setIsConnecting(true);
    initAudio();

    try {
      // Create new instance to ensure latest key is used
      const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          sampleRate: 16000,
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });

      let sessionPromise: Promise<any>;

      sessionPromise = ai.live.connect({
        model: "gemini-2.5-flash-native-audio-preview-12-2025",
        config: {
          systemInstruction: SYSTEM_INSTRUCTION(targetLang.englishName),
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: { prebuiltVoiceConfig: { voiceName: "Kore" } },
          },
        },
        callbacks: {
          onopen: () => {
            console.log("Connection opened");
            setIsConnected(true);
            setIsConnecting(false);
            setStats((prev) => ({ ...prev, status: "connected" }));
            startTimer();

            if (!audioContextRef.current) return;

            const source =
              audioContextRef.current.createMediaStreamSource(stream);
            audioInputRef.current = source;

            // ScriptProcessor for raw PCM access
            const processor = audioContextRef.current.createScriptProcessor(
              4096,
              1,
              1,
            );
            processorRef.current = processor;

            processor.onaudioprocess = (e) => {
              const inputData = e.inputBuffer.getChannelData(0);
              setAudioVolume(getVolume(inputData));

              const pcm16 = convertFloat32ToInt16(inputData);
              const base64Data = arrayBufferToBase64(pcm16.buffer);

              sessionPromise.then((session) => {
                session.sendRealtimeInput({
                  media: {
                    mimeType: "audio/pcm;rate=16000",
                    data: base64Data,
                  },
                });
              });
            };

            // Connect source -> processor
            source.connect(processor);

            // Connect processor -> silence -> destination
            const silence = audioContextRef.current.createGain();
            silence.gain.value = 0;
            processor.connect(silence);
            silence.connect(audioContextRef.current.destination);
          },
          onmessage: (msg: LiveServerMessage) => {
            const audioData =
              msg.serverContent?.modelTurn?.parts?.[0]?.inlineData?.data;
            if (audioData) {
              playAudioChunk(audioData);
            }
          },
          onclose: () => {
            console.log("Connection closed");
            stopSession();
          },
          onerror: (err) => {
            console.error("Connection error", err);
            const errMsg = (err as any)?.message || "";

            // Handle permission/auth errors specifically
            if (
              errMsg.includes("permission") ||
              errMsg.includes("found") ||
              errMsg.includes("403")
            ) {
              setHasApiKey(false);
              setError("שגיאת הרשאה: אנא בחר מפתח API תקין ולחץ שוב.");
            } else {
              setError(`החיבור נותק. נסה שוב. ${errMsg}`);
            }
            stopSession();
          },
        },
      });

      const session = await sessionPromise;
      wsRef.current = session;
    } catch (e) {
      console.error(e);
      setError("שגיאה בהתחברות למיקרופון או לשרת.");
      setIsConnecting(false);
    }
  };

  const stopSession = () => {
    if (audioInputRef.current) {
      audioInputRef.current.disconnect();
      audioInputRef.current = null;
    }
    if (processorRef.current) {
      processorRef.current.disconnect();
      processorRef.current.onaudioprocess = null;
      processorRef.current = null;
    }

    if (wsRef.current) {
      wsRef.current = null;
    }

    setIsConnected(false);
    setIsConnecting(false);
    setAudioVolume(0);
    stopTimer();
    setStats((prev) => ({ ...prev, status: "idle" }));
  };

  const playAudioChunk = (base64Audio: string) => {
    if (!audioContextRef.current) return;

    const arrayBuffer = base64ToUint8Array(base64Audio).buffer;
    const float32Array = new Float32Array(arrayBuffer.byteLength / 2);
    const dataView = new DataView(arrayBuffer);
    for (let i = 0; i < float32Array.length; i++) {
      float32Array[i] = dataView.getInt16(i * 2, true) / 32768;
    }

    const audioBuffer = audioContextRef.current.createBuffer(
      1,
      float32Array.length,
      24000,
    );
    audioBuffer.getChannelData(0).set(float32Array);

    const source = audioContextRef.current.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(audioContextRef.current.destination);

    const currentTime = audioContextRef.current.currentTime;
    if (nextStartTimeRef.current < currentTime) {
      nextStartTimeRef.current = currentTime;
    }

    source.start(nextStartTimeRef.current);
    nextStartTimeRef.current += audioBuffer.duration;
  };

  const startTimer = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = setInterval(() => {
      setStats((prev) => {
        const newDuration = prev.durationSeconds + 1;
        const newCost = (newDuration / 60) * COST_PER_MINUTE_USD * USD_TO_ILS;
        return { ...prev, durationSeconds: newDuration, costEstimate: newCost };
      });
    }, 1000);
  };

  const stopTimer = () => {
    if (timerRef.current) clearInterval(timerRef.current);
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  };

  // Filter languages for the main grid based on user request
  const mainLanguages = SUPPORTED_LANGUAGES.filter((l) =>
    ["lk", "in", "th", "ar"].includes(l.id),
  );

  return (
    <div className="flex flex-col h-screen bg-construction-black font-sans">
      {/* Header */}
      <header className="flex justify-between items-center p-4 bg-construction-gray border-b border-gray-800">
        <div className="flex flex-col">
          <h1 className="text-xl font-bold text-white tracking-wide">
            מתרגם<span className="text-construction-orange">לקבלנים </span>
          </h1>
          <span className="text-xs text-gray-400">מתרגם בניה מבוסס AI</span>
        </div>
        <div className="flex items-center gap-3 bg-black/30 px-3 py-1.5 rounded-lg border border-gray-700">
          <div className="flex flex-col items-end">
            <span className="text-[10px] text-gray-400">Flash Model</span>
            <span className="text-sm font-bold text-construction-yellow font-mono">
              ₪{stats.costEstimate.toFixed(2)}
            </span>
          </div>
          <div className="h-8 w-[1px] bg-gray-700 mx-1"></div>
          <div className="flex flex-col items-end">
            <span className="text-xs text-gray-400">זמן</span>
            <span
              className={`text-sm font-bold font-mono ${isConnected ? "text-green-500" : "text-white"}`}
            >
              {formatTime(stats.durationSeconds)}
            </span>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 flex flex-col p-4 relative overflow-hidden">
        {/* Language Selection - Prioritize Contractor Needs */}
        <div className="mb-2 text-gray-400 text-xs text-center font-medium">
          בחר את שפת העובד:
        </div>
        <div className="grid grid-cols-2 gap-3 mb-6">
          {mainLanguages.map((lang) => (
            <button
              key={lang.id}
              onClick={() => handleLanguageSelect(lang)}
              className={`relative flex flex-col items-center justify-center p-4 rounded-xl border-2 transition-all active:scale-95 ${
                targetLang.id === lang.id
                  ? "bg-construction-orange/10 border-construction-orange shadow-[0_0_15px_rgba(255,107,0,0.3)]"
                  : "bg-construction-gray border-transparent hover:bg-gray-800"
              }`}
            >
              <span className="text-4xl mb-2">{lang.flag}</span>
              <span className="text-lg font-bold text-white">
                {lang.name.split(" ")[0]}
              </span>
              <span className="text-xs text-gray-400">{lang.englishName}</span>

              {targetLang.id === lang.id && (
                <div className="absolute top-2 right-2 w-2 h-2 bg-construction-orange rounded-full animate-pulse"></div>
              )}
            </button>
          ))}
        </div>

        {/* Secondary Languages (Smaller) */}
        <div className="flex justify-center gap-2 mb-6">
          {SUPPORTED_LANGUAGES.filter(
            (l) => !["lk", "in", "th", "ar"].includes(l.id),
          ).map((lang) => (
            <button
              key={lang.id}
              onClick={() => handleLanguageSelect(lang)}
              className={`px-3 py-1 rounded-full text-xs border ${
                targetLang.id === lang.id
                  ? "bg-construction-orange/20 border-construction-orange text-white"
                  : "bg-construction-gray border-gray-700 text-gray-400"
              }`}
            >
              {lang.flag} {lang.name}
            </button>
          ))}
        </div>

        {/* Status & Visualizer */}
        <div className="flex-1 flex flex-col items-center justify-center relative min-h-[180px]">
          {error && (
            <div className="absolute top-0 w-full bg-red-500/20 border border-red-500 text-red-100 p-3 rounded-lg text-center text-sm mb-4 animate-bounce z-10">
              {error}
            </div>
          )}

          {/* Connection Status Indicator */}
          <div className="mb-4 text-center">
            {isConnecting && (
              <span className="text-construction-yellow animate-pulse font-bold">
                מתחבר למערכת...
              </span>
            )}
            {isConnected && (
              <div className="flex flex-col items-center gap-1">
                <span className="text-green-500 font-bold text-xl tracking-wider uppercase">
                  שיחה פעילה
                </span>
                <span className="text-green-500/70 text-sm">
                  דו-כיווני אוטומטי
                </span>
              </div>
            )}
            {!isConnected && !isConnecting && (
              <span className="text-gray-500 font-medium">
                {!hasApiKey ? "נדרש חיבור חשבון" : "המערכת מוכנה"}
              </span>
            )}
          </div>

          {/* Visualizer */}
          <div className="w-full max-w-xs mb-6">
            <AudioVisualizer isActive={isConnected} volume={audioVolume} />
          </div>

          {/* Active Languages Display - Bidirectional Flow */}
          <div className="flex items-center justify-center gap-8 text-2xl font-bold opacity-90 w-full">
            <div
              className={`text-center transition-all ${isConnected ? "scale-110" : "opacity-50"}`}
            >
              <span className="block text-5xl mb-2">🇮🇱</span>
              <span className="text-sm text-gray-400">עברית</span>
            </div>

            <div className="flex flex-col items-center justify-center text-construction-orange h-16 w-16">
              {isConnected ? (
                <div className="relative">
                  <ArrowLeftRight className="w-10 h-10 animate-pulse" />
                  <div className="absolute inset-0 bg-construction-orange blur-lg opacity-30 animate-pulse"></div>
                </div>
              ) : (
                <ArrowLeftRight className="w-8 h-8 opacity-20" />
              )}
            </div>

            <div
              className={`text-center transition-all ${isConnected ? "scale-110" : "opacity-50"}`}
            >
              <span className="block text-5xl mb-2">{targetLang.flag}</span>
              <span className="text-sm text-gray-400">
                {targetLang.name.split(" ")[0]}
              </span>
            </div>
          </div>
        </div>

        {/* Controls */}
        <div className="mt-auto pb-6 flex flex-col items-center justify-center gap-4">
          {isConnected && (
            <div className="text-xs text-gray-500 animate-pulse">
              לחץ כדי לסיים שיחה
            </div>
          )}

          <button
            onClick={
              isConnected
                ? stopSession
                : hasApiKey
                  ? startSession
                  : handleApiKeySelect
            }
            className={`
              w-24 h-24 rounded-full flex items-center justify-center shadow-[0_0_30px_rgba(0,0,0,0.5)] transition-all transform active:scale-95 border-4
              ${
                isConnected
                  ? "bg-red-600 hover:bg-red-700 border-red-800 animate-pulse-fast"
                  : hasApiKey
                    ? "bg-construction-orange hover:bg-orange-600 border-orange-700"
                    : "bg-gray-700 hover:bg-gray-600 border-gray-600"
              }
            `}
          >
            {isConnected ? (
              <X className="w-10 h-10 text-white" />
            ) : !hasApiKey ? (
              <Key className="w-8 h-8 text-white animate-pulse" />
            ) : (
              <Mic className="w-10 h-10 text-white" />
            )}
          </button>
          {!hasApiKey && !isConnected && (
            <div className="text-xs text-yellow-500 font-bold animate-pulse">
              לחץ לחיבור מפתח API
            </div>
          )}
        </div>

        <div className="text-center text-[10px] text-gray-700 pb-2">
          Gemini 2.5 Flash Native Audio | Bidirectional
        </div>
      </main>
    </div>
  );
};

export default App;
