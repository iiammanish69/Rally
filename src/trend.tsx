import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import type { Match } from "./game";
export default function Trend({ list, a }: { list: Match[]; a: string }) {
  let wins = 0,
    other = 0;
  const data = list
    .slice()
    .reverse()
    .map((m, i) => {
      if (m.winner === a) wins++;
      else if (m.winner) other++;
      return { match: i + 1, A: wins, B: other };
    });
  return (
    <div>
      <p>Cumulative wins · A (green) / B (grey)</p>
      <ResponsiveContainer width="100%" height={210}>
        <LineChart data={data}>
          <XAxis dataKey="match" />
          <YAxis allowDecimals={false} width={32} />
          <Tooltip />
          <Line dataKey="A" stroke="#83a900" strokeWidth={3} />
          <Line dataKey="B" stroke="#888" strokeWidth={3} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
