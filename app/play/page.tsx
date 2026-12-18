'use client';

import { useState, useRef, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import PartySocket from 'partysocket';

function PlayContent() {
  const searchParams = useSearchParams();
  const [room, setRoom] = useState(searchParams.get('room') || '');
  const [name, setName] = useState('');
  const [screen, setScreen] = useState<'join' | 'waiting' | 'answering' | 'answered' | 'result' | 'finished'>('join');
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState('');
  const socketRef = useRef<PartySocket | null>(null);

  const joinGame = (e: React.FormEvent) => {
    e.preventDefault();
    if (!room || !name) return;
    setError('');

    const ws = new PartySocket({
      host: process.env.NEXT_PUBLIC_PARTYKIT_HOST || '127.0.0.1:1999',
      room: room.trim().toUpperCase(),
    });
    socketRef.current = ws;

    ws.onopen = () => {
      ws.send(JSON.stringify({ type: 'PLAYER_JOIN', name }));
    };

    ws.onmessage = (evt) => {
      const data = JSON.parse(evt.data);
      if (data.type === 'ERROR') { setError(data.message); ws.close(); }
      if (data.type === 'JOIN_SUCCESS') setScreen('waiting');
      if (data.type === 'QUESTION_START') setScreen('answering');
      if (data.type === 'ROUND_RESULT') { setResult(data); setScreen('result'); }
      if (data.type === 'GAME_FINISHED') setScreen('finished');
    };
  };

  const answer = (choice: number) => {
    socketRef.current?.send(JSON.stringify({ type: 'SUBMIT_ANSWER', choice }));
    setScreen('answered');
  };

  return (
    <main className="min-h-screen flex flex-col items-center justify-center p-6">
      {screen === 'join' && (
        <form onSubmit={joinGame} className="w-full max-w-sm bg-slate-900 border border-slate-800 p-8 rounded-2xl space-y-4">
          <h1 className="text-4xl font-black text-center text-violet-400">Kaloot</h1>
          <input
            placeholder="Room Code"
            value={room}
            onChange={(e) => setRoom(e.target.value.toUpperCase())}
            className="w-full bg-slate-800 border border-slate-700 p-4 rounded-xl text-center font-black tracking-widest text-xl uppercase"
          />
          <input
            placeholder="Your Nickname"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={18}
            className="w-full bg-slate-800 border border-slate-700 p-4 rounded-xl text-center font-bold text-lg"
          />
          {error && <p className="text-rose-400 text-sm text-center">{error}</p>}
          <button type="submit" className="w-full bg-violet-600 hover:bg-violet-500 p-4 rounded-xl font-black text-lg">
            Join Game
          </button>
        </form>
      )}

      {screen === 'waiting' && (
        <div className="text-center space-y-3">
          <h2 className="text-3xl font-black text-emerald-400">You&apos;re in!</h2>
          <p className="text-slate-400">See your name on the projector screen?</p>
        </div>
      )}

      {screen === 'answering' && (
        <div className="grid grid-cols-2 gap-4 w-full max-w-md h-[70vh]">
          {['bg-rose-600', 'bg-blue-600', 'bg-amber-500', 'bg-emerald-600'].map((color, i) => (
            <button
              key={i}
              onClick={() => answer(i)}
              className={`${color} active:scale-95 rounded-2xl text-4xl font-black shadow-xl transition`}
            >
              {['▲', '◆', '●', '■'][i]}
            </button>
          ))}
        </div>
      )}

      {screen === 'answered' && (
        <div className="text-center space-y-2">
          <h2 className="text-3xl font-black">Answer locked!</h2>
          <p className="text-slate-400">Waiting for everyone else...</p>
        </div>
      )}

      {screen === 'result' && result && (
        <div className={`w-full max-w-sm p-10 rounded-3xl text-center space-y-4 ${result.correct ? 'bg-emerald-600' : 'bg-rose-600'}`}>
          <h2 className="text-4xl font-black">{result.correct ? 'Correct!' : 'Incorrect'}</h2>
          <p className="text-2xl font-bold">+{result.points} pts</p>
          <p className="text-sm opacity-90">Total: {result.totalScore} pts • Rank #{result.rank}</p>
        </div>
      )}

      {screen === 'finished' && (
        <div className="text-center space-y-3">
          <h2 className="text-4xl font-black text-amber-400">Game Over!</h2>
          <p className="text-slate-300">Check the projector screen for the final podium.</p>
        </div>
      )}
    </main>
  );
}

export default function PlayPage() {
  return (
    <Suspense fallback={<div className="p-12 text-center">Loading...</div>}>
      <PlayContent />
    </Suspense>
  );
}
