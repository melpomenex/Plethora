import { useEffect, useMemo, useRef } from 'react';
import { prepareReaderVisual } from '../../../lib/study-plans/visualLessonSource';
import { SourceVisualLesson } from './SourceVisualLesson';

function isBackdropPoint(event: { currentTarget: HTMLDialogElement; target: EventTarget | null; clientX: number; clientY: number }) {
  if (event.target !== event.currentTarget) return false;
  const bounds = event.currentTarget.getBoundingClientRect();
  return event.clientX < bounds.left || event.clientX >= bounds.right ||
    event.clientY < bounds.top || event.clientY >= bounds.bottom;
}

export function ReaderVisualLessonDialog({ documentId, title, passage, onClose }: {
  documentId:string; title:string; passage:string; onClose:()=>void;
}) {
  const dialog=useRef<HTMLDialogElement>(null);
  const startedOnBackdrop=useRef(false);
  const prepare=useMemo(()=>prepareReaderVisual(documentId,passage),[documentId,passage]);
  useEffect(()=>{
    const el=dialog.current;
    if(!el)return;
    if(!el.open)el.showModal();
    const handleEscape=(event:KeyboardEvent)=>{
      if(event.key!=='Escape'||event.isComposing||!el.open)return;
      const focused=document.activeElement?.closest<HTMLDialogElement>('dialog[open]');
      if(focused&&!el.contains(focused))return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if(event.repeat)return;
      // During a focus transition the browser can target the document body.
      // Consume Escape before reader shortcuts, and always close the open
      // source drawer (or other native child dialog) before its parent.
      const nested=Array.from(el.querySelectorAll<HTMLDialogElement>('dialog[open]')).at(-1);
      (nested??el).close();
    };
    window.addEventListener('keydown',handleEscape,true);
    return()=>window.removeEventListener('keydown',handleEscape,true);
  },[]);
  return <dialog ref={dialog} className="vl-reader-dialog" aria-label="Practice this passage"
    onPointerDown={event=>{startedOnBackdrop.current=event.isPrimary&&event.button===0&&isBackdropPoint(event);}}
    onPointerCancel={()=>{startedOnBackdrop.current=false;}}
    onClick={event=>{
      const dismiss=startedOnBackdrop.current&&isBackdropPoint(event);
      startedOnBackdrop.current=false;
      if(dismiss){event.preventDefault();event.stopPropagation();event.currentTarget.close();}
    }}
    onClose={event=>{if(event.target===event.currentTarget)onClose();}}
  >
    <SourceVisualLesson key={documentId+'\n'+passage} topic={title} preview={passage.trim().slice(0,4000)} passagePractice prepare={prepare} onBack={()=>dialog.current?.close()}/>
  </dialog>;
}
