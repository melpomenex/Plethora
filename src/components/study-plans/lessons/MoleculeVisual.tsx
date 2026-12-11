import { useEffect, useState } from 'react';
import SmilesDrawer from 'smiles-drawer';
import type { LessonVisual } from '../../../lib/ai/schemas/lessonVisual';

type Molecule = Extract<LessonVisual, {kind: 'molecule'}>['molecule'];

// Use explicit single/double bonds for skeletal drawings, not aromatic circles.
// These are app-owned structures; model text never becomes source SVG or SMILES.
const structures: Record<Molecule, string> = {
  water: 'O',
  ethanol: 'CCO',
  benzene: 'C1=CC=CC=C1',
  caffeine: 'CN1C(=O)C2=C(N=CN2C)N(C)C1=O',
};

function drawStructure(tree: unknown): string {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('width', '400');
  svg.setAttribute('height', '400');
  new SmilesDrawer.SvgDrawer({
    width: 400, height: 400, compactDrawing: false, fontSizeLarge: 11,
  }).draw(tree, svg, 'light');

  // SmilesDrawer 2.4 positions labels using CSS transforms and global class
  // rules. Native SVG attributes preserve their positions in embedded WebKit
  // and in the detached image, independent of application styles.
  for (const label of svg.querySelectorAll('text.element')) {
    const group = label.parentElement;
    const position = group?.getAttribute('style')?.match(
      /^transform: translateX\((-?[\d.]+(?:e[+-]?\d+)?)px\) translateY\((-?[\d.]+(?:e[+-]?\d+)?)px\)$/i,
    );
    if (position && group) {
      group.setAttribute('transform', `translate(${position[1]} ${position[2]})`);
      group.removeAttribute('style');
    }
    label.setAttribute('font-family', 'Arial, Helvetica, sans-serif');
    label.setAttribute('font-size', '11pt');
    label.setAttribute('font-weight', '600');
  }
  svg.querySelector('style')?.remove();
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(svg));
}

export default function MoleculeVisual({molecule}: {molecule: Molecule}) {
  const [result, setResult] = useState<{molecule: Molecule; url: string | null}>();
  useEffect(() => {
    let live = true;
    const finish = (url: string | null) => { if (live) setResult({molecule, url}); };
    try {
      SmilesDrawer.parse(structures[molecule], tree => {
        try { finish(drawStructure(tree)); } catch { finish(null); }
      }, () => finish(null));
    } catch { finish(null); }
    return () => { live = false; };
  }, [molecule]);
  if (result?.molecule !== molecule) return null;
  if (!result.url) return <p>Could not draw {molecule}.</p>;
  return <div className="vl-molecule">
    <img src={result.url} alt={molecule + ' structural formula'} width={240} height={240}
      onError={() => setResult({molecule, url: null})} />
    <p>{molecule}</p>
  </div>;
}
