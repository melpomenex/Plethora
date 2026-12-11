import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LessonIllustration } from '../LessonIllustration';

const mock = vi.hoisted(() => ({ find: vi.fn(), read: vi.fn(), smiles: vi.fn() }));
vi.mock('../../../../lib/chemistry/pubchem', async importOriginal => ({
  ...await importOriginal<typeof import('../../../../lib/chemistry/pubchem')>(),
  findCompounds: mock.find,
  readCompoundDiagram: mock.read,
  readCompoundSmiles: mock.smiles,
}));

afterEach(() => { cleanup(); vi.resetAllMocks(); });

describe('molecular illustration in shared lesson and chat renderer', () => {
  it('waits for consent and shares the verified result with an expanded copy', async () => {
    mock.find.mockResolvedValue({choices:[{cid:2244,title:'Aspirin',formula:'C9H8O4'}]});
    mock.smiles.mockResolvedValue('CC(=O)OC1=CC=CC=C1C(=O)O');
    render(<LessonIllustration visual={{kind:'molecule',molecule:'aspirin'}}/>);
    const button = await screen.findByRole('button',{name:'Look up structure'});
    expect(mock.find).not.toHaveBeenCalled();
    expect(screen.getByText(/not your chat or document/)).toBeTruthy();
    fireEvent.click(button);
    await screen.findByRole('img',{name:'Aspirin structural formula'});
    expect(screen.getByRole('link',{name:'PubChem CID 2244'}).getAttribute('href')).toBe('https://pubchem.ncbi.nlm.nih.gov/compound/2244');
    render(<LessonIllustration visual={{kind:'molecule',molecule:'aspirin'}}/>);
    await waitFor(() => expect(screen.getAllByRole('img',{name:'Aspirin structural formula'})).toHaveLength(2));
    expect(mock.find).toHaveBeenCalledExactlyOnceWith('aspirin');
    expect(mock.smiles).toHaveBeenCalledExactlyOnceWith(2244);
    expect(mock.read).not.toHaveBeenCalled();
  });
  it('does not fetch any depiction until the learner chooses among exact matches', async () => {
    mock.find.mockResolvedValue({choices:[
      {cid:612,title:'Lactic Acid',formula:'C3H6O3'},
      {cid:107689,title:'L-Lactic Acid',formula:'C3H6O3'},
    ]});
    mock.smiles.mockResolvedValue('[Na+].[Cl-]');
    mock.read.mockResolvedValue('data:image/png;base64,AAAA');
    render(<LessonIllustration visual={{kind:'molecule',molecule:'lactic acid'}}/>);
    fireEvent.click(await screen.findByRole('button',{name:'Look up structure'}));
    const pick=await screen.findByRole('button',{name:/L-Lactic Acid/});
    expect(mock.read).not.toHaveBeenCalled();
    fireEvent.click(pick);
    await screen.findByRole('img',{name:'L-Lactic Acid structural formula'});
    expect(mock.smiles).toHaveBeenCalledExactlyOnceWith(107689);
    expect(mock.read).toHaveBeenCalledExactlyOnceWith(107689);
    expect(screen.getByText(/PubChem reference image/)).toBeTruthy();
  });
  it('keeps built-in drawings offline',async () => {
    render(<LessonIllustration visual={{kind:'molecule',molecule:'Caffeine'}}/>);
    await screen.findByRole('img',{name:'caffeine structural formula'});
    expect(mock.find).not.toHaveBeenCalled();
    expect(mock.read).not.toHaveBeenCalled();
  });
});
