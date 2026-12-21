// Five distinct experiments per system. Keep all siblings on one side of the split.
// Each action has an independent acceptance criterion. Never send the criteria to a model.
export const investigations = `
# Mathematics
eigenvectors of a linear transformation|align a test arrow|collinearity|reverse orientation|negative eigenvalue|collapse an axis|zero eigenvalue|compare shear|one fixed direction|rotate by 90° in 2D|no real eigenvector
determinant and volume|stretch a cube by 2|volume doubles|reflect the cube|absolute volume unchanged|flatten into a plane|rank loss|compare two shears|unit determinant|compose transformations|determinants multiply
divergence and flux|outflow through a sphere|outward normal|offset the sphere|enclosed sources|cancel flows|signed flux|compare a vortex|curl differs from divergence|shrink a test volume|flux density
a hill's steepness|walk uphill|gradient alignment|follow a contour|zero derivative|reverse course|sign change|vary bearing|directional derivative|find a saddle|stationary but not extremal
a rotating tesseract projected into 3D|count vertices|16|isolate a cubic cell|8 vertices|trace adjacent cells|shared faces|highlight an edge crossing|projection artifact|rotate in two planes|independent angles
a torus knot|trace windings|two frequencies|vary tube thickness|avoid self overlap|change winding ratio to 4:2|multiple components|compare mirror knot|chirality|remove supporting torus|path survives
a regular tetrahedron|drop an altitude|foot at face center|locate circumcenter|equal distances|join face centers|dual tetrahedron|slice near apex|similar triangles|cut parallel to opposite edges|rectangle
stereographic projection|connect a pole to the equator|unit circle|approach the pole|unbounded image|trace a meridian|straight line|map parallels|concentric circles|compare angles|conformal away from pole
a space curve's moving frame|trace a helix|constant curvature|double pitch|torsion changes|follow the normal|perpendicular to tangent|straighten the curve|Frenet singularity|reverse orientation|binormal flips
a double cone|slice horizontally|circle|tilt a cutting plane|ellipse|align with a generator|parabola|cut both nappes|hyperbola|cut through the tip|degenerate
two skew lines|rotate to expose depth|no common plane|join nearest points|common normal|move one along itself|distance fixed|make them parallel|nonunique minimizer|test coplanarity|scalar triple product
a cube net|hinge a side|shared edge fixed|track opposite faces|parallel on closure|mark matching vertices|coincidence|overlap two flaps|invalid net|unfold without stretching|areas preserved
a sphere packed in a cube|mark contacts|six face centers|measure diagonal|root three times edge|fill the corners|voids|compare volumes|pi over six|bisect both|inscribed circle
a geodesic triangle|join three axis tips|three right angles|slide a vertex|area changes|shrink triangle|flat limit|extend a side|great circle|transport an arrow|holonomy
a 3D least squares fit|project onto a plane|normal residual|change target|projection linear|make columns dependent|coefficients ambiguous|rotate basis in plane|same estimate|add ridge penalty|shrinkage
a twisted ribbon|glue after half turn|one side|glue after full turn|two sides|trace boundary|component count|carry a normal around|orientation|vary width|possible intersection
# Chemistry
ordinary ice versus liquid water|compare density|open lattice|highlight hydrogen bonds|intermolecular|mark nearest neighbors|tetrahedral in ideal ice|melt one patch|local rearrangement|compress to high pressure|other phases possible
orbital probability versus classical trajectories|inspect 1s|no definite path|cut 2p|nodal plane|compare 2s|radial node|color phases|sign is not charge|change isovalue|no hard boundary
chair cyclohexane|identify axial bonds|alternation|flip the chair|up stays up|add bulky substituent|equatorial preference|compare boat|flagpole strain|trace a ring carbon|connectivity fixed
SN2 substitution|align nucleophile|backside|approach carbon|leaving group departs|trace inversion|umbrella flip|pause midway|partial bonds|increase steric bulk|blocked approach
benzene delocalization|inspect planarity|six carbons|add p lobes|parallel axes|map electron density|above and below|compare Kekulé drawings|equivalent bond lengths|twist one orbital|reduced overlap
rock salt|count unlike neighbors|six|isolate unit cell|four formula units|follow a row|alternation|shift by one cell|periodicity|remove ion pair|charge balance
a water dipole|draw bond dipoles|toward oxygen convention|sum vectors|bisector|open to 180°|cancellation|align in field|torque|compare CO2|nonpolar
octahedral complexes|mark ligand sites|six|replace adjacent ligands|cis|replace opposite ligands|trans|elongate one axis|symmetry lowered|show d orbital splitting|eg higher in octahedral field
graphite versus diamond|compare connectivity|three vs four|slide a layer|weak interlayer attraction|isolate hexagons|planar vs puckered|trace conduction|graphite anisotropic|count pi electrons|one per graphite carbon
polymer chains|rotate a single bond|torsion|introduce crosslinks|limited motion|pull entangled strands|chain constraints|align segments|ordering|add a branch|packing disrupted
a micelle|orient headgroups|polar outside|cut through center|hydrophobic core|trap oil|inside|compare bilayer|two leaflets|reverse in oil|polar core
a chiral carbon|attach four different groups|tetrahedral|mirror the model|opposite handedness|try rotations|no superposition|swap two groups|inversion|duplicate one group|achiral center
# Biology and anatomy
a folded protein|mark hydrophobic core|globular soluble example|locate binding pocket|shape selectivity|mutate a residue|possible altered fit|unfold chain|primary order preserved|compare domains|relative motion
a nephron|trace filtrate|tubule continuity|separate blood flow|capillaries|enlarge glomerulus|filtration barrier|follow loop|opposite flows|locate collecting duct|medullary gradient
an alveolus|trace oxygen|into blood|trace CO2|into air|thicken barrier|slower diffusion|cluster sacs|surface area|inflate sac|capillary adjacency
the heart|trace venous return|right atrium|open AV valves|ventricular filling|contract ventricles|outflow valves|follow pulmonary circuit|oxygenation in lungs|cut septum|abnormal mixing possible
a synapse|trace a vesicle|presynaptic|open calcium channels|influx|release transmitter|diffusion|bind a receptor|postsynaptic|clear the cleft|signal decay
an axon|wrap myelin|insulation|expose nodes|gaps|trace a spike|regeneration at nodes|remove myelin|slower or blocked|mark refractory region|behind wave
the inner ear|orient canals|roughly orthogonal|rotate head|fluid lag|bend hair cells|direction sensitivity|compare otoliths|linear acceleration|unroll cochlea|tonotopy
an eye|trace distant rays|retinal focus|accommodate near|lens thickens|simulate myopia|focus in front|add concave lens|divergence|locate blind spot|optic disc
a chloroplast|cut envelope|double membrane|stack thylakoids|grana|track protons|lumen accumulation|turn ATP synthase|return to stroma|locate carbon fixation|stroma
a chromosome in mitosis|condense DNA|visible chromatids|attach spindle|kinetochores|align sisters|metaphase plate|separate sisters|opposite poles|remove attachment|checkpoint
a sarcomere|mark Z discs|boundaries|slide actin|overlap increases|measure A band|constant|measure I band|shortens|detach crossbridge|ATP binding
a ribosome|feed mRNA|5 prime to 3 prime|dock a tRNA|codon pairing|link residues|peptide transfer|translocate|one codon|reach stop|release factor
a tree trunk|slice across|growth rings|trace water|xylem|move sugars|phloem|locate cambium|between tissues|remove bark ring|transport disrupted
# Mechanical engineering
a moving bicycle staying upright|lean into a turn|inward acceleration|steer into a fall|move support|lock steering|balance harder|compare wheel spin|gyro not sole cause|vary trail|steering coupling
a car differential|drive straight|equal rates|turn left|inside slower|lock one output|other twice carrier speed|hold carrier|opposite rates|lose traction|open differential torque limit
a crankshaft|trace reciprocation|slider constrained|mark dead centers|zero slider velocity|lengthen rod|less angular swing|double throw|stroke doubles|phase two pistons|offset cycles
a planetary gearbox|label wheel axes|orbit and spin|fix ring|carrier reduction|lock carrier|opposite directions|join sun and ring|solid rotation|count teeth|ring equals sun plus twice planet
a universal joint|align shafts|uniform motion|bend input|speed fluctuation|trace cross|orthogonal pivots|increase bend|greater ripple|pair joints|phasing matters
a helical spring|compress axially|pitch decreases|trace wire|torsion|reach solid height|coil contact|double wire diameter|stiffer|add active turns|softer
# Electrical and civil engineering
a suspension bridge|trace load path|hangers to cable|inspect anchorages|horizontal tension|load one span|asymmetric deflection|trace towers|compression|excite torsion|deck twist
a retaining wall|draw earth pressure|increases with depth|locate resultant|lower third for triangular load|raise water level|extra pressure|test sliding|base friction|test overturning|toe moment
a three phase motor|place windings|120 electrical degrees|animate field|rotation|swap two phases|reverse|track induction rotor|slip|match synchronous speed|no induced torque idealized
a transformer|wind both coils|shared flux|reverse turns ratio|voltage change|open secondary|no load current there|load secondary|reflected current|apply steady DC|no steady induced emf
# Computer science
a neural network loss landscape|identify a basin|illustrative slice|increase learning rate|overshoot|escape saddle|perturbation|add momentum|velocity persists|compare paths|same initial state
an octree|place a point|one child|subdivide again|eight children|cross boundary|index change|trace query|pruning|put point on face|tie rule
a perspective camera|draw frustum|rays meet|double depth|half size|clip near plane|partial polygons|increase focal length|narrower view|compare orthographic|no depth scaling
a 3D convolution|move a kernel|local receptive field|increase stride|fewer samples|pad volume|boundary handling|dilate kernel|sample gaps|stack layers|larger receptive field
a triangular mesh|count neighbors|edge adjacency|flip normals|orientation|split edge|new vertex|collapse edge|topology risk|add third face to edge|nonmanifold
a ray tracer|trace primary ray|first hit|cast shadow ray|occluder test|reflect|equal angles|refract|Snell relation|limit bounces|missing indirect light
a robot path search|place obstacles|free cells|expand frontier|neighbor rule|change cost|route changes|inflate obstacles|clearance|block exit|unreachable
# Astronomy and astrophysics
the Moon keeping one face toward Earth|track a crater|synchronous rotation|turn off spin|all sides visible|vary eccentricity|libration|compare far side|not always dark|trace lunar phases|sunlit hemisphere
an elliptical orbit|compare speeds|faster near periapsis|sweep equal times|equal areas|remove central force|tangent motion|mark focus|not center|raise eccentricity at fixed semimajor axis|period same
a solar eclipse|align centers|new moon|trace umbra|totality|move to penumbra|partial|increase lunar distance|annular possible|tilt orbit|miss alignment
stellar parallax|move observer|apparent shift|double baseline|larger angle|double distance|half angle small limit|compare background|farther shifts less|sample six months apart|opposite positions
a binary star|locate barycenter|inverse mass distances|equalize masses|midpoint|trace radial speeds|opposite phases|view face on|no radial variation|view edge on|possible eclipses
a comet|orient dust tail|curved|orient ion tail|away from Sun|pass perihelion|tail can lead|trace nucleus|gravity dominated|approach Sun|increased sublimation
a pulsar|tilt magnetic axis|beam sweeps|align axes|steady or unseen|miss observer|no pulses|trace both poles|two possible peaks|slow rotation|longer period
a spiral galaxy|compare disk and halo|different geometry|trace circular speeds|flat outer curve example|wind material arms|differential rotation|mark dust lane|disk|view edge on|thin disk
a protoplanetary disk|collapse rotating cloud|flattening|mark snow line|ice stability|grow grains|collisions|open planet gap|torques|tilt disk|projected ellipse
the celestial sphere|trace daily motion|around pole|change observer latitude|pole altitude|mark equator|great circle|trace ecliptic|obliquity|track circumpolar stars|never set locally
# Earth science and geography
the shortest flight path curving on a map|stretch a string|great circle on sphere|project to Mercator|generally curved|compare constant heading|rhumb line|cross date line|longitude wrap|choose antipodes|nonunique
a subduction zone|dive oceanic plate|inclined slab|trace earthquakes|deeper inland|mark volcanic arc|above slab|trace water|lowers mantle solidus|slice trench|plate bending
a river meander|trace outer bank|erosion|mark inner bend|deposition|trace secondary flow|helical|cut neck|oxbow|flood plain|overbank sediment
seismic waves|trace P wave|longitudinal|trace S wave|transverse|reach liquid core|no direct shear|bend rays|speed gradients|map shadow zone|angular gap
a glacier|trace surface motion|usually faster|expose bed|basal sliding possible|cut valley|U profile|mark snow line|seasonal|retreat terminus|ice can still move downhill
a rotating cyclone|trace surface flow|inward|reverse hemisphere|opposite spin|slice eye|subsidence|trace eyewall|ascent|follow outflow|aloft
# Classical mechanics
simple harmonic and circular motion|project onto diameter|sinusoid|compare velocities|zero at extremes|compare accelerations|toward center|double angular speed|period halves|offset phase|time shift
# Electromagnetism
a Gaussian surface around a point charge|center the charge|radial field|double radius|flux unchanged|distort surface|total flux unchanged|move charge outside|net zero|add opposite charge inside with original|cancel net flux
# Waves, optics and acoustics
phase versus group velocity|track crest|phase speed|track envelope|group speed|remove dispersion|equal speeds|beat two waves|difference frequency|vary dispersion|packet spreads
total internal reflection|start in glass|higher index|reach critical angle|grazing ray|increase angle further|no propagating transmitted ray|swap media|no critical angle|inspect boundary|evanescent field
# Architecture and design
a spiral staircase|trace a tread|radial edges|compare walking lines|outer longer|measure headroom|vertical clearance|increase rise|steeper|reverse turn|chirality
a folding screen|trace hinges|fixed lengths|close accordion|alternating folds|inspect footprint|width decreases|straighten panels|maximum span|tilt a panel independently|hinge constraint
a shadow cast by a cube|trace light rays|parallel sunlight|raise sun|shorter shadow|rotate cube|silhouette changes|use point light|divergence|add wall|shadow bends at corner
interlocking blocks|trace insertion|clearance|try diagonal escape|corner interference|rotate the key|unlock direction|explode assembly|order preserved|mirror the slot|fit changes
a cube viewed from a corner|trace silhouette|hexagon|count hidden vertices|one behind|rotate to face|square|mark depth ties|symmetry|project opposite corners|coincide along diagonal
nested solids|inscribe sphere in cylinder|diameter equals height for snug fit|cut axially|circle within rectangle|invert nesting|radius bound|translate inner solid|containment check|compare volumes|scale cubed
a hinged box|open lid|fixed axis|trace corner|circular arc|compute clearance|swept volume|fold walls flat|nonoverlap|move hinge inward|interference possible
`;

