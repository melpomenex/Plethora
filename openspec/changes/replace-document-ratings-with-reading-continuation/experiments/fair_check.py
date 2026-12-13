# Every possible phase offset/distribution over up to 4 devices.
from itertools import product
for d in range(1,5):
    for k in range(10):
        n=3*k+2*d+1
        # Min fair turns per device under arbitrary initial offsets = floor(n_i/3)
        def allocations(total, count):
            if count==1:
                yield (total,); return
            for j in range(total+1):
                for tail in allocations(total-j,count-1): yield (j,)+tail
        assert min(sum(i//3 for i in a) for a in allocations(n,d))==k+1
        assert min(sum(i//3 for i in a) for a in allocations(n-1,d))==k
print("PASS 40 bound and tightness checks")
# Failure if all concurrently choose the lane at sum of durable per-device commit counts modulo 3.
c=[0]*3
for r in range(100):
    assert sum(c)%3==0
    c=[x+1 for x in c]
print('PASS reproduced lockstep, zero fair selections out of',sum(c))
