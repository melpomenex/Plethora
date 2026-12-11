import { useCallback, useSyncExternalStore } from 'react';
import { compoundSourceUrl, findCompounds, readCompoundDiagram, readCompoundSmiles, type Compound } from '../../../lib/chemistry/pubchem';

import { drawMoleculeSvg } from './moleculeSvg';

type View =
  | { stage: 'idle' | 'loading' | 'missing' | 'refine' | 'error' }
  | { stage: 'choices'; items: Compound[] }
  | { stage: 'ready'; item: Compound; image: string; format: 'svg' | 'reference' }
  | { stage: 'imageError'; item: Compound };

const idle: View = { stage: 'idle' };
const entries = new Map<string, View>();
const watchers = new Set<() => void>();
function subscribe(onChange: () => void) {
  watchers.add(onChange);
  return () => { watchers.delete(onChange); };
}
function update(name: string, view: View) {
  entries.delete(name);
  entries.set(name, view);
  if (entries.size > 24) {
    for (const [key, entry] of entries) {
      if (key !== name && entry.stage !== 'loading') { entries.delete(key); break; }
    }
  }
  watchers.forEach(onChange => onChange());
}

async function useReferenceImage(name: string, item: Compound) {
  try {
    const image = await readCompoundDiagram(item.cid);
    update(name, { stage: 'ready', format: 'reference', image, item });
  } catch {
    update(name, { stage: 'imageError', item });
  }
}

async function select(name: string, item: Compound) {
  update(name, { stage: 'loading' });
  try {
    const smiles = await readCompoundSmiles(item.cid);
    const image = await drawMoleculeSvg(smiles);
    update(name, { stage: 'ready', format: 'svg', image, item });
  } catch {
    await useReferenceImage(name, item);
  }
}

async function lookup(name: string) {
  if (entries.get(name)?.stage === 'loading') return;
  update(name, { stage: 'loading' });
  try {
    const result = await findCompounds(name);
    if ('refine' in result) update(name, { stage: 'refine' });
    else if (result.choices.length === 0) update(name, { stage: 'missing' });
    else if (result.choices.length === 1) await select(name, result.choices[0]);
    else update(name, { stage: 'choices', items: result.choices });
  } catch {
    update(name, { stage: 'error' });
  }
}

function Source({ item }: { item: Compound }) {
  return <a href={compoundSourceUrl(item.cid)} target="_blank" rel="noreferrer noopener" className="underline">
    PubChem CID {item.cid}
  </a>;
}

export default function PubChemMoleculeVisual({ name }: { name: string }) {
  const snapshot = useCallback(() => entries.get(name) ?? idle, [name]);
  const view = useSyncExternalStore(subscribe, snapshot, snapshot);
  return <div className="vl-compound vl-molecule" aria-live="polite">
    {view.stage === 'idle' && <>
      <p>Look up <strong>{name}</strong> in PubChem. This sends only the compound name, not your chat or document.</p>
      <button type="button" onClick={() => void lookup(name)}>Look up structure</button>
    </>}
    {view.stage === 'loading' && <p role="status">Fetching the structure from PubChem…</p>}
    {view.stage === 'choices' && <>
      <p>More than one record matches <strong>{name}</strong>. Choose the compound you mean.</p>
      <ul>{view.items.map(item => <li key={item.cid}><button type="button" onClick={() => void select(name, item)}>
        {item.title} · {item.formula} · CID {item.cid}
      </button></li>)}</ul>
    </>}
    {view.stage === 'ready' && <>
      <img src={view.image} alt={view.item.title + ' structural formula'} width={320} height={320}
        onError={() => {
          if (view.format === 'svg') {
            if (entries.get(name) !== view) return;
            update(name, { stage: 'loading' });
            void useReferenceImage(name, view.item);
          } else update(name, { stage: 'imageError', item: view.item });
        }}/>
      <p>{view.item.title} · {view.item.formula} · <Source item={view.item}/>
        {view.format === 'reference' && ' · PubChem reference image'}
      </p>
    </>}
    {view.stage === 'missing' && <p>No exact PubChem match for <strong>{name}</strong>. Try a different name.</p>}
    {view.stage === 'refine' && <p>Too many PubChem records match <strong>{name}</strong>. Try a more specific name, including the isomer or salt if relevant.</p>}
    {view.stage === 'error' && <>
      <p>PubChem is unavailable or the request timed out. The answer text is still available.</p>
      <button type="button" onClick={() => void lookup(name)}>Retry lookup</button>
    </>}
    {view.stage === 'imageError' && <p>No usable structure image for {view.item.title}. <Source item={view.item}/></p>}
  </div>;
}
