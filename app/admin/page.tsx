"use client";
import { useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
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
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

const btn = "rounded-lg border px-3 py-2 text-sm font-semibold";

export default function Admin() {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [games, setGames] = useState<Game[]>([]);
  const [now, setNow] = useState(0);
  const [home, setHome] = useState("");
  const [away, setAway] = useState("");

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setReady(true);
    });
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (!session) return;
    const load = async () => {
      const { data } = await supabase
        .from("games")
        .select("*")
        .order("start_time", { ascending: true });
      setGames(data ?? []);
    };
    load();
    const channel = supabase
      .channel("admin-games")
      .on("postgres_changes", { event: "*", schema: "public", table: "games" }, load)
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [session]);

  const login = async () => {
    setError("");
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) setError(error.message);
  };

  const update = async (id: string, fields: Partial<Game>) => {
    const { error } = await supabase.from("games").update(fields).eq("id", id);
    if (error) setError(error.message);
  };

  const addGame = async () => {
    if (!home || !away) return;
    const { error } = await supabase.from("games").insert({
      home_team: home,
      away_team: away,
      status: "scheduled",
      start_time: new Date().toISOString(),
    });
    if (error) setError(error.message);
    setHome("");
    setAway("");
  };

  const removeGame = async (id: string) => {
    if (!window.confirm("Delete this game?")) return;
    await supabase.from("games").delete().eq("id", id);
  };

  const startClock = (g: Game) =>
    update(g.id, {
      clock_running: true,
      clock_updated_at: new Date().toISOString(),
      status: "live",
    });

  const stopClock = (g: Game) =>
    update(g.id, {
      clock_running: false,
      clock_seconds: timeLeft(g, Date.now()),
      clock_updated_at: new Date().toISOString(),
    });

  if (!ready) return <p className="p-4">Loading...</p>;

  if (!session) {
    return (
      <main className="mx-auto max-w-sm p-4">
        <h1 className="mb-4 text-2xl font-bold">Scorekeeper Login</h1>
        <input
          className="mb-2 w-full rounded border bg-transparent p-2"
          placeholder="Email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <input
          className="mb-2 w-full rounded border bg-transparent p-2"
          placeholder="Password"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <button className={btn} onClick={login}>
          Log in
        </button>
        {error && <p className="mt-2 text-red-500">{error}</p>}
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-2xl p-4">
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-2xl font-bold">Scorekeeper</h1>
        <button className={btn} onClick={() => supabase.auth.signOut()}>
          Log out
        </button>
      </div>
      {error && <p className="mb-2 text-red-500">{error}</p>}

      <div className="mb-4 rounded-xl border p-3">
        <p className="mb-2 font-semibold">Add a game</p>
        <div className="flex gap-2">
          <input
            className="w-full rounded border bg-transparent p-2"
            placeholder="Home team"
            value={home}
            onChange={(e) => setHome(e.target.value)}
          />
          <input
            className="w-full rounded border bg-transparent p-2"
            placeholder="Away team"
            value={away}
            onChange={(e) => setAway(e.target.value)}
          />
        </div>
        <button className={`${btn} mt-2`} onClick={addGame}>
          Add game
        </button>
      </div>

      {games.map((g) => (
        <div key={g.id} className="mb-3 rounded-xl border p-3">
          <div className="mb-2 flex justify-between text-sm opacity-70">
            <span>{g.status.toUpperCase()}</span>
            <span>
              Q{g.period} · {fmt(timeLeft(g, now))}
            </span>
          </div>

          {(["home", "away"] as const).map((side) => {
            const name = side === "home" ? g.home_team : g.away_team;
            const key = side === "home" ? "home_score" : "away_score";
            return (
              <div key={side} className="mb-2 flex items-center justify-between">
                <span className="text-lg font-semibold">{name}</span>
                <div className="flex items-center gap-2">
                  <button
                    className={btn}
                    onClick={() => update(g.id, { [key]: Math.max(0, g[key] - 1) })}
                  >
                    −1
                  </button>
                  <span className="w-8 text-center text-xl font-bold">{g[key]}</span>
                  <button
                    className={btn}
                    onClick={() => update(g.id, { [key]: g[key] + 1 })}
                  >
                    +1
                  </button>
                </div>
              </div>
            );
          })}

          <div className="mt-3 flex flex-wrap gap-2">
            {g.clock_running ? (
              <button className={btn} onClick={() => stopClock(g)}>
                Stop clock
              </button>
            ) : (
              <button className={btn} onClick={() => startClock(g)}>
                Start clock
              </button>
            )}
            <button
              className={btn}
              onClick={() =>
                update(g.id, {
                  clock_running: false,
                  clock_seconds: 900,
                  clock_updated_at: new Date().toISOString(),
                })
              }
            >
              Reset clock
            </button>
            <button
              className={btn}
              onClick={() => update(g.id, { period: g.period >= 4 ? 1 : g.period + 1 })}
            >
              Next period
            </button>
            <button
              className={btn}
              onClick={() =>
                update(g.id, {
                  status: "final",
                  clock_running: false,
                  clock_seconds: timeLeft(g, Date.now()),
                })
              }
            >
              Mark final
            </button>
            <button className={btn} onClick={() => removeGame(g.id)}>
              Delete
            </button>
          </div>
        </div>
      ))}
    </main>
  );
}