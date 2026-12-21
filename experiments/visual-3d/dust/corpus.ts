// Each line specifies a teaching model, a requested inventory and a relation to inspect.
// Counts describe this particular teaching model, not every real-world variant.
const sets = {
  mechanical: `ball bearing|inner race,outer race,8 balls|eight equally spaced balls between concentric races
lever|beam,pivot,load|load on one side of the pivot
pulley|wheel,axle,rope|rope in the rim groove
wheelbarrow|wheel,tray,2 handles|wheel centered between handles at front
screw jack|threaded spindle,base,cap|cap above the vertical screw
belt drive|2 pulleys,belt|parallel axes with an open belt
cam follower|cam,roller,rod|roller touching the eccentric cam
scissor lift|2 links,pin,platform|crossed links pivoting midway
rack and pinion|rack,pinion|pitch line tangent to pitch circle
toggle clamp|handle,link,foot|link between handle and foot
universal joint|2 yokes,cross|orthogonal trunnions seated in yokes
lathe chuck|body,3 jaws|jaws at 120 degree intervals
disc brake|rotor,caliper,2 pads|pads facing opposite rotor faces
chain drive|2 sprockets,chain|chain engaging coplanar teeth
differential|carrier,2 side gears,2 pinions|opposed coaxial outputs
three gear train|3 spur gears,3 shafts|compatible tooth pitch and parallel meshing axes
worm drive|worm,wheel|offset perpendicular axes with engaged teeth
planetary gear|sun,ring,3 planets|planets between internal ring and sun
double wishbone|2 arms,upright,hub|upright joining outer pivots
four-stroke cutaway|piston,connecting rod,crankshaft,intake valve,exhaust valve,spark plug|rod connecting piston pin to offset crank below cylinder head`,
  physics: `Newton's cradle|5 spheres,10 strings,frame|five identical touching spheres in line with paired suspension
pendulum|bob,string,pivot|bob hanging vertically under pivot
inclined plane|ramp,block|block flush on slope
balance|beam,2 pans,fulcrum|pans equidistant from support
spring scale|spring,hook,housing|hook at lower spring end
pinhole camera|box,screen,aperture|screen opposite aperture
U tube|tube,liquid|equal free surface heights under equal pressure
bar magnet compass|magnet,needle|needle on magnetic axis beyond north pole
torsion balance|wire,beam,2 masses|wire at horizontal beam midpoint
wave tank|tray,barrier,slit|gap between barrier segments
solar eclipse model|Sun,Moon,Earth|Moon between Sun and Earth
double slit|source,2 slits,screen|parallel slits between source and screen
electroscope|knob,rod,2 leaves|leaves diverging from bottom of rod
spectrometer|prism,collimator,telescope|prism at table center
tuning fork|2 tines,stem|matched parallel tines above stem
Galilean telescope|convex objective,concave eyepiece,tube|coaxial lenses with negative lens toward observer
Atwood machine|pulley,2 masses,cord|masses hanging on opposite sides
Helmholtz coils|2 coils,support|equal coaxial coils separated by one radius
cyclotron|2 dees,gap,magnet|coplanar opposed semicircular electrodes
Michelson interferometer|splitter,2 mirrors,source,detector|orthogonal arms meeting at a 45 degree splitter`,
  chemistry: `water molecule|oxygen,2 hydrogen|equivalent hydrogens with H-O-H angle 104.5 degrees
carbon dioxide|carbon,2 oxygen|linear O-C-O
hydrogen chloride|hydrogen,chlorine|one bond between distinct atoms
nitrogen molecule|2 nitrogen,3 bond rods|triple bond between identical atoms
methane|carbon,4 hydrogen|tetrahedral directions around carbon
ammonia|nitrogen,3 hydrogen|trigonal pyramidal nitrogen
boron trifluoride|boron,3 fluorine|planar 120 degree angles
ethene|2 carbon,4 hydrogen|planar double bonded carbons
ethyne|2 carbon,2 hydrogen|linear hydrogen terminated chain
benzene|6 carbon,6 hydrogen|regular planar carbon hexagon
sulfur hexafluoride|sulfur,6 fluorine|octahedral coordination
phosphorus pentachloride gas|phosphorus,5 chlorine|trigonal bipyramid
xenon tetrafluoride|xenon,4 fluorine|square planar arrangement
staggered ethane|2 carbon,6 hydrogen|60 degree offset in axial view
cis dichloroethene|2 carbon,2 chlorine,2 hydrogen|chlorines on same side of double bond
trans difluoroethene|2 carbon,2 fluorine,2 hydrogen|fluorines on opposite sides
diamond local structure|5 carbon,4 bonds|central atom tetrahedrally bonded
sodium chloride coordination|sodium,6 chloride|six nearest neighbors on orthogonal axes
cyclohexane chair|6 carbon,12 hydrogen|opposite ring tips above and below central plane
enantiomer pair|2 carbon,2 hydrogen,2 fluorine,2 chlorine,2 bromine|mirror image tetrahedra each bonded to H F Cl Br with opposite chirality`,
  biology: `plant cell section|wall,membrane,vacuole,nucleus|membrane inside wall around large vacuole
leaf pore|2 guard cells,pore|pore between paired guard cells
seed section|coat,embryo,cotyledon|embryo inside coat
neuron|soma,axon,dendrites|one long axon leaving soma
eye section|cornea,lens,retina|lens behind cornea facing retina
ear section|canal,eardrum,ossicles|membrane separating canal and ossicles
flower|stamens,pistil,petals|petals surrounding reproductive structures
bacterium|wall,membrane,nucleoid|nucleoid inside membrane without nuclear envelope
chloroplast|envelope,grana,stroma|thylakoid stacks within envelope
mitochondrion|outer membrane,inner membrane,cristae|cristae continuous with inner membrane
lung unit|bronchiole,alveoli,capillaries|capillaries around air sacs
synapse|terminal,vesicles,cleft,receptors|receptors opposite releasing terminal
kidney section|cortex,medulla,pelvis|cortex external to medulla
intestinal villus|epithelium,lacteal,capillaries|central lacteal beneath epithelium
bone osteon|canal,lamellae|concentric rings around central canal
vertebra|body,arch,foramen|foramen enclosed by body and arch
ribosome|2 subunits,mRNA,tRNA|mRNA running between subunits
DNA double helix|2 backbones,base pairs|antiparallel backbones with A-T and G-C pairing
nephron|glomerulus,capsule,tubule,loop|capsule surrounding tuft and continuous with tubule
human heart cutaway|2 atria,2 ventricles,aorta,pulmonary trunk,venae cavae,pulmonary veins|right ventricle to pulmonary trunk and left to aorta with systemic return to right atrium and pulmonary return to left`,
  architecture: `post and lintel|2 posts,lintel|horizontal lintel supported at both ends
cantilever balcony|wall,slab|slab projecting from fixed wall
gable roof|2 slopes,ridge|slopes meeting at ridge
stone arch|keystone,2 piers,voussoirs|central wedge at crown
stair flight|8 treads,landing|equal rises to upper landing
portico|4 columns,pediment|columns supporting triangular front
courtyard house|4 wings,court|wings around open court
barrel vault|vault,2 walls|semicircular roof spanning parallel walls
dome|drum,shell,oculus|opening centered on crown
buttressed wall|wall,3 buttresses|perpendicular braces along wall
timber truss|tie,2 rafters,king post|vertical post joining apex to tie
flying buttress|pier,arch,clerestory|arch spanning outward to pier
spiral stair|mast,12 steps|successive radial steps gaining height
suspension bridge|2 towers,cables,hangers,deck|vertical hangers between cables and deck
cable stayed bridge|pylon,stays,deck|inclined stays directly anchored to deck
groin vault|2 vaults,4 supports|perpendicular barrel intersections
geodesic roof|triangular panels,base ring|triangulated dome seated on ring
masonry bond|2 courses,bricks|staggered vertical joints
atrium section|skylight,3 galleries,void|galleries overlooking shared void
space frame|2 grids,diagonals|offset grids linked by triangulation`,
  history: `Roman aqueduct|4 arches,water channel,5 piers|continuous elevated channel over aligned arches
stone axe|head,haft|stone fixed across handle
clay tablet|tablet,wedge marks|incised marks below surface
amphora|body,2 handles,neck|paired handles joining neck to shoulders
sundial|plate,gnomon|gnomon rising from dial
wax seal|stamp,handle|carved face opposite grip
quern|2 stones,handle|runner above stationary bedstone
oil lamp|reservoir,spout,wick|wick extending through spout
longship|hull,mast,sail|mast amidships
chariot|2 wheels,axle,platform|platform above shared axle
potter wheel|disc,spindle,stand|horizontal disc on vertical spindle
water clock|vessel,outlet,receiver|collector below small outlet
abacus|frame,rods,beads|beads threaded on parallel rods
printing press|screw,platen,type bed|platen between vertical screw and type
astrolabe|mater,rete,pin|rotating rete above plate on central pin
armillary sphere|rings,axis,globe|inclined rings sharing center
trebuchet|arm,counterweight,sling,frame|weight on shorter arm opposite sling
Viking shield|boards,boss,grip|central boss covering hand opening
canal lock|2 gates,chamber,walls|gates at opposite chamber ends
steam locomotive wheelset|2 drivers,axle,crank pins|coaxial drivers with quartered pins`,
  mathematics: `cube net|6 squares|four in a row with flaps above and below second
right triangle prism|2 triangles,3 rectangles|parallel congruent ends
unit circle|ring,2 axes,radius|unit radius from origin in plane
tetrahedron|4 vertices,6 edges|all edges equal
square pyramid|square,apex,4 faces|apex above center
octahedron|6 vertices,12 edges|opposite vertices on three axes
cylinder net|2 discs,rectangle|rectangle width equals circumference
cone section|cone,plane,ellipse|oblique plane cutting one nappe in a closed ellipse
torus section|torus,plane,2 circles|vertical plane through axis showing two circular sections
sphere section|sphere,plane,circle|equatorial plane gives great circle
circumsphere|cube,sphere|all eight corners on sphere
inscribed sphere|sphere,cube|sphere tangent to six faces
Pythagorean proof|right triangle,3 squares|external squares built on 3 4 5 sides
coordinate frame|3 arrows,origin|right handed orthogonal basis
Euler line|scalene triangle,centroid,orthocenter,circumcenter|three centers collinear
Mobius strip|ribbon,seam|single half twist before joining
hyperbolic paraboloid|saddle,2 ruling families|straight lines on doubly ruled surface
helix|cylinder,curve|constant pitch and radius
dodecahedron|12 pentagons,30 edges|three regular faces per vertex
icosahedron|20 triangles,12 vertices|five equilateral faces per vertex`,
  electrical: `transformer|2 windings,laminated core|separate windings around a closed magnetic core
parallel plate capacitor|2 plates,dielectric|insulator between facing plates
solenoid|wire,former|helix around cylindrical former
switch|lever,2 contacts|open gap at one contact
battery cell|2 terminals,case|separated positive and negative posts
coaxial cable|conductor,dielectric,shield,jacket|concentric layers in that order
fuse|link,2 caps,tube|thin link connecting end caps
resistor|body,2 leads,bands|axial leads at opposite ends
breadboard|rails,terminal strips,gap|split strips across center gap
LED section|die,bond wire,2 leads,lens|die beneath transparent lens
relay|coil,armature,contacts|moving armature adjacent to coil
loudspeaker|cone,voice coil,magnet|coil in annular magnetic gap
induction motor|stator,rotor,shaft|rotor centered within stator air gap
DC motor|brushes,commutator,armature|brushes contacting split commutator
dipole antenna|2 rods,feed gap|equal collinear halves
bridge rectifier|4 diodes,terminals|common cathodes at positive output
grounded plug|2 blades,ground pin,housing|separate ground pin offset from blades
PCB via|2 copper layers,barrel,substrate|plated barrel joining layers through substrate
variable capacitor|rotor,stator,shaft|interleaved plates without contact
three phase generator|rotor,3 coil groups,shaft|coil groups at 120 electrical degrees in two pole layout`,
  earth: `Earth cross section|crust,mantle,outer core,inner core|concentric layers in descending radius with thin crust and core boundary near 55 percent of Earth radius
volcano|cone,vent,chamber|vent connecting deep chamber to summit
river delta|channel,branches,sea|distributaries diverging downstream
glacier|valley,ice,moraine|terminal moraine ahead of ice
dune|crest,slip face,windward slope|steeper lee slope
limestone cave|ceiling,stalactite,stalagmite|hanging formation above rising formation
normal fault|fault plane,2 blocks|hanging wall displaced down
reverse fault|fault plane,2 blocks|hanging wall displaced up
strike slip fault|2 blocks,stream|horizontal offset across fault
anticline|3 strata,hinge|layers arching upward
syncline|3 strata,trough|layers dipping toward center
aquifer|well,permeable bed,aquitard|well reaching saturated layer
mid ocean ridge|2 plates,magma|upwelling between divergent plates
subduction zone|oceanic plate,continental plate,trench|oceanic crust descending beneath continent
hotspot chain|plume,plate,3 volcanoes|youngest volcano above plume
karst sinkhole|surface,cavity,drain|depression above dissolution cavity
impact crater|rim,bowl,ejecta|raised rim around cavity
atmosphere|surface,troposphere,stratosphere|troposphere below stratosphere
watershed|ridge,2 streams,divide|streams draining opposite slopes
accretionary wedge|trench,sediments,slab|scraped sediments stacked over descending plate`,
  assemblies: `compound microscope|3 objective lenses,rotating turret,adjustable stage,illuminator,eyepiece,2 focusing knobs|selected objective aligned over stage above illuminator
padlock cutaway|shackle,body,cylinder,latch|latch engaging shackle notch
bicycle hub|axle,2 bearings,shell|bearing at each shell end
hand drill|chuck,spindle,gear,crank|crank driving transverse gear
syringe|plunger,barrel,seal,nozzle|seal fitted inside barrel opposite nozzle
telescope mount|tube,2 axes,tripod|perpendicular rotation axes above tripod
centrifugal pump cutaway|impeller,shaft,housing,inlet,outlet|axial inlet and tangential outlet around impeller
piston compressor|piston,rod,crank,2 valves|valves above cylinder and crank below
ball valve|ball,stem,2 seats,body|bore aligned with pipe when open
pressure regulator|spring,diaphragm,poppet,body|diaphragm separating spring from fluid
sewing machine|needle,presser foot,bobbin,plate|bobbin below aligned needle
mechanical watch|mainspring,wheel train,escapement,balance|train linking barrel and escapement
wind turbine|3 blades,nacelle,tower,generator|equally spaced blades on horizontal shaft
robot arm|base,shoulder,elbow,wrist,gripper|serial joints ending in gripper
quadcopter|4 motors,4 propellers,frame|one propeller per arm with clear discs
jet engine|fan,compressor,combustor,turbine,nozzle|successive axial flow stages
hydraulic press|ram,bed,columns,pump|ram normal to bed between guides
camera section|lens,iris,shutter,sensor|sensor behind shutter facing lens
gearbox|2 shafts,4 gears,housing|two meshing pairs with same center distance
Mars rover|6 wheels,rocker bogies,mast,chassis|three wheels per side with elevated sensor mast`,
};
export const cases = Object.entries(sets).flatMap(([subject, block]) =>
  block.split("\n").map((line, i) => {
    const [object, inventory, relation] = line.split("|");
    const counts = Object.fromEntries(
      inventory.split(",").map((s) => {
        const [, count, name] = s.match(/^(?:(\d+) )?(.+)$/)!;
        return [name, count ? +count : 1];
      })
    );
    return {
      id: subject + "-" + (i + 1),
      subject,
      object,
      difficulty: ["simple", "intermediate", "advanced", "expert"][Math.floor(i / 5)],
      prompt:
        "Build a teaching model of " +
        object +
        " with " +
        inventory.replaceAll(",", ", ") +
        ". Show " +
        relation +
        ". Give each part a distinct descriptive name.",
      objective: "Explain " + relation,
      counts,
      relation,
      orientation: "As specified by the relationship, otherwise free",
      dimensions: "Only stated ratios and angles are constrained",
      symmetry: "Only where requested",
      critical: relation,
      unacceptable: "Missing " + inventory + " or a contradiction of " + relation,
      rubric:
        "Inspect each part from two views. Verify " +
        relation +
        " before awarding accuracy. Mark occluded properties unknown.",
      engines: ["structured", "dust"],
      validator: ["water molecule", "ball bearing"].includes(object) ? object : "inventory",
    };
  })
);
export const suites = {
  smoke: cases.filter((_, i) => i % 20 === 0),
  quick: cases.filter((_, i) => i % 20 < 2),
  medium: cases.filter((_, i) => i % 20 < 5),
  full: cases,
  stress: cases.filter((c) => c.difficulty === "expert"),
  science: cases.filter((c) => ["chemistry", "physics", "mathematics"].includes(c.subject)),
  multipart: cases.filter((c) => c.subject === "assemblies"),
};
