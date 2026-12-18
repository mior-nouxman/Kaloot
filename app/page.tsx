'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Upload, Sparkles, Play, Trash2, Users } from 'lucide-react';

export interface QuizQuestion {
  question: string;
  options: string[];
  correctIndex: number;
  timeLimit: number;
}

export default function HomePage() {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [count, setCount] = useState(8);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [title, setTitle] = useState('');
  const [questions, setQuestions] = useState<QuizQuestion[]>([]);

  const handleGenerate = async () => {
    if (!file) return;
    setLoading(true);
    setError('');
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('questionCount', String(count));

      const res = await fetch('/api/generate-quiz', { method: 'POST', body: formData });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Generation failed');

      setTitle(data.title);
      setQuestions(data.questions);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const launchHost = () => {
    const roomCode = Math.random().toString(36).substring(2, 8).toUpperCase();
    sessionStorage.setItem('kaloot_quiz', JSON.stringify({ title, questions, roomCode }));
    router.push(`/host?room=${roomCode}`);
  };

  return (
    <main className="max-w-4xl mx-auto px-6 py-12">
      <div className="flex items-center justify-between mb-10">
        <div>
          <h1 className="text-4xl font-black tracking-tight bg-gradient-to-r from-violet-400 to-fuchsia-400 bg-clip-text text-transparent">
            Kaloot
          </h1>
          <p className="text-slate-400 text-sm mt-1">One-time live quiz • Up to 500 participants</p>
        </div>
        <Link
          href="/play"
          className="flex items-center gap-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 px-5 py-2.5 rounded-xl font-semibold text-sm transition"
        >
          <Users className="w-4 h-4 text-emerald-400" /> Join a Game
        </Link>
      </div>

      {/* Upload Card */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-8 mb-8">
        <label className="flex flex-col items-center justify-center border-2 border-dashed border-slate-700 hover:border-violet-500 rounded-xl p-10 cursor-pointer transition">
          <Upload className="w-10 h-10 text-violet-400 mb-3" />
          <span className="font-semibold text-lg">
            {file ? file.name : 'Upload your slides (.PDF or .PPTX)'}
          </span>
          <span className="text-slate-400 text-sm mt-1">AI will extract text and build MCQs automatically</span>
          <input
            type="file"
            accept=".pdf,.pptx"
            className="hidden"
            onChange={(e) => setFile(e.target.files?.[0] || null)}
          />
        </label>

        <div className="flex flex-wrap items-center justify-between gap-4 mt-6">
          <div className="flex items-center gap-3">
            <label className="text-sm text-slate-300 font-medium">Questions:</label>
            <input
              type="number"
              min={3}
              max={30}
              value={count}
              onChange={(e) => setCount(Number(e.target.value))}
              className="w-20 bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-center font-bold"
            />
          </div>
          <button
            onClick={handleGenerate}
            disabled={!file || loading}
            className="flex items-center gap-2 bg-violet-600 hover:bg-violet-500 disabled:opacity-40 px-6 py-3 rounded-xl font-bold transition"
          >
            <Sparkles className="w-5 h-5" />
            {loading ? 'Reading Slides & Generating...' : 'Generate Kaloot Quiz'}
          </button>
        </div>
        {error && <p className="text-rose-400 text-sm mt-4 font-medium">{error}</p>}
      </div>

      {/* Review & Launch */}
      {questions.length > 0 && (
        <div className="space-y-4">
          <div className="flex items-center justify-between bg-slate-900 border border-slate-800 p-5 rounded-2xl">
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="bg-transparent text-2xl font-bold focus:outline-none w-full mr-4"
            />
            <button
              onClick={launchHost}
              className="flex items-center gap-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 px-6 py-3 rounded-xl font-black whitespace-nowrap transition"
            >
              <Play className="w-5 h-5 fill-current" /> Host Live
            </button>
          </div>

          {questions.map((q, i) => (
            <div key={i} className="bg-slate-900 border border-slate-800 rounded-xl p-5">
              <div className="flex items-start justify-between gap-4 mb-3">
                <p className="font-bold text-lg">
                  <span className="text-violet-400 mr-2">Q{i + 1}.</span>
                  {q.question}
                </p>
                <button
                  onClick={() => setQuestions(questions.filter((_, idx) => idx !== i))}
                  className="text-slate-500 hover:text-rose-400"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {q.options.map((opt, oi) => (
                  <div
                    key={oi}
                    onClick={() => {
                      const updated = [...questions];
                      updated[i].correctIndex = oi;
                      setQuestions(updated);
                    }}
                    className={`p-3 rounded-lg text-sm font-medium cursor-pointer border transition ${
                      q.correctIndex === oi
                        ? 'bg-emerald-500/20 border-emerald-500 text-emerald-300'
                        : 'bg-slate-800/60 border-slate-700 text-slate-300'
                    }`}
                  >
                    {opt}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </main>
  );
}
