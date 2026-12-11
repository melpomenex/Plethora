import { useEffect, useState } from 'react';
import { drawMoleculeSvg } from './moleculeSvg';
import PubChemMoleculeVisual from './PubChemMoleculeVisual';

type Molecule = 'water' | 'ethanol' | 'benzene' | 'caffeine';

// Use explicit single/double bonds for skeletal drawings, not aromatic circles.
// These are app-owned structures; model text never becomes source SVG or SMILES.
const structures: Record<Molecule, string> = {
  water: 'O',
  ethanol: 'CCO',
  benzene: 'C1=CC=CC=C1',
  caffeine: 'CN1C(=O)C2=C(N=CN2C)N(C)C1=O',
};

export function isOfflineMolecule(name: string): boolean {
  return Object.prototype.hasOwnProperty.call(structures, name.toLowerCase());
}

export default function MoleculeVisual({molecule}: {molecule: string}) {
  if (!isOfflineMolecule(molecule)) return <PubChemMoleculeVisual key={molecule} name={molecule}/>;
  return <OfflineMoleculeVisual molecule={molecule.toLowerCase() as Molecule}/>;
}

function OfflineMoleculeVisual({molecule}: {molecule: Molecule}) {
  const [result, setResult] = useState<{molecule: Molecule; url: string | null}>();
  useEffect(() => {
    let live = true;
    const finish = (url: string | null) => { if (live) setResult({molecule, url}); };
    void drawMoleculeSvg(structures[molecule]).then(finish, () => finish(null));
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
