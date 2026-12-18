'use client';

import { useEffect, useRef, useState, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import PartySocket from 'partysocket';
import { QRCodeSVG } from 'qrcode.react';
import { Download, Users, Play, SkipForward } from 'lucide-react';

const COLORS = ['bg-rose-600', 'bg-blue-600', 'bg-amber-500', 'bg-emerald-600'];

function HostContent() {
  const searchParams = useSearchParams();
  const room = searchParams.get('room') || 'KALOOT';
  const socketRef = useRef<PartySocket | null>(null);
  const [state, setState] = useState<any>(null);
  const [timeLeft, setTimeLeft] = useState(0);
  const [joinUrl, setJoinUrl] = useState('');

  useEffect(() => {
    setJoinUrl(`${window.location.origin}/play?room=${room}`);
    const saved = sessionStorage.getItem('kaloot_quiz');
    const quiz = saved ? JSON.parse(saved) : { questions: [] };

    const ws = new PartySocket({
      host: process.env.NEXT_PUBLIC_PARTYKIT_HOST || '127.0.0.1:1999',
      room,
    });
    socketRef.current = ws;

    ws.onopen = () => {
      ws.send(JSON.stringify({ type: 'HOST_INIT', questions: quiz.questions }));
    };

    ws.onmessage = (evt) => {
      const data = JSON.parse(evt.data);
      if (data.type === 'HOST_STATE') {
        setState(data);
        if (data.status === 'question' && data.currentQuestion) {
          setTimeLeft(data.currentQuestion.timeLimit);
        }
      } else if (data.type === 'ANSWER_COUNT') {
        setState((prev: any) => prev ? { ...prev, answersCount: data.answersCount, totalPlayers: data.totalPlayers } : prev);
      }
    };

    return () => ws.close();
  }, [room]);

  useEffect(() => {
    if (state?.status !== 'question' || timeLeft <= 0) return;
    const t = setTimeout(() => {
      if (timeLeft === 1) {
        socketRef.current?.send(JSON.stringify({ type: 'SHOW_RESULTS' }));
      }
      setTimeLeft((s) => s - 1);
    }, 1000);
    return () => clearTimeout(t);
  }, [state?.status, timeLeft]);

  const exportCSV = () => {
    if (!state?.leaderboard) return;
    const rows = ['Rank,Name,Score', ...state.leaderboard.map((p: any, i: number) => `${i + 1},"${p.name}",${p.score}`)];
    const blob = new Blob([rows.join('\n')], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kaloot-${room}-results.csv`;
    a.click();
  };

  if (!state) return <div className="p-12 text-center text-slate-400">Connecting to Kaloot server...</div>;

  return (
    <main className="min-h-screen flex flex-col justify-between p-8 max-w-6xl mx-auto">
      <div className="flex items-center justify-between">
        <div className="text-2xl font-black text-violet-400">Kaloot</div>
        <div className="flex items-center gap-4">
          <span className="flex items-center gap-2 bg-slate-900 border border-slate-700 px-4 py-2 rounded-full font-bold">
            <Users className="w-4 h-4 text-emerald-400" /> {state.totalPlayers} / 500
          </span>
          <span className="bg-violet-600 px-4 py-2 rounded-full font-black tracking-widest">
            {room}
          </span>
        </div>
      </div>

      {state.status === 'lobby' && (
        <div className="text-center my-auto space-y-6">
          <h1 className="text-5xl font-black">Join with Code: <span className="text-amber-400 tracking-widest">{room}</span></h1>
          <div className="bg-white p-4 rounded-2xl inline-block">
            <QRCodeSVG value={joinUrl} size={220} />
          </div>
          <p className="text-slate-400">{joinUrl}</p>
          <div>
            <button
              onClick={() => socketRef.current?.send(JSON.stringify({ type: 'NEXT_QUESTION' }))}
              className="inline-flex items-center gap-3 bg-emerald-500 hover:bg-emerald-400 text-slate-950 px-10 py-4 rounded-2xl text-2xl font-black transition"
            >
              <Play className="w-7 h-7 fill-current" /> Start Game
            </button>
          </div>
        </div>
      )}

      {state.status === 'question' && state.currentQuestion && (
        <div className="my-auto space-y-8">
          <div className="flex items-center justify-between text-xl font-bold">
            <span className="bg-slate-800 px-5 py-2 rounded-full">
              Q{state.currentIndex + 1} / {state.totalQuestions}
            </span>
            <span className="text-5xl font-black text-amber-400">{timeLeft}s</span>
            <span className="bg-slate-800 px-5 py-2 rounded-full">
              {state.answersCount} / {state.totalPlayers} answered
            </span>
          </div>
          <h2 className="text-4xl font-black text-center leading-tight">{state.currentQuestion.question}</h2>
          <div className="grid grid-cols-2 gap-4">
            {state.currentQuestion.options.map((opt: string, i: number) => (
              <div key={i} className={`${COLORS[i]} p-8 rounded-2xl text-2xl font-bold flex items-center justify-center text-center shadow-lg`}>
                {opt}
              </div>
            ))}
          </div>
        </div>
      )}

      {(state.status === 'results' || state.status === 'finished') && (
        <div className="my-auto space-y-6 max-w-2xl mx-auto w-full">
          <h2 className="text-4xl font-black text-center">
            {state.status === 'finished' ? 'Final Podium' : 'Top 5 Leaderboard'}
          </h2>
          <div className="space-y-3">
            {state.leaderboard.slice(0, 5).map((p: any, i: number) => (
              <div key={p.id} className="flex items-center justify-between bg-slate-900 border border-slate-700 p-4 rounded-xl text-xl font-bold">
                <span><span className="text-amber-400 mr-3">#{i + 1}</span>{p.name}</span>
                <span className="text-emerald-400">{p.score} pts</span>
              </div>
            ))}
          </div>
          <div className="flex justify-center gap-4 pt-4">
            {state.status !== 'finished' ? (
              <button
                onClick={() => socketRef.current?.send(JSON.stringify({ type: 'NEXT_QUESTION' }))}
                className="flex items-center gap-2 bg-violet-600 hover:bg-violet-500 px-8 py-4 rounded-xl text-xl font-black"
              >
                <SkipForward className="w-6 h-6" /> Next Question
              </button>
            ) : (
              <button
                onClick={exportCSV}
                className="flex items-center gap-2 bg-emerald-500 text-slate-950 px-8 py-4 rounded-xl text-xl font-black"
              >
                <Download className="w-6 h-6" /> Export Results CSV
              </button>
            )}
          </div>
        </div>
      )}
    </main>
  );
}

export default function HostPage() {
  return (
    <Suspense fallback={<div className="p-12 text-center">Loading Host...</div>}>
      <HostContent />
    </Suspense>
  );
}