export const edits = `
cross angle 0 Set the angle to 0° to make them parallel
cross b 3 Double vector B
dot angle 90 Can we try a directed angle of 90°?
dot a 0.9 Halve vector A
addition angle 180 Put the angle at 180° to test cancellation
matrix scale -1 Reverse orientation with scale = -1
matrix shear 0 Now set shear to 0
tangent x 0 Move the X coordinate to 0
tangent z -1 Make the Z coordinate -1
descent rate 2.05 Increase rate to 2.05
mobius width 0.2 Narrow the half width to 0.2
projectile speed 24 Double the speed
projectile angle 45 Give it a launch angle of 45°
projectile gravity 3.71 Try gravity = 3.71 m/s²
spring stiffness 16 Double stiffness
spring amplitude 0.4 Halve the amplitude
pendulum angle 2 Reduce the release angle to 2°
pendulum gravity 1.62 Try lunar gravity of 1.62 m/s²
collision massA 2 Set mass A to 2 kg
collision massB 1 Halve mass B
collision speed 4 Increase incoming speed to 4 m/s
orbit altitude 400 Lower altitude to 400 km
standing harmonic 1 Select harmonic 1
refraction angle 80 Raise incidence to 80°
refraction index 1.33 Try refractive index 1.33
wave wavelength 1 Shorten wavelength to 1 m
magnetic current -4 Reverse with current = -4 A
magnetic distance 3 Double probe distance
water angle 180 Force a hypothetical angle of 180°
methane length 1.5 Increase bond scale to 1.5
crystal spacing 0.8 Double the spacing
crystal type 1 Switch to type 1
dna pairs 10 Shorten to base pairs = 10
dna open 50 Set separation to 50%
membrane spacing 1 Increase head spacing to 1
octree depth 5 Increase depth to 5
projection distance 8 Double object depth
arm shoulder 0 Reset shoulder to 0°
crank radius 0.6 Halve crank radius
assembly gap 0 Close the gap to 0
seasons tilt 0 Remove seasons by setting tilt to 0°
globe latitude -90 Move to latitude -90°
`;
