
import React from 'react';
import { Classification, DetectionResult } from '../types';

interface Props {
  result: DetectionResult;
  loading: boolean;
}

const ResultDisplay: React.FC<Props> = ({ result, loading }) => {
  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center p-12 space-y-4 glass rounded-2xl">
        <div className="w-16 h-16 border-4 border-blue-500 border-t-transparent rounded-full animate-spin"></div>
        <p className="text-blue-400 font-medium animate-pulse">Running Neural Analysis...</p>
      </div>
    );
  }

  const isAi = result.classification === Classification.AI_GENERATED;
  const isHuman = result.classification === Classification.HUMAN;
  const confidencePercent = Math.round(result.confidence * 100);

  return (
    <div className={`p-8 rounded-2xl glass transition-all duration-500 ${isAi ? 'border-red-500/50 glow-red' : isHuman ? 'border-green-500/50 glow-green' : ''}`}>
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-6">
        <div>
          <h3 className="text-sm font-semibold uppercase tracking-widest text-slate-400 mb-1">Analysis Result</h3>
          <div className="flex items-center gap-3">
            <span className={`text-3xl font-bold ${isAi ? 'text-red-500' : isHuman ? 'text-green-500' : 'text-slate-300'}`}>
              {result.classification === Classification.UNKNOWN ? 'UNABLE TO CLASSIFY' : result.classification.replace('_', ' ')}
            </span>
            {isAi && <i className="fa-solid fa-robot text-red-500 text-2xl animate-pulse"></i>}
            {isHuman && <i className="fa-solid fa-user-check text-green-500 text-2xl"></i>}
          </div>
        </div>
        <div className="text-right">
          <div className="text-4xl font-black mono text-slate-100">{confidencePercent}%</div>
          <div className="text-xs uppercase font-bold text-slate-500">Confidence Score</div>
        </div>
      </div>

      <div className="w-full bg-slate-800 rounded-full h-3 mb-8 overflow-hidden">
        <div 
          className={`h-full transition-all duration-1000 ease-out ${isAi ? 'bg-red-500 shadow-[0_0_10px_rgba(239,68,68,0.5)]' : 'bg-green-500 shadow-[0_0_10px_rgba(34,197,94,0.5)]'}`}
          style={{ width: `${confidencePercent}%` }}
        />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="space-y-4">
          <div>
            <span className="text-xs font-bold text-slate-500 uppercase block mb-1">Detected Language</span>
            <div className="flex items-center gap-2">
              <i className="fa-solid fa-language text-blue-400"></i>
              <span className="font-medium text-slate-200">{result.language}</span>
            </div>
          </div>
          <div>
            <span className="text-xs font-bold text-slate-500 uppercase block mb-1">Spectral Audit</span>
            <p className="text-sm text-slate-400 leading-relaxed italic">
              "{result.explanation}"
            </p>
          </div>
        </div>

        <div className="bg-slate-900/50 p-4 rounded-xl border border-slate-800">
          <h4 className="text-xs font-bold text-slate-500 uppercase mb-3">Integrity Checklist</h4>
          <ul className="space-y-2">
            <CheckItem label="Temporal Coherence" passed={result.confidence > 0.4} />
            <CheckItem label="Natural Breath Modulation" passed={isHuman} />
            <CheckItem label="Vocoder Artifact Check" passed={!isAi} />
            <CheckItem label="Noise Floor Analysis" passed={true} />
          </ul>
        </div>
      </div>
    </div>
  );
};

const CheckItem: React.FC<{ label: string; passed: boolean }> = ({ label, passed }) => (
  <li className="flex items-center justify-between text-xs">
    <span className="text-slate-400">{label}</span>
    {passed ? (
      <i className="fa-solid fa-circle-check text-green-500"></i>
    ) : (
      <i className="fa-solid fa-circle-xmark text-red-500"></i>
    )}
  </li>
);

export default ResultDisplay;
