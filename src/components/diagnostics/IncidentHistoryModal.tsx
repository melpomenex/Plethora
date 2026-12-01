import React, { useEffect, useState } from "react";
import { WarningCircle, CheckCircle, Clock, X } from "@phosphor-icons/react";
import { getDiagnosticIncidents, type IncidentRecord } from "../../lib/diagnostics/client";

interface IncidentHistoryModalProps {
  open: boolean;
  onClose: () => void;
  initialIncidentId?: string | null;
}

export const IncidentHistoryModal: React.FC<IncidentHistoryModalProps> = ({
  open,
  onClose,
  initialIncidentId,
}) => {
  const [incidents, setIncidents] = useState<IncidentRecord[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(initialIncidentId ?? null);

  useEffect(() => {
    if (!open) return;
    void getDiagnosticIncidents().then((list) => {
      setIncidents(list);
      if (initialIncidentId && list.some((i) => i.incident_id === initialIncidentId)) {
        setSelectedId(initialIncidentId);
      } else if (list.length > 0 && !selectedId) {
        setSelectedId(list[0].incident_id);
      }
    });
  }, [open, initialIncidentId]);

  if (!open) return null;

  const selected = incidents.find((i) => i.incident_id === selectedId) ?? incidents[0] ?? null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true" aria-label="Incident History">
      <div className="flex h-[80vh] w-full max-w-4xl flex-col rounded-xl border border-border bg-card text-card-foreground shadow-2xl">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <div className="flex items-center gap-2">
            <WarningCircle className="h-5 w-5 text-amber-500" aria-hidden="true" />
            <h2 className="text-base font-semibold">Incident History & Timeline</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close incident history"
            className="rounded p-1 hover:bg-muted"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex flex-1 min-h-0">
          <div className="w-72 border-r border-border overflow-y-auto p-2 space-y-1">
            {incidents.length === 0 ? (
              <p className="p-4 text-xs text-muted-foreground">No incidents recorded.</p>
            ) : (
              incidents.map((inc) => (
                <button
                  key={inc.incident_id}
                  type="button"
                  onClick={() => setSelectedId(inc.incident_id)}
                  className={`w-full rounded-lg p-2.5 text-left text-xs transition ${
                    selected?.incident_id === inc.incident_id
                      ? "bg-primary/15 border border-primary/40"
                      : "hover:bg-muted border border-transparent"
                  }`}
                >
                  <div className="font-medium capitalize">{inc.kind.replace(/_/g, " ")}</div>
                  <div className="text-muted-foreground mt-0.5">{new Date(inc.timestamp).toLocaleString()}</div>
                  <div className="mt-1 flex items-center gap-2">
                    <span className="inline-flex items-center gap-1 text-[11px]">
                      {inc.recovered ? (
                        <CheckCircle className="h-3 w-3 text-emerald-500" />
                      ) : (
                        <Clock className="h-3 w-3 text-amber-500" />
                      )}
                      {inc.recovered ? "Recovered" : "Unrecovered"}
                    </span>
                    <span className="text-[11px] text-muted-foreground">{inc.duration_ms}ms</span>
                  </div>
                </button>
              ))
            )}
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {!selected ? (
              <p className="text-sm text-muted-foreground">Select an incident to inspect its timeline.</p>
            ) : (
              <>
                <div className="rounded-lg border border-border bg-background p-3 space-y-1.5 text-xs">
                  <div className="text-sm font-semibold capitalize">{selected.kind.replace(/_/g, " ")}</div>
                  <div><strong>Incident ID:</strong> <code>{selected.incident_id}</code></div>
                  <div><strong>Detection:</strong> {selected.detection_method}</div>
                  <div><strong>Duration:</strong> {selected.duration_ms} ms</div>
                  <div><strong>Uncertainty:</strong> {selected.uncertainty}</div>
                </div>

                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2">
                    Chronological Timeline ({selected.timeline.length} events)
                  </h3>
                  <div className="space-y-1 font-mono text-xs">
                    {selected.timeline.length === 0 ? (
                      <p className="text-muted-foreground">No pre-incident events captured in memory.</p>
                    ) : (
                      selected.timeline.map((ev) => (
                        <div key={ev.event_id} className="rounded border border-border/60 bg-background px-2.5 py-1.5">
                          <span className="text-muted-foreground">{ev.timestamp.slice(11, 23)}</span>{" "}
                          <span className="font-semibold">[{ev.level}]</span>{" "}
                          <span className="text-primary">{ev.subsystem}:{ev.component}</span>{" "}
                          <span>{ev.event}</span>
                          {ev.duration_ms !== undefined && (
                            <span className="text-muted-foreground"> ({ev.duration_ms}ms)</span>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
