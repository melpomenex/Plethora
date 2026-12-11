import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { usePaneId, useTabId } from '../../common/Tabs/TabContent';
import { registerOverlayDismissal, resolveOverlayOwner } from '../../../lib/overlayStack';
import './visualLesson.css';

export function VisualLessonFrame({ heading, breadcrumb, source, children }: {
  heading: ReactNode;
  breadcrumb: ReactNode;
  source?: ReactNode;
  children: ReactNode;
}) {
  const [pinned, setPinned] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const paneId = usePaneId();
  const tabId = useTabId();
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const hasSource = Boolean(source);
  useLayoutEffect(() => {
    const drawer = dialog.current;
    if (!drawerOpen || !hasSource || !drawer) return;
    if (!drawer.open) drawer.showModal();
    return registerOverlayDismissal(() => drawer.close(), {
      priority: 101, owner: resolveOverlayOwner(paneId, tabId),
      isEligible: () => drawer.open,
    });
  }, [drawerOpen, hasSource, paneId, tabId]);
  return <section className="visual-lesson">
    <header className="vl-top">
      <div className="vl-heading"><div className="vl-path">{breadcrumb}</div>{heading}</div>
      {source && <div className="vl-tools">
        <button type="button" ref={trigger} onClick={() => setDrawerOpen(true)}>View source</button>
        <button type="button" className="vl-pin" aria-pressed={pinned} onClick={() => setPinned(!pinned)}>{pinned ? 'Unpin source' : 'Pin source'}</button>
      </div>}
    </header>
    <div className={source && pinned ? 'vl-layout vl-with-source' : 'vl-layout'}>
      <div className="vl-content">{children}</div>
      {source && pinned && <aside className="vl-pinned vl-source" aria-label="Source context">{source}</aside>}
    </div>
    {source && <dialog className="vl-drawer" ref={dialog} aria-label="Source context"
      onKeyDown={event => { if (event.key === 'Escape' || event.key === 'Tab') event.stopPropagation(); }}
      onClose={() => { setDrawerOpen(false); trigger.current?.focus(); }}>
      {drawerOpen && <>
        <div className="vl-drawer-head"><strong>Source context</strong><button type="button" autoFocus onClick={() => dialog.current?.close()}>Close</button></div>
        <div className="vl-source">{source}</div>
      </>}
    </dialog>}
  </section>;
}
