
import React, { useState, useRef, useEffect } from 'react';
import { analyzeVoiceSample } from './services/geminiService';
import { Classification, DetectionResult, HistoryItem, SupportedLanguage } from './types';
import ResultDisplay from './components/ResultDisplay';
import AudioVisualizer from './components/AudioVisualizer';
import CustomAudioPlayer from './components/CustomAudioPlayer';

const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'detector' | 'history' | 'about'>('detector');
  const [selectedLang, setSelectedLang] = useState<SupportedLanguage>('Auto-detect');
  const [isRecording, setIsRecording] = useState(false);
  const [recordingBlob, setRecordingBlob] = useState<Blob | null>(null);
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<DetectionResult | null>(null);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [appError, setAppError] = useState<{ message: string; type: 'error' | 'warning' } | null>(null);
  
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  // Initialize history from localStorage
  useEffect(() => {
    const saved = localStorage.getItem('voxguard_history');
    if (saved) setHistory(JSON.parse(saved));
  }, []);

  const saveToHistory = (res: DetectionResult, fileName: string) => {
    const newItem: HistoryItem = {
      id: Date.now().toString(),
      timestamp: Date.now(),
      fileName,
      result: res
    };
    const newHistory = [newItem, ...history].slice(0, 20); // Keep last 20
    setHistory(newHistory);
    localStorage.setItem('voxguard_history', JSON.stringify(newHistory));
  };

  const clearError = () => setAppError(null);

  const startRecording = async () => {
    clearError();
    try {
      const audioStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      setStream(audioStream);
      
      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus') 
        ? 'audio/webm;codecs=opus' 
        : 'audio/ogg;codecs=opus';
        
      const recorder = new MediaRecorder(audioStream, { mimeType });
      mediaRecorderRef.current = recorder;
      chunksRef.current = [];

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };

      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: mimeType });
        setRecordingBlob(blob);
        setUploadedFile(null);
        audioStream.getTracks().forEach(track => track.stop());
        setStream(null);
        setResult(null);
      };

      recorder.start();
      setIsRecording(true);
      setRecordingBlob(null);
    } catch (err: any) {
      console.error("Microphone error:", err);
      let msg = "Could not access microphone.";
      if (err.name === 'NotAllowedError') {
        msg = "Microphone access denied. Please enable microphone permissions in your browser settings and refresh.";
      } else if (err.name === 'NotFoundError') {
        msg = "No microphone found. Please connect a recording device and try again.";
      } else {
        msg = "An error occurred while trying to record. Please ensure no other app is using the microphone.";
      }
      setAppError({ message: msg, type: 'error' });
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
    }
  };

  const validateAudioFile = (file: File) => {
    const validTypes = ['audio/mp3', 'audio/mpeg', 'audio/wav', 'audio/ogg', 'audio/x-wav', 'audio/webm'];
    const maxSize = 20 * 1024 * 1024; // 20MB limit for API stability

    if (!validTypes.includes(file.type) && !file.name.match(/\.(mp3|wav|ogg|webm)$/i)) {
      setAppError({ 
        message: `File type "${file.type || 'unknown'}" is not supported. Please upload a .mp3, .wav, or .ogg file.`, 
        type: 'error' 
      });
      return false;
    }

    if (file.size > maxSize) {
      setAppError({ 
        message: `File is too large (${(file.size / (1024 * 1024)).toFixed(1)}MB). Please upload a sample smaller than 20MB.`, 
        type: 'warning' 
      });
      return false;
    }

    return true;
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    clearError();
    const file = e.target.files?.[0];
    if (file && validateAudioFile(file)) {
      setUploadedFile(file);
      setRecordingBlob(null);
      setResult(null);
    }
  };

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setIsDragging(true);
    } else if (e.type === "dragleave") {
      setIsDragging(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    clearError();
    
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      const file = e.dataTransfer.files[0];
      if (validateAudioFile(file)) {
        setUploadedFile(file);
        setRecordingBlob(null);
        setResult(null);
      }
    }
  };

  const runAnalysis = async () => {
    const audioData = uploadedFile || recordingBlob;
    if (!audioData) return;

    setLoading(true);
    setResult(null);
    clearError();

    const reader = new FileReader();
    reader.onerror = () => {
      setAppError({ message: "Failed to read the audio file. It might be corrupted.", type: 'error' });
      setLoading(false);
    };

    reader.onloadend = async () => {
      try {
        const base64String = (reader.result as string).split(',')[1];
        const res = await analyzeVoiceSample(base64String, audioData.type, selectedLang);
        
        if (res.classification === Classification.UNKNOWN && res.explanation.includes("Analysis failed")) {
           setAppError({ message: "The analysis engine encountered an issue. Try a different audio format or a shorter sample.", type: 'warning' });
        }

        setResult(res);
        saveToHistory(res, uploadedFile ? uploadedFile.name : `Live Recording ${new Date().toLocaleTimeString()}`);
      } catch (err) {
        setAppError({ message: "A network error occurred during analysis. Please check your connection and try again.", type: 'error' });
      } finally {
        setLoading(false);
      }
    };
    reader.readAsDataURL(audioData);
  };

  const languages: SupportedLanguage[] = ['Auto-detect', 'English', 'Hindi', 'Tamil', 'Telugu', 'Malayalam'];

  return (
    <div className="flex h-screen overflow-hidden">
      {/* Sidebar */}
      <aside className="w-20 md:w-64 bg-slate-950 border-r border-slate-800 flex flex-col items-center md:items-stretch transition-all duration-300">
        <div className="p-6 flex items-center gap-3">
          <div className="w-10 h-10 bg-blue-600 rounded-xl flex items-center justify-center glow-blue">
            <i className="fa-solid fa-shield-halved text-white text-xl"></i>
          </div>
          <h1 className="hidden md:block text-xl font-bold tracking-tight bg-gradient-to-r from-blue-400 to-indigo-400 bg-clip-text text-transparent">VoxGuard</h1>
        </div>

        <nav className="flex-1 mt-6 px-3 space-y-1">
          <SidebarLink 
            active={activeTab === 'detector'} 
            onClick={() => setActiveTab('detector')}
            icon="fa-microscope"
            label="Detector"
          />
          <SidebarLink 
            active={activeTab === 'history'} 
            onClick={() => setActiveTab('history')}
            icon="fa-clock-rotate-left"
            label="History"
          />
          <SidebarLink 
            active={activeTab === 'about'} 
            onClick={() => setActiveTab('about')}
            icon="fa-circle-info"
            label="Methodology"
          />
        </nav>

        <div className="p-4 border-t border-slate-900 hidden md:block">
          <div className="glass rounded-lg p-3 text-[10px] text-slate-500 uppercase font-black tracking-widest">
            v2.7 Engine Active
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 overflow-y-auto bg-[#020617] relative">
        {/* Header */}
        <header className="sticky top-0 z-10 glass border-b border-white/5 px-8 py-4 flex justify-between items-center">
          <div className="flex items-center gap-2">
            <span className="text-slate-400 text-sm">Workspace</span>
            <i className="fa-solid fa-chevron-right text-[10px] text-slate-600"></i>
            <span className="text-slate-100 font-semibold capitalize">{activeTab}</span>
          </div>
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2 bg-slate-900/50 px-3 py-1.5 rounded-full border border-white/5">
              <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse"></span>
              <span className="text-xs font-medium text-slate-300">System Ready</span>
            </div>
          </div>
        </header>

        <div className="max-w-5xl mx-auto p-8">
          {/* Error Alert */}
          {appError && (
            <div className={`mb-8 p-4 rounded-xl border flex items-start gap-3 animate-in fade-in slide-in-from-top-4 duration-300 ${
              appError.type === 'error' ? 'bg-red-500/10 border-red-500/30 text-red-400' : 'bg-yellow-500/10 border-yellow-500/30 text-yellow-400'
            }`}>
              <i className={`fa-solid ${appError.type === 'error' ? 'fa-circle-exclamation' : 'fa-triangle-exclamation'} mt-0.5`}></i>
              <div className="flex-1">
                <p className="text-sm font-medium">{appError.message}</p>
              </div>
              <button onClick={clearError} className="hover:opacity-70 transition-opacity">
                <i className="fa-solid fa-xmark"></i>
              </button>
            </div>
          )}

          {activeTab === 'detector' && (
            <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
              <section>
                <h2 className="text-2xl font-bold mb-2">Speech Forensics</h2>
                <p className="text-slate-400">Deploy advanced neural fingerprinting to distinguish between synthetic and authentic speech patterns.</p>
              </section>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
                {/* Inputs */}
                <div className="lg:col-span-5 space-y-6">
                  <div className="glass p-6 rounded-2xl space-y-6">
                    <div>
                      <label className="block text-xs font-bold text-slate-500 uppercase mb-3">Target Language</label>
                      <div className="grid grid-cols-3 gap-2">
                        {languages.map(lang => (
                          <button
                            key={lang}
                            onClick={() => setSelectedLang(lang)}
                            className={`px-2 py-2 rounded-lg text-xs font-medium border transition-all ${
                              selectedLang === lang 
                                ? 'bg-blue-600 border-blue-400 text-white shadow-lg' 
                                : 'bg-slate-900 border-slate-700 text-slate-400 hover:border-slate-500'
                            }`}
                          >
                            {lang}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-4">
                      <label className="block text-xs font-bold text-slate-500 uppercase">Input Stream</label>
                      
                      {/* Recording UI */}
                      <div className="bg-slate-950/50 p-4 rounded-xl border border-white/5 space-y-4">
                        <div className="flex items-center justify-between">
                          <span className="text-xs text-slate-400">Live Recording</span>
                          {isRecording && <span className="text-[10px] text-red-500 font-bold animate-pulse">● REC</span>}
                        </div>
                        
                        <AudioVisualizer stream={stream} isRecording={isRecording} />

                        <div className="flex gap-2">
                          {!isRecording ? (
                            <button 
                              onClick={startRecording}
                              className="flex-1 bg-slate-900 hover:bg-slate-800 text-slate-200 py-3 rounded-xl border border-slate-700 flex items-center justify-center gap-2 transition-colors"
                            >
                              <i className="fa-solid fa-microphone text-blue-400"></i>
                              Record Sample
                            </button>
                          ) : (
                            <button 
                              onClick={stopRecording}
                              className="flex-1 bg-red-600/20 hover:bg-red-600/30 text-red-400 py-3 rounded-xl border border-red-500/30 flex items-center justify-center gap-2 transition-colors"
                            >
                              <i className="fa-solid fa-stop"></i>
                              Stop Recording
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="relative">
                        <div className="absolute inset-0 flex items-center"><span className="w-full border-t border-slate-800"></span></div>
                        <div className="relative flex justify-center text-xs uppercase"><span className="bg-slate-950 px-2 text-slate-600">or upload</span></div>
                      </div>

                      {/* File Upload UI */}
                      <div 
                        className="group relative"
                        onDragEnter={handleDrag}
                        onDragLeave={handleDrag}
                        onDragOver={handleDrag}
                        onDrop={handleDrop}
                      >
                        <input 
                          type="file" 
                          accept="audio/mp3,audio/mpeg,audio/wav,audio/ogg,audio/x-wav,audio/webm" 
                          onChange={handleFileUpload}
                          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-20"
                        />
                        <div className={`p-8 border-2 border-dashed rounded-xl flex flex-col items-center justify-center gap-2 transition-all duration-300 ${
                          isDragging 
                            ? 'border-blue-400 bg-blue-600/10 scale-[1.02] glow-blue' 
                            : uploadedFile 
                              ? 'border-blue-500 bg-blue-500/5' 
                              : 'border-slate-800 hover:border-slate-600'
                        }`}>
                          <i className={`fa-solid ${isDragging ? 'fa-arrow-down-long animate-bounce' : 'fa-cloud-arrow-up'} text-2xl ${isDragging || uploadedFile ? 'text-blue-500' : 'text-slate-600'}`}></i>
                          <p className="text-sm font-medium text-slate-400 text-center pointer-events-none">
                            {isDragging 
                              ? 'Drop Audio Sample Now' 
                              : uploadedFile 
                                ? uploadedFile.name 
                                : 'Drop voice sample (.mp3, .wav, .ogg)'}
                          </p>
                          <p className="text-[10px] text-slate-500 pointer-events-none">Supports WAV, OGG, and MP3 formats</p>
                        </div>
                      </div>
                    </div>

                    {/* Preview Section */}
                    {(recordingBlob || uploadedFile) && !isRecording && (
                      <div className="space-y-2">
                        <label className="block text-xs font-bold text-slate-500 uppercase tracking-widest">Sample Preview</label>
                        <CustomAudioPlayer audioBlob={recordingBlob || uploadedFile} />
                      </div>
                    )}

                    <button 
                      onClick={runAnalysis}
                      disabled={loading || (!uploadedFile && !recordingBlob)}
                      className={`w-full py-4 rounded-xl font-bold flex items-center justify-center gap-3 shadow-xl transition-all ${
                        loading || (!uploadedFile && !recordingBlob) 
                        ? 'bg-slate-800 text-slate-500 cursor-not-allowed' 
                        : 'bg-blue-600 hover:bg-blue-500 text-white glow-blue scale-[1.02] active:scale-95'
                      }`}
                    >
                      {loading ? (
                        <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                      ) : (
                        <i className="fa-solid fa-bolt-lightning"></i>
                      )}
                      Execute Deep Analysis
                    </button>
                  </div>
                </div>

                {/* Results Section */}
                <div className="lg:col-span-7">
                  {result || loading ? (
                    <div className="animate-in fade-in zoom-in-95 duration-500">
                      <ResultDisplay result={result || { classification: Classification.UNKNOWN, confidence: 0, language: '', explanation: '' }} loading={loading} />
                    </div>
                  ) : (
                    <div className="h-full min-h-[400px] glass rounded-2xl flex flex-col items-center justify-center p-12 text-center border-dashed">
                      <div className="w-20 h-20 bg-slate-900 rounded-full flex items-center justify-center mb-6">
                        <i className="fa-solid fa-fingerprint text-slate-700 text-4xl"></i>
                      </div>
                      <h3 className="text-xl font-semibold text-slate-300 mb-2">Awaiting Sample</h3>
                      <p className="text-slate-500 max-w-sm">Provide an audio recording or upload a file to begin real-time neural classification.</p>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'history' && (
            <div className="space-y-6 animate-in fade-in slide-in-from-right-4 duration-500">
              <div className="flex justify-between items-end">
                <section>
                  <h2 className="text-2xl font-bold mb-2">Audit Logs</h2>
                  <p className="text-slate-400">Previous detection sessions and forensic results.</p>
                </section>
                <button 
                  onClick={() => { setHistory([]); localStorage.removeItem('voxguard_history'); }}
                  className="text-xs text-red-500 hover:underline flex items-center gap-1"
                >
                  <i className="fa-solid fa-trash-can"></i> Clear History
                </button>
              </div>

              {history.length === 0 ? (
                <div className="glass rounded-2xl p-12 text-center">
                  <p className="text-slate-500">No detection logs found.</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {history.map(item => (
                    <div key={item.id} className="glass p-5 rounded-xl flex flex-col md:flex-row items-start md:items-center justify-between gap-4 border-white/5 hover:border-white/10 transition-colors">
                      <div className="flex items-center gap-4">
                        <div className={`w-12 h-12 rounded-lg flex items-center justify-center ${item.result.classification === Classification.AI_GENERATED ? 'bg-red-500/10 text-red-500' : 'bg-green-500/10 text-green-500'}`}>
                          <i className={`fa-solid ${item.result.classification === Classification.AI_GENERATED ? 'fa-robot' : 'fa-user'}`}></i>
                        </div>
                        <div>
                          <h4 className="font-semibold text-slate-200 truncate max-w-[200px]">{item.fileName}</h4>
                          <p className="text-xs text-slate-500">{new Date(item.timestamp).toLocaleString()}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-6 w-full md:w-auto">
                        <div className="text-right">
                          <div className={`text-sm font-bold ${item.result.classification === Classification.AI_GENERATED ? 'text-red-500' : 'text-green-500'}`}>
                            {item.result.classification.replace('_', ' ')}
                          </div>
                          <div className="text-[10px] text-slate-500 uppercase font-bold">{item.result.language}</div>
                        </div>
                        <div className="bg-slate-900 px-3 py-1 rounded-full border border-white/5">
                          <span className="text-sm mono text-blue-400 font-bold">{Math.round(item.result.confidence * 100)}%</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'about' && (
            <div className="space-y-8 animate-in fade-in slide-in-from-left-4 duration-500">
              <section>
                <h2 className="text-2xl font-bold mb-4">Detection Methodology</h2>
                <div className="prose prose-invert max-w-none text-slate-400 space-y-6">
                  <p>
                    VoxGuard utilizes a multi-layered neural analysis engine to identify markers of synthetic speech. 
                    Unlike traditional spectral analysis, our engine evaluates the biological nuances of human phonation.
                  </p>
                  
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-8">
                    <div className="glass p-6 rounded-2xl border-l-4 border-blue-500">
                      <h4 className="text-slate-100 font-bold mb-2">Feature Extraction</h4>
                      <p className="text-sm">We analyze Mel-frequency cepstral coefficients (MFCCs) and raw wave characteristics to find discontinuities that occur when AI models "glue" phonemes together.</p>
                    </div>
                    <div className="glass p-6 rounded-2xl border-l-4 border-purple-500">
                      <h4 className="text-slate-100 font-bold mb-2">Prosody Check</h4>
                      <p className="text-sm">Human speech has natural micro-variations in pitch and timing (jitter and shimmer) that AI models often simplify or perfectly regularize.</p>
                    </div>
                  </div>

                  <div className="bg-blue-600/10 border border-blue-500/20 p-6 rounded-2xl">
                    <h4 className="text-blue-400 font-bold mb-2 flex items-center gap-2">
                      <i className="fa-solid fa-globe"></i>
                      Linguistic Support
                    </h4>
                    <p className="text-sm text-slate-300">
                      The system is optimized for high-precision detection across the following linguistic datasets:
                      <span className="block mt-2 font-mono text-xs text-blue-200">Tamil, Hindi, English, Malayalam, Telugu</span>
                    </p>
                  </div>
                </div>
              </section>
            </div>
          )}
        </div>
      </main>
    </div>
  );
};

interface SidebarLinkProps {
  active: boolean;
  onClick: () => void;
  icon: string;
  label: string;
}

const SidebarLink: React.FC<SidebarLinkProps> = ({ active, onClick, icon, label }) => (
  <button 
    onClick={onClick}
    className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all ${
      active 
      ? 'bg-blue-600/10 text-blue-400 border border-blue-500/20' 
      : 'text-slate-500 hover:text-slate-300 hover:bg-slate-900'
    }`}
  >
    <i className={`fa-solid ${icon} text-lg`}></i>
    <span className="hidden md:block font-medium">{label}</span>
  </button>
);

export default App;
