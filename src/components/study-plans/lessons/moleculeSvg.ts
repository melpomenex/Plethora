import SmilesDrawer from 'smiles-drawer';

function drawStructure(tree: unknown): string {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('width', '400');
  svg.setAttribute('height', '400');
  new SmilesDrawer.SvgDrawer({
    width: 400, height: 400, compactDrawing: false, fontSizeLarge: 11, isomeric: true,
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
  if (!svg.querySelector('line,path,polygon,polyline,text,circle,ellipse')) throw new Error('No molecule marks.');
  const xml = new XMLSerializer().serializeToString(svg);
  if (xml.length > 180_000 || /[=\s,(\x22](?:NaN|[-+]?Infinity)(?=[\s,)\x22])/.test(xml)) throw new Error('Invalid molecule geometry.');
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(xml);
}

// Only consume bundled trusted structure data or a source-verified SMILES record.
// Disconnected components, complex polymers and very large structures use the
// reference depiction instead of drawing a potentially incomplete local figure.
export function canDrawStructure(smiles: string): boolean {
  return /^[A-Za-z0-9()[\]@+%=#$/:\\-]{1,480}$/.test(smiles) &&
    !/[>$*]/.test(smiles) && (smiles.match(/[A-Zbcnops]/g)?.length ?? 0) <= 150;
}

export function drawMoleculeSvg(smiles: string): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!canDrawStructure(smiles)) { reject(new Error('Structure is outside the local renderer limits.')); return; }
    SmilesDrawer.parse(smiles, tree => {
      try { resolve(drawStructure(tree)); } catch (err) { reject(err); }
    }, reject);
  });
}
