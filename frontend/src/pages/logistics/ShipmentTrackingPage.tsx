import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Cpu, Radio, Thermometer } from "lucide-react";
import { api } from "@/lib/api";
import { getReadProvider, getWriteContracts } from "@/lib/blockchain";
import { useWalletStore } from "@/store/useWalletStore";
import { useTxStore } from "@/store/useTxStore";
import { formatTemp } from "@/lib/utils";
import { Button, Card, Input, Label, Select } from "@/components/ui/primitives";
import { StatusBadge } from "@/components/common/StatusBadge";
import { TempChart } from "@/components/common/TempChart";
import { RouteMap } from "@/components/common/RouteMap";
import { ErrorState, LoadingState } from "@/components/common/StateViews";

const PRESET_CHECKPOINTS = [
  { label: "Boston Cold Hub, MA", lat: 42.3601, lng: -71.0589 },
  { label: "Newark Reefer Depot, NJ", lat: 40.7357, lng: -74.1724 },
  { label: "Chicago Central Transit, IL", lat: 41.8781, lng: -87.6298 },
  { label: "Denver Mountain Relay, CO", lat: 39.7392, lng: -104.9903 },
  { label: "San Francisco Bay Terminal, CA", lat: 37.7749, lng: -122.4194 },
];

export function ShipmentTrackingPage() {
  const [searchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const { signer } = useWalletStore();
  const { executeTx, addToast } = useTxStore();

  const [selectedBatchId, setSelectedBatchId] = useState(searchParams.get("batchId") || "2");
  const [tempC, setTempC] = useState("4.6");
  const [locationLabel, setLocationLabel] = useState("Newark Reefer Depot, NJ");
  const [lat, setLat] = useState("40.7357");
  const [lng, setLng] = useState("-74.1724");
  const [iotSending, setIotSending] = useState(false);

  const { data: batchesData, isLoading: l1 } = useQuery({
    queryKey: ["batches"],
    queryFn: () => api.getBatches(),
  });

  const activeId = selectedBatchId || String(batchesData?.batches?.[0]?.batchId || "1");

  const { data: detailData, isLoading: l2, isError, refetch } = useQuery({
    queryKey: ["batch-detail", activeId],
    queryFn: () => api.getBatchDetail(activeId),
    enabled: Boolean(activeId),
  });

  const batch = detailData?.batch;

  const handleLogCheckpoint = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!signer || !batch) return;

    const latestBlock = await getReadProvider().getBlock("latest");
    const ts = latestBlock ? latestBlock.timestamp : Math.floor(Date.now() / 1000);

    const res = await executeTx(
      `Log Cold-Chain Checkpoint — Batch #${batch.batchId}`,
      async () => {
        const { coldChainMonitor } = await getWriteContracts(signer);
        return coldChainMonitor.logTemperature(
          BigInt(batch.batchId),
          Math.round(Number(tempC) * 10),
          Math.round(Number(lat) * 1e6),
          Math.round(Number(lng) * 1e6),
          locationLabel.trim(),
          ts,
        );
      },
      {
        successMessage: `Temperature ${tempC}°C at ${locationLabel} anchored on ColdChainMonitor.`,
      },
    );

    if (res) {
      await queryClient.invalidateQueries({ queryKey: ["batch-detail", activeId] });
      await queryClient.invalidateQueries({ queryKey: ["batches"] });
      await queryClient.invalidateQueries({ queryKey: ["alerts"] });
    }
  };

  const handleSimulateIot = async (forceBreach = false) => {
    if (!batch) return;
    setIotSending(true);
    try {
      const preset =
        PRESET_CHECKPOINTS[Math.floor(Math.random() * PRESET_CHECKPOINTS.length)];
      const safeMid = (batch.minTemp + batch.maxTemp) / 20;
      const readingC = forceBreach
        ? Number(((batch.maxTemp / 10) + 6.5).toFixed(1))
        : Number((safeMid + (Math.random() - 0.5) * 1.4).toFixed(1));

      const res = await api.sendIotReading({
        batchId: batch.batchId,
        tempC: readingC,
        lat: preset.lat,
        lng: preset.lng,
        locationLabel: forceBreach
          ? `IoT Alert — ${preset.label} (Cooling Fault)`
          : `IoT Sensor — ${preset.label}`,
      });

      addToast({
        type: forceBreach ? "warning" : "success",
        title: forceBreach ? "IoT Breach Anchored On-Chain" : "IoT Telemetry Anchored",
        description: `Sent ${readingC}°C from sensor (${res.txHash.slice(0, 12)}…)`,
      });
      await queryClient.invalidateQueries({ queryKey: ["batch-detail", activeId] });
      await queryClient.invalidateQueries({ queryKey: ["batches"] });
      await queryClient.invalidateQueries({ queryKey: ["alerts"] });
    } catch (err) {
      addToast({
        type: "error",
        title: "IoT Sensor Error",
        description: err instanceof Error ? err.message : "Failed to send IoT tx",
      });
    } finally {
      setIotSending(false);
    }
  };

  if (l1 || l2) return <LoadingState rows={3} />;
  if (isError) return <ErrorState message="Could not load shipment tracking." onRetry={() => void refetch()} />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-foreground">
            Live Shipment & Cold-Chain Tracking
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Monitor GPS route checkpoints, log manual handler readings, or trigger real on-chain
            IoT sensor transmissions.
          </p>
        </div>

        <div className="w-72">
          <Label htmlFor="track-batch">Tracked Batch</Label>
          <Select
            id="track-batch"
            value={activeId}
            onChange={(e) => setSelectedBatchId(e.target.value)}
          >
            {(batchesData?.batches || []).map((b: any) => (
              <option key={b.batchId} value={b.batchId}>
                Batch #{b.batchId} — {b.drug?.name} ({b.status})
              </option>
            ))}
          </Select>
        </div>
      </div>

      {batch && (
        <>
          <Card className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-lg font-bold text-primary">Batch #{batch.batchId}</span>
                <span className="font-bold text-foreground">{batch.drug?.name}</span>
                <StatusBadge status={batch.status} />
              </div>
              <p className="text-xs text-muted-foreground">
                Approved Safe Window:{" "}
                <strong>
                  {formatTemp(batch.minTemp)} – {formatTemp(batch.maxTemp)}
                </strong>{" "}
                • Holder: {batch.ownerInfo?.name}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                variant="secondary"
                disabled={iotSending}
                onClick={() => void handleSimulateIot(false)}
              >
                <Cpu className="h-4 w-4" />
                {iotSending ? "Sending Tx…" : "Simulate IoT Compliant Ping"}
              </Button>
              <Button
                size="sm"
                variant="danger"
                disabled={iotSending}
                onClick={() => void handleSimulateIot(true)}
              >
                <Radio className="h-4 w-4" />
                Simulate IoT Breach Ping
              </Button>
            </div>
          </Card>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card className="space-y-3">
              <h2 className="text-base font-bold text-foreground">Interactive Route Map</h2>
              <RouteMap points={batch.tempLogs || []} />
            </Card>

            <Card className="space-y-3">
              <h2 className="text-base font-bold text-foreground">Temperature Compliance Chart</h2>
              <TempChart
                logs={batch.tempLogs || []}
                minTempScaled={batch.minTemp}
                maxTempScaled={batch.maxTemp}
              />
            </Card>
          </div>

          <Card className="space-y-4">
            <div className="flex items-center gap-2">
              <Thermometer className="h-5 w-5 text-primary" />
              <h2 className="text-base font-bold text-foreground">
                Log Manual Cold-Chain Checkpoint On-Chain
              </h2>
            </div>

            <form onSubmit={handleLogCheckpoint} className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="space-y-1.5">
                <Label htmlFor="cp-temp">Temperature (°C)</Label>
                <Input
                  id="cp-temp"
                  type="number"
                  step="0.1"
                  value={tempC}
                  onChange={(e) => setTempC(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5 lg:col-span-2">
                <Label htmlFor="cp-loc">Checkpoint Location</Label>
                <Input
                  id="cp-loc"
                  value={locationLabel}
                  onChange={(e) => setLocationLabel(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cp-preset">Quick Hub Preset</Label>
                <Select
                  id="cp-preset"
                  onChange={(e) => {
                    const p = PRESET_CHECKPOINTS[Number(e.target.value)];
                    if (p) {
                      setLocationLabel(p.label);
                      setLat(String(p.lat));
                      setLng(String(p.lng));
                    }
                  }}
                >
                  {PRESET_CHECKPOINTS.map((p, idx) => (
                    <option key={p.label} value={idx}>
                      {p.label}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cp-lat">Latitude</Label>
                <Input id="cp-lat" value={lat} onChange={(e) => setLat(e.target.value)} required />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cp-lng">Longitude</Label>
                <Input id="cp-lng" value={lng} onChange={(e) => setLng(e.target.value)} required />
              </div>
              <div className="flex items-end sm:col-span-2">
                <Button type="submit" disabled={!signer} className="w-full sm:w-auto">
                  Anchor Checkpoint On-Chain
                </Button>
              </div>
            </form>
          </Card>
        </>
      )}
    </div>
  );
}
