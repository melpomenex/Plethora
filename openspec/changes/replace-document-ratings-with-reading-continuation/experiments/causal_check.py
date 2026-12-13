"""Independent design counterexample. Run python3 causal_check.py."""
from itertools import permutations
# Example concurrent A manual and B automatic, then C automatic observing A.
# Concurrent manual wins, concurrent automatic ties ordered B ahead of C.
ancestors={'A':set(),'B':set(),'C':{'A'}}
preference={'A':3,'B':2,'C':1}
def reduce_heads(ops):
    return set(ops).difference(*(ancestors[op] for op in ops))
def winner(ops):
    return max(ops,key=preference.get)
def fold(ops,lossy=False):
    heads=set()
    for op in ops:
        heads=reduce_heads(heads|{op})
        if lossy:
            heads={winner(heads)}
    return winner(heads)
if __name__=='__main__':
    cases=set(permutations('ABCC'))
    lossless={fold(seq) for seq in cases}
    lossy={fold(seq,True) for seq in cases}
    assert lossless=={'B'} and len(lossy)>1
    print(f'{len(cases)} orders (includes duplicate C). Retaining causal heads yields B. Winner-only yields {sorted(lossy)}.')
