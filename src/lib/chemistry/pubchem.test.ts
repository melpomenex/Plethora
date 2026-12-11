import { afterEach, describe, expect, it, vi } from 'vitest';
import { compoundSourceUrl, findCompounds, normalizeMoleculeName, readCompoundDiagram, readCompoundSmiles } from './pubchem';

afterEach(() => vi.unstubAllGlobals());
const json = (value: unknown) => new Response(JSON.stringify(value), { headers: {'content-type':'application/json'} });
const api = 'https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound';
const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jyt8AAAAASUVORK5CYII=';
describe('source-backed compound lookup', () => {
  it('accepts common, stereospecific and Unicode names, not URLs, raw markup or control characters', () => {
    expect(normalizeMoleculeName(' (2R)-2-hydroxypropanoic acid ')).toBe('(2R)-2-hydroxypropanoic acid');
    expect(normalizeMoleculeName('阿司匹林')).toBe('阿司匹林');
    for (const s of ['https://example.com/x','<script>', 'line\nname','C[C@@H](O)C(=O)O', 'a'.repeat(121)]) expect(normalizeMoleculeName(s)).toBeUndefined();
  });
  it('resolves exact names without silently picking one of multiple records', async () => {
    const fetcher = vi.fn().mockResolvedValueOnce(json({IdentifierList:{CID:[1,2,2]}}))
      .mockResolvedValueOnce(json({PropertyTable:{Properties:[
        { CID:2, Title:'Form B', MolecularFormula:'C3H6O3' },
        { CID:1, Title:'Form A', MolecularFormula:'C3H6O3' },
      ]}}));
    vi.stubGlobal('fetch',fetcher);
    expect(await findCompounds('Lactic acid')).toEqual({choices:[
      {cid:1,title:'Form A',formula:'C3H6O3'},{cid:2,title:'Form B',formula:'C3H6O3'},
    ]});
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(fetcher.mock.calls[0][0]).toBe(api+'/name/Lactic%20acid/cids/JSON?name_type=complete');
    expect(fetcher.mock.calls[0][1]).toMatchObject({credentials:'omit',redirect:'error',referrerPolicy:'no-referrer'});
    expect(fetcher.mock.calls[1][0]).toBe(api+'/cid/1,2/property/Title,MolecularFormula/JSON');
  });
  it('distinguishes missing, too broad, partial and HTTP failures', async () => {
    const fetcher = vi.fn()
      .mockResolvedValueOnce(new Response(null,{status:404}))
      .mockResolvedValueOnce(json({IdentifierList:{CID:[1,2,3,4,5,6,7,8,9]}}))
      .mockResolvedValueOnce(json({IdentifierList:{CID:[1,2]}}))
      .mockResolvedValueOnce(json({PropertyTable:{Properties:[{CID:1,Title:'One',MolecularFormula:'H2O'}]}}))
      .mockResolvedValueOnce(new Response(null,{status:429}));
    vi.stubGlobal('fetch',fetcher);
    expect(await findCompounds('nothing')).toEqual({choices:[]});
    expect(await findCompounds('broad')).toEqual({refine:true});
    await expect(findCompounds('incomplete')).rejects.toThrow('Incomplete');
    await expect(findCompounds('busy')).rejects.toThrow('unavailable');
  });
  it('returns stereochemistry only from the matching compound ID', async () => {
    const fetcher = vi.fn()
      .mockResolvedValueOnce(json({PropertyTable:{Properties:[{CID:107689,SMILES:'C[C@@H](C(=O)O)O'}]}}))
      .mockResolvedValueOnce(json({PropertyTable:{Properties:[{CID:500,SMILES:'CC'}]}}));
    vi.stubGlobal('fetch',fetcher);
    expect(await readCompoundSmiles(107689)).toBe('C[C@@H](C(=O)O)O');
    expect(fetcher.mock.calls[0][0]).toBe(api+'/cid/107689/property/SMILES/JSON');
    await expect(readCompoundSmiles(107689)).rejects.toThrow('No verified SMILES');
  });
  it('accepts only bounded PNG data from a numeric CID', async () => {
    const fetcher=vi.fn()
      .mockResolvedValueOnce(new Response(Uint8Array.from(atob(png),c=>c.charCodeAt(0)),{headers:{'content-type':'image/png'}}))
      .mockResolvedValueOnce(new Response('<svg/>',{headers:{'content-type':'image/png'}}))
      .mockResolvedValueOnce(new Response('x',{headers:{'content-type':'image/png','content-length':'900000'}}));
    vi.stubGlobal('fetch',fetcher);
    expect(await readCompoundDiagram(2244)).toBe('data:image/png;base64,'+png);
    expect(fetcher.mock.calls[0][0]).toBe(api+'/cid/2244/PNG?image_size=large');
    await expect(readCompoundDiagram(1)).rejects.toThrow('PNG');
    await expect(readCompoundDiagram(2)).rejects.toThrow('size');
    await expect(readCompoundDiagram(NaN)).rejects.toThrow('ID');
    expect(fetcher).toHaveBeenCalledTimes(3);
    expect(compoundSourceUrl(2244)).toBe('https://pubchem.ncbi.nlm.nih.gov/compound/2244');
  });
});
