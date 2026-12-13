"""Python 3.11+, stdlib. Run python3 compare.py > results.csv"""
import json, os, csv, random, sys, statistics as st
from time import perf_counter
from math import ceil
def pct(a,p):
    return sorted(a)[ceil(p*len(a))-1] if a else '-'

def trial(case,n,cap,policy):
    rng=random.Random(731)
    # Optional trace for differential testing. Only E models the shipping policy.
    trace = os.environ.get("READING_REPLAY") if policy == "E" else None
    if trace:
        output = open(os.path.join(trace, case+".jsonl"),"w")
        def emit(*args):
            print(json.dumps(args,separators=(",",":")),file=output)
    docs=[]
    def add(day):
        i=len(docs)
        priority=100 if i==0 or case=="saturated" else rng.choice([10,30,50,70,90])
        # id,priority,due,ticket,passes,first,done,skipUntil,resume,quietUntil,deferrals,lastOffer,born
        docs.append([i,priority,day,clock+1 if day else i,0,None,None,0,None,0,0,None,day])
    for _ in range(n): add(0)
    if trace: emit("start",cap,[d[1] for d in docs])
    clock=n
    gaps=[]; repeats=actions=errors=offers=0
    phases=[0,0]; recovery=set(); churn=[]; duplicate=0
    for day in range(90):
        if case=="inflow" and day:
            for _ in range(30): add(day); clock+=1
            if trace: emit("import",day,[d[1] for d in docs[-30:]])

        if case=="break" and 8<=day<36 or case=="casual" and rng.random()<.6: continue
        if trace: emit("day",day)
        if case=="ahead" and day%2 and docs[0][6] is None:
            docs[0][2]=max(day+4,docs[0][2]); actions+=1 # intentionally set a date
            docs[0][4]+=1 # extra manual pass preserving gate
            if docs[0][4]>=20: docs[0][6]=day
            if trace: emit("ahead",docs[0][2],docs[0][6] is not None)
        eligible=[d for d in docs if d[6] is None and max(d[2],d[7])<=day]
        adaptive=policy.startswith('E')
        priority=sorted([d for d in eligible if d[9]<=day],key=lambda d:(-d[1],d[3],d[0]),reverse=True)
        fair=sorted(eligible,key=lambda d:(d[2] if policy=="old" else d[3],d[0]), reverse=True)
        resume=sorted([d for d in priority if d[8]!=None],key=lambda d:(d[2],d[8],d[0]),reverse=True)
        if priority:
            before={d[0] for d in priority[-10:]}
            # perturb one rotating priority candidate by one point
            j=day%len(priority)
            after={d[0] for d in sorted(priority,key=lambda d:(-min(100,d[1]+(d is priority[j])),d[3],d[0]))[:10]}
            churn.append(len(before-after))
        seen=set()
        for slot in range(cap):
            device=int(case=="devices" and day%2)
            cycle=dict(old="PPPF",D="PPPF",E4="RPFP",E="RFP",E0="RFP").get(policy,"P")
            lane=cycle[phases[device]%len(cycle)]
            for q in ([resume,priority,fair] if lane=='R' else [fair] if lane=='F' else [priority,fair]):
                while q and q[-1][0] in seen:q.pop()
                if q:break
            if not q:break
            d=q.pop(); i=d[0];seen.add(i)
            if case=='devices' and slot==0 and day%5==0:
                duplicate+=1 # simultaneous first activation on stale peer, same cached proposal
                phases[1-device]+=1
            phases[device]+=1; offers+=1
            clock+=1; d[3]=clock; d[8]=None
            if d[5] is None:d[5]=day
            if case=='break' and day==36: recovery.add(i)
            if (case=="skips" and d[1]>=70) or (case!="one" and i%13==6):
                repeats+=int(d[11]!=None)
                d[7]=day+1
                if adaptive and policy!='E0':d[9]=day+7
            elif case!="one" and i%11==3 and d[10]<3:
                d[10]+=1; actions+=1 # deliberate "later without a pass", no date chosen
                wait=2**(d[10]-1) if policy=='C' else 1
                errors+=int(wait!=1);d[2]=day+wait
                if adaptive:d[8]=clock
            else:
                if d[4] and d[11]!=None and i<4:gaps.append(day-d[11])
                d[4]+=1;d[10]=0
                if d[4]>=(20 if i<4 else 3):d[6]=day
                else:
                    wait=[1,2,4,7][min(3,d[4]-1)] if policy=='B' else 1
                    d[2]=day+wait;errors+=int(wait!=1)
                    if adaptive:d[8]=clock
            d[11]=day
            if trace: emit("offer",i,d[2],d[7],d[8],d[9],d[6] is not None)
        if trace: emit("end",len(seen))
    if trace: output.close()
    def latency(high):
        return pct([(90 if d[5] is None else d[5])-d[12] for d in docs if (d[1]>=70)==high],.9)
    return [case,policy,len(docs),offers,pct(gaps,.9),docs[0][6] if docs[0][6]!=None else '-',sum(d[6]!=None for d in docs),latency(True),latency(False),sum(d[5]==None for d in docs),repeats,actions,errors,round(st.mean(churn or [0]),4),len(recovery),duplicate]

if __name__=='__main__':
    w=csv.writer(sys.stdout,lineterminator='\n')
    w.writerow('case policy n offers gap90 finish0 finished high90 low90 unseen repeatSkips overrides nonTomorrow churn recovery duplicates'.split())
    for name,n,c in [('one',1,1),('books',10,3),('student',100,6),('research',10000,20),('casual',100,3),('active',1000,60),('break',1000,8),('skips',100,5),('inflow',100,8),('saturated',1000,4),('ahead',100,4),('devices',100,4)]:
        for p in 'A B C old D E0 E4 E'.split():w.writerow(trial(name,n,c,p))
    for p in 'A B C old D E0 E4 E'.split():
        t=perf_counter(); row=trial("scale",100000,10,p)
        w.writerow(row);print(p,round(perf_counter()-t,3),'seconds',file=sys.stderr)
