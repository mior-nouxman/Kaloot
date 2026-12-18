import type * as Party from "partykit/server";

interface Player {
  id: string;
  name: string;
  score: number;
  streak: number;
  lastAnswer?: number | null;
  lastCorrect?: boolean;
  lastPoints?: number;
}

interface Question {
  question: string;
  options: string[];
  correctIndex: number;
  timeLimit: number;
}

export default class KalootServer implements Party.Server {
  hostId: string | null = null;
  status: "lobby" | "question" | "results" | "finished" = "lobby";
  players: Map<string, Player> = new Map();
  questions: Question[] = [];
  currentIndex: number = -1;
  questionStartTime: number = 0;
  answersCount: number = 0;
  distribution: number[] = [0, 0, 0, 0];

  constructor(readonly room: Party.Room) {}

  onClose(conn: Party.Connection) {
    if (conn.id === this.hostId) return;
    if (this.status === "lobby") {
      this.players.delete(conn.id);
      this.broadcastHostState();
    }
  }

  onMessage(message: string, sender: Party.Connection) {
    const data = JSON.parse(message);

    // 1. HOST INITIALIZES ROOM
    if (data.type === "HOST_INIT") {
      this.hostId = sender.id;
      this.questions = data.questions || [];
      this.status = "lobby";
      this.currentIndex = -1;
      this.players.clear();
      this.broadcastHostState();
      return;
    }

    // 2. PLAYER JOINS (Limit 500)
    if (data.type === "PLAYER_JOIN") {
      if (this.players.size >= 500) {
        sender.send(JSON.stringify({ type: "ERROR", message: "Room is full (500/500 max)." }));
        return;
      }

      let cleanName = String(data.name || "Player").trim().slice(0, 18);
      // Prevent duplicate names
      const existingNames = new Set(Array.from(this.players.values()).map((p) => p.name.toLowerCase()));
      if (existingNames.has(cleanName.toLowerCase())) {
        cleanName = `${cleanName}_${Math.floor(Math.random() * 99) + 1}`;
      }

      this.players.set(sender.id, {
        id: sender.id,
        name: cleanName,
        score: 0,
        streak: 0,
      });

      sender.send(JSON.stringify({ type: "JOIN_SUCCESS", name: cleanName }));
      this.broadcastHostState();
      return;
    }

    // 3. HOST STARTS / ADVANCES TO NEXT QUESTION
    if (data.type === "NEXT_QUESTION" && sender.id === this.hostId) {
      this.currentIndex++;
      if (this.currentIndex >= this.questions.length) {
        this.status = "finished";
        this.broadcastHostState();
        this.room.broadcast(JSON.stringify({ type: "GAME_FINISHED" }));
        return;
      }

      this.status = "question";
      this.questionStartTime = Date.now();
      this.answersCount = 0;
      this.distribution = [0, 0, 0, 0];

      // Reset per-round state
      for (const p of this.players.values()) {
        p.lastAnswer = null;
        p.lastCorrect = false;
        p.lastPoints = 0;
      }

      const q = this.questions[this.currentIndex];
      // Lightweight payload for phones (saves venue Wi-Fi bandwidth)
      this.room.broadcast(
        JSON.stringify({
          type: "QUESTION_START",
          index: this.currentIndex,
          total: this.questions.length,
          timeLimit: q.timeLimit,
        })
      );
      this.broadcastHostState();
      return;
    }

    // 4. PLAYER SUBMITS ANSWER
    if (data.type === "SUBMIT_ANSWER" && this.status === "question") {
      const player = this.players.get(sender.id);
      if (!player || player.lastAnswer !== null && player.lastAnswer !== undefined) return;

      const choice = Number(data.choice);
      const q = this.questions[this.currentIndex];
      const elapsedSec = (Date.now() - this.questionStartTime) / 1000;
      const isCorrect = choice === q.correctIndex;

      player.lastAnswer = choice;
      player.lastCorrect = isCorrect;
      this.answersCount++;
      if (choice >= 0 && choice <= 3) this.distribution[choice]++;

      if (isCorrect) {
        // Kahoot-style speed formula: 500 base + up to 500 speed bonus
        const ratio = Math.max(0, 1 - elapsedSec / (q.timeLimit || 20));
        const points = Math.round(500 + 500 * ratio);
        player.score += points;
        player.streak++;
        player.lastPoints = points;
      } else {
        player.streak = 0;
        player.lastPoints = 0;
      }

      // Update only the Host (don't flood 500 phones on every tap)
      this.sendToHost({
        type: "ANSWER_COUNT",
        answersCount: this.answersCount,
        totalPlayers: this.players.size,
      });

      // Auto-end round if everyone answered
      if (this.answersCount >= this.players.size && this.players.size > 0) {
        this.endCurrentQuestion();
      }
      return;
    }

    // 5. HOST ENDS TIMER / SHOWS RESULTS
    if (data.type === "SHOW_RESULTS" && sender.id === this.hostId) {
      this.endCurrentQuestion();
      return;
    }
  }

  endCurrentQuestion() {
    this.status = "results";
    const sorted = this.getLeaderboard();

    // Send personalized rank & points to each player
    for (const conn of this.room.getConnections()) {
      if (conn.id === this.hostId) continue;
      const p = this.players.get(conn.id);
      if (!p) continue;
      const rank = sorted.findIndex((item) => item.id === p.id) + 1;
      conn.send(
        JSON.stringify({
          type: "ROUND_RESULT",
          correct: p.lastCorrect || false,
          points: p.lastPoints || 0,
          totalScore: p.score,
          rank,
        })
      );
    }

    this.broadcastHostState();
  }

  getLeaderboard() {
    return Array.from(this.players.values())
      .sort((a, b) => b.score - a.score)
      .map((p) => ({ id: p.id, name: p.name, score: p.score, streak: p.streak }));
  }

  sendToHost(payload: object) {
    if (!this.hostId) return;
    const hostConn = this.room.getConnection(this.hostId);
    if (hostConn) hostConn.send(JSON.stringify(payload));
  }

  broadcastHostState() {
    this.sendToHost({
      type: "HOST_STATE",
      status: this.status,
      totalPlayers: this.players.size,
      currentIndex: this.currentIndex,
      totalQuestions: this.questions.length,
      currentQuestion: this.questions[this.currentIndex] || null,
      answersCount: this.answersCount,
      distribution: this.distribution,
      leaderboard: this.getLeaderboard(),
    });
  }
}
