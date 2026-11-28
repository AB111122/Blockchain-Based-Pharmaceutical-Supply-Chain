import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatDateTime } from "@/lib/utils";

export interface TempPoint {
  tempScaled: number;
  timestamp: string | number;
  locationLabel: string;
  breach: boolean;
}

export function TempChart({
  logs,
  minTempScaled,
  maxTempScaled,
}: {
  logs: TempPoint[];
  minTempScaled: number;
  maxTempScaled: number;
}) {
  const minC = minTempScaled / 10;
  const maxC = maxTempScaled / 10;

  if (!logs.length) {
    return (
      <div className="flex h-56 items-center justify-center rounded-xl border border-dashed border-border text-sm text-muted-foreground">
        No cold-chain temperature readings logged yet.
      </div>
    );
  }

  const data = logs.map((l, idx) => ({
    idx: idx + 1,
    time: formatDateTime(l.timestamp),
    shortTime: new Date(
      typeof l.timestamp === "number" && l.timestamp < 1e12 ? l.timestamp * 1000 : l.timestamp,
    ).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    tempC: Number((l.tempScaled / 10).toFixed(1)),
    location: l.locationLabel,
    breach: l.breach,
  }));

  const temps = data.map((d) => d.tempC);
  const yMin = Math.floor(Math.min(minC, ...temps) - 3);
  const yMax = Math.ceil(Math.max(maxC, ...temps) + 3);

  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 12, right: 18, left: 0, bottom: 8 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" opacity={0.6} />
          <XAxis dataKey="shortTime" stroke="hsl(var(--muted-foreground))" fontSize={11} />
          <YAxis
            domain={[yMin, yMax]}
            unit="°C"
            stroke="hsl(var(--muted-foreground))"
            fontSize={11}
          />
          <Tooltip
            contentStyle={{
              backgroundColor: "hsl(var(--card))",
              borderColor: "hsl(var(--border))",
              borderRadius: "12px",
              fontSize: "12px",
            }}
            formatter={(value: any, _name, item: any) => [
              `${value}°C (${item.payload.breach ? "BREACH" : "Compliant"})`,
              item.payload.location,
            ]}
            labelFormatter={(_label, payload) => payload?.[0]?.payload?.time || ""}
          />
          <ReferenceArea y1={minC} y2={maxC} fill="#10b981" fillOpacity={0.12} />
          <ReferenceLine y={maxC} stroke="#ef4444" strokeDasharray="4 4" label={{ value: `Max ${maxC}°C`, position: "insideTopRight", fill: "#ef4444", fontSize: 11 }} />
          <ReferenceLine y={minC} stroke="#0ea5e9" strokeDasharray="4 4" label={{ value: `Min ${minC}°C`, position: "insideBottomRight", fill: "#0ea5e9", fontSize: 11 }} />
          <Line
            type="monotone"
            dataKey="tempC"
            stroke="hsl(var(--primary))"
            strokeWidth={2.5}
            dot={(props: any) => {
              const { cx, cy, payload } = props;
              return (
                <circle
                  key={`dot-${payload.idx}`}
                  cx={cx}
                  cy={cy}
                  r={payload.breach ? 6 : 4.5}
                  fill={payload.breach ? "#ef4444" : "#0d9488"}
                  stroke="#ffffff"
                  strokeWidth={2}
                />
              );
            }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
