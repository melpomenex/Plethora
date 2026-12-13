// Synthetic experiment only. Unique ticket t, priority p, gate g, resume r, quiet q.
fn main() {
    for seed in 0..10000u32 {
        let mut rows=Vec::new();
        for t in 0..seed%47 {
            let x=(seed*97+t*53)%997;
            let (p,g,r,q)=(x%101,x%9,x%4==0,x%7==0);
            if g<=5 {rows.push((t,p,g,r,q));}
        }
        let best=rows.iter().min_by_key(|&&(t,p,g,r,q)|match seed%3 {
            0 if r && !q => (0,g,t),
            1 => (0,0,t),
            _ if !q => (1,100-p,t),
            _ => (2,0,t)
        });
        println!("{}",best.map_or(-1,|x|x.0 as i32));
    }
}
