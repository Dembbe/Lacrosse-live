"use client";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

type Game = {
  id: string;
  home_team: string;
  away_team: string;
  home_score: number;
  away_score: number;
  period: number;
  clock_seconds: number;
  clock_running: boolean;
  clock_updated_at: string;
  status: string;
};

function timeLeft(g: Game, now: number) {
  if (!g.clock_running || now === 0) return g.clock_seconds;
  const elapsed = (now - new Date(g.clock_updated_at).getTime()) / 1000;
  return Math.max(0, Math.floor(g.clock_seconds - elapsed));
}

function fmt(s: number) {
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, "0")}`;
}

export default function Home() {
  const [games, setGames] = useState<Game[]>([]);
  const [now, setNow] = useState(0);

  useEffect(() => {
     setNow(Date.now());
     const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    const load = async () => {
      const { data } = await supabase
        .from("games")
        .select("*")
        .order("start_time", { ascending: true });
      setGames(data ?? []);
    };
    load();
    const channel = supabase
      .channel("games-live")
      .on("postgres_changes", { event: "*", schema: "public", table: "games" }, load)
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  return (
    <main className="mx-auto max-w-2xl p-4">
      <h1 className="mb-4 text-2xl font-bold">Lacrosse Live Scores</h1>
      {games.length === 0 && <p>No games yet.</p>}
      {games.map((g) => (
        <div key={g.id} className="mb-3 rounded-xl border p-4">
          <div className="mb-2 flex justify-between text-sm opacity-70">
            <span>{g.status === "live" ? "🔴 LIVE" : g.status.toUpperCase()}</span>
            <span>
              Q{g.period} · {fmt(timeLeft(g, now))}
            </span>
          </div>
          <div className="flex justify-between text-xl font-semibold">
            <span>{g.home_team}</span>
            <span>{g.home_score}</span>
          </div>
          <div className="flex justify-between text-xl font-semibold">
            <span>{g.away_team}</span>
            <span>{g.away_score}</span>
          </div>
        </div>
      ))}
    </main>
  );
}