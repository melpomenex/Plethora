import { Cube } from "@phosphor-icons/react";
import { Component, lazy, Suspense, useEffect, useId, useState, useMemo, type ReactNode } from "react";
import { useI18n } from "../../lib/i18n";
import type { Scene } from "../../lib/visuals/three/types";
import "./visualDiagram.css";

const InlineSpatialViewer = lazy(() => import("./InlineSpatialViewer"));

class SpatialBoundary extends Component<{ children: ReactNode; fallback: string }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    return this.state.failed ? <p role="status">{this.props.fallback}</p> : this.props.children;
  }
}

export function InlineSpatialDisclosure({ demoId, rawScene }: { demoId?: string; rawScene?: string }) {
  const { t } = useI18n();
  const region = useId();
  const [open, setOpen] = useState(false);
  const [decoder,setDecoder]=useState<typeof import("../../lib/visuals/three/answer")>();
  useEffect(()=>{
    if(!rawScene||decoder)return;
    let active=true;
    void import("../../lib/visuals/three/answer").then(module=>{if(active)setDecoder(module);}).catch(()=>{});
    return ()=>{active=false;};
  },[rawScene,decoder]);
  const decoded=useMemo(()=>{
    if(!rawScene||!decoder)return {};
    try{return {scene:decoder.decodeInline(rawScene)};}
    catch{
      return {error:true};
    }
  },[rawScene,decoder]);
  const scene=decoded.scene;
  const label = t("assistant.showMeDiagram");
  if (!demoId && !scene) {
    return decoded.error
      ? <p role="status" className="text-xs text-muted-foreground">{t("assistant.spatialUnavailable")}</p>
      : null;
  }

  return (
    <div className="uv-show-me">
      <button type="button" className="uv-show-me-trigger" aria-label={label}
        aria-expanded={open} aria-controls={region} onClick={() => setOpen(value => !value)}>
        <Cube size={17} aria-hidden="true" />
        <span className="uv-show-me-label" aria-hidden="true">{label}</span>
      </button>
      <div id={region} hidden={!open}>
        {open && <SpatialBoundary fallback={t("assistant.spatialUnavailable")}><Suspense fallback={<p role="status">{t("assistant.spatialLoading")}</p>}>
          <InlineSpatialViewer demoId={demoId} customScene={scene} />
        </Suspense></SpatialBoundary>}
      </div>
    </div>
  );
}
