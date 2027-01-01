// Architectural floorplan definition derived from PLAN 1:100 (high-res blueprint),
// scaled to total indoor area = 161 m² (linear scale ~1.294x over initial 95.2 m² draft).
// Coordinate system (meters):
//   +X = East (right on floorplan)
//   +Z = South (down on floorplan)
//   +Y = Up (floor = 0, ceiling = 3.50)

export const PLAN_AREA_SQM = 161;
export const MODULE = 0.60;
export const GRID_STEP = 1.0;
export const CEILING_HEIGHT = 3.50;
export const EYE_HEIGHT = 1.65;
export const PLAYER_RADIUS = 0.18;

export const WALL_EXT = 0.40;
export const WALL_INT = 0.14;
export const WALL_THIN = 0.10;

export const DOOR_HEIGHT = 2.40;
export const DOOR_JAMB_WIDTH = 0.055;
export const DOOR_LEAF_THICK = 0.044;
export const WINDOW_SILL = 0.85;
export const WINDOW_TOP = 2.85;
export const KITCHEN_FLOOR_ELEVATION = 0.04; // KÖK floor sits 4 cm higher than adjacent rooms

// Raised oak doorway thresholds bridging the 4 cm step between KÖK and adjacent rooms
export const KITCHEN_THRESHOLDS = [
  {
    id: 'door-kok-hall',
    axis: 'x',         // Threshold runs along Z; crossing is along X
    pos: 6.28,         // Wall centerline X
    minSpan: -7.01,    // Doorway opening Z min (p1.z - end)
    maxSpan: -6.00,    // Doorway opening Z max (p1.z - start)
    highDir: -1,       // -X side is elevated KÖK (y = 0.04)
    stepH: KITCHEN_FLOOR_ELEVATION,
    capH: 0.008,       // Slight 8 mm proud oak threshold strip above kitchen floor
    depth: 0.16,       // Spans wall thickness (0.14 m) cleanly
  },
  {
    id: 'door-kok-living',
    axis: 'z',         // Threshold runs along X; crossing is along Z
    pos: -5.70,        // Wall centerline Z
    minSpan: 2.20,     // Doorway opening X min
    maxSpan: 4.00,     // Doorway opening X max
    highDir: -1,       // -Z side is elevated KÖK (y = 0.04)
    stepH: KITCHEN_FLOOR_ELEVATION,
    capH: 0.008,       // Slight 8 mm proud oak threshold strip above kitchen floor
    depth: 0.16,       // Spans wall thickness (0.14 m) cleanly
  },
];

// Wall segments defined by centerline p1 -> p2, thickness, and openings along distance [start, end] from p1.
export const WALLS = [
  // --- EXTERIOR PERIMETER ---
  // South exterior wall (continuous straight wall from West corner to WC/D East corner)
  {
    id: 'ext-south',
    p1: [0.00, 0.20],
    p2: [20.38, 0.20],
    thickness: WALL_EXT,
    exterior: true,
    openings: [],
  },

  // West exterior wall (VARDAGSRUM L + KÖK)
  {
    id: 'ext-west',
    p1: [-0.20, 0.20],
    p2: [-0.20, -10.48],
    thickness: WALL_EXT,
    exterior: true,
    openings: [
      // South window in VARDAGSRUM L
      { type: 'window', start: 1.24, end: 2.60, sill: WINDOW_SILL, top: WINDOW_TOP, panes: 2 },
      // North window in VARDAGSRUM L
      { type: 'window', start: 3.63, end: 4.99, sill: WINDOW_SILL, top: WINDOW_TOP, panes: 2 },
      // Kitchen West window below BALKONG
      { type: 'window', start: 6.47, end: 7.64, sill: WINDOW_SILL, top: WINDOW_TOP, panes: 1 },
      // Double balcony French doors inside BALKONG
      {
        type: 'door',
        id: 'door-balcony',
        label: 'Balcony Doors',
        start: 8.22,
        end: 9.71,
        sill: 0,
        top: DOOR_HEIGHT,
        doubleDoor: true,
        glazed: true,
        swingDir: -1, // swings inward (+X) into KÖK
        maxOpenDeg: [170, 150],
        initialOpen: false,
      },
    ],
  },

  // North exterior wall of KÖK
  {
    id: 'ext-kok-north',
    p1: [0.00, -10.28],
    p2: [5.95, -10.28],
    thickness: WALL_EXT,
    exterior: true,
    openings: [],
  },

  // ENTRÉ West stairwell wall
  {
    id: 'ext-entre-west',
    p1: [6.15, -10.08],
    p2: [6.15, -12.05],
    thickness: WALL_EXT,
    exterior: true,
    openings: [],
  },

  // ENTRÉ North wall (above stairwell landing)
  {
    id: 'ext-entre-north',
    p1: [6.35, -11.85],
    p2: [7.18, -11.85],
    thickness: WALL_EXT,
    exterior: true,
    openings: [],
  },

  // ENTRÉ Diagonal North-East front entrance door wall
  {
    id: 'ext-entre-diag',
    p1: [7.18, -11.85],
    p2: [8.33, -10.48],
    thickness: WALL_EXT,
    exterior: true,
    openings: [
      {
        type: 'door',
        id: 'door-entrance',
        label: 'Entrance Door',
        start: 0.36,
        end: 1.40,
        sill: 0,
        top: DOOR_HEIGHT,
        glazed: false,
        hinge: 'end',
        swingDir: -1, // swings inward (South-West) into ENTRÉ
        maxOpenDeg: 148,
        initialOpen: false,
      },
    ],
  },

  // ENTRÉ East stairwell wall (connecting diagonal entrance wall down to HALL North wall)
  {
    id: 'ext-entre-east',
    p1: [8.29, -10.48],
    p2: [8.29, -9.61],
    thickness: WALL_EXT,
    exterior: true,
    openings: [],
  },

  // Stairwell South wall behind HALL corridor
  {
    id: 'ext-hall-north',
    p1: [8.09, -9.41],
    p2: [10.69, -9.41],
    thickness: WALL_EXT,
    exterior: true,
    openings: [],
  },

  // WC curved/angled North-West stairwell wall
  {
    id: 'ext-wc-nw',
    p1: [10.69, -9.41],
    p2: [11.71, -9.70],
    thickness: WALL_EXT,
    exterior: true,
    openings: [],
  },

  // WC North-East stairwell wall
  {
    id: 'ext-wc-ne',
    p1: [11.58, -9.70],
    p2: [12.31, -9.25],
    thickness: WALL_EXT,
    exterior: true,
    openings: [],
  },

  // WC East exterior wall (with window behind toilet)
  {
    id: 'ext-wc-east',
    p1: [12.17, -9.38],
    p2: [12.17, -7.89],
    thickness: WALL_EXT,
    exterior: true,
    openings: [
      { type: 'window', start: 0.34, end: 1.04, sill: 1.05, top: WINDOW_TOP, panes: 1 },
    ],
  },

  // Angled courtyard exterior wall (VARDAGSRUM East top-right bay with window)
  {
    id: 'ext-courtyard-diag',
    p1: [12.17, -8.02],
    p2: [13.10, -6.28],
    thickness: WALL_EXT,
    exterior: true,
    openings: [
      { type: 'window', start: 0.37, end: 1.56, sill: WINDOW_SILL, top: WINDOW_TOP, panes: 2 },
    ],
  },

  // Chamfered NW exterior wall of SOVRUM (West)
  {
    id: 'ext-sovrum-nw',
    p1: [12.97, -5.89],
    p2: [14.23, -6.73],
    thickness: WALL_EXT,
    exterior: true,
    openings: [],
  },

  // North exterior wall of SOVRUM (West) & SOVRUM (East)
  {
    id: 'ext-sovrum-north',
    p1: [14.11, -6.73],
    p2: [19.36, -6.73],
    thickness: WALL_EXT,
    exterior: true,
    openings: [
      { type: 'window', start: 0.70, end: 1.87, sill: WINDOW_SILL, top: WINDOW_TOP, panes: 2 },
      { type: 'window', start: 3.29, end: 4.39, sill: WINDOW_SILL, top: WINDOW_TOP, panes: 2 },
    ],
  },

  // East exterior wall of SOVRUM (East)
  {
    id: 'ext-sovrum-east',
    p1: [19.16, -6.53],
    p2: [19.16, -3.30],
    thickness: WALL_EXT,
    exterior: true,
    openings: [],
  },

  // Thick masonry shaft / pier between SOVRUM (East) and WC/D
  {
    id: 'ext-wcd-pier-top',
    p1: [18.05, -2.63],
    p2: [19.36, -2.63],
    thickness: 1.33,
    exterior: true,
    openings: [],
  },

  // Step-out North exterior wall of WC/D
  {
    id: 'ext-wcd-step',
    p1: [19.36, -2.17],
    p2: [20.38, -2.17],
    thickness: WALL_EXT,
    exterior: true,
    openings: [],
  },

  // East exterior wall of WC/D
  {
    id: 'ext-wcd-east',
    p1: [20.58, -2.37],
    p2: [20.58, 0.40],
    thickness: WALL_EXT,
    exterior: true,
    openings: [],
  },

  // --- INTERIOR PARTITION WALLS ---
  // Wall between KÖK and HALL
  {
    id: 'int-kok-east',
    p1: [6.28, -5.77],
    p2: [6.28, -10.08],
    thickness: WALL_INT,
    exterior: false,
    openings: [
      {
        type: 'door',
        id: 'door-kok-hall',
        label: 'Kitchen-Hall Doorway',
        start: 0.23,
        end: 1.24,
        sill: 0,
        top: DOOR_HEIGHT,
        noLeaf: true, // Open cased doorway (door leaf removed)
      },
    ],
  },

  // Partition between VARDAGSRUM L and KÖK (+ door from VARDAGSRUM L into HALL)
  {
    id: 'int-kok-south',
    p1: [0.00, -5.70],
    p2: [7.61, -5.70],
    thickness: WALL_INT,
    exterior: false,
    openings: [
      // Sliding pocket doors between KÖK and VARDAGSRUM L
      {
        type: 'door',
        id: 'door-kok-living',
        label: 'Kitchen Pocket Doors',
        start: 2.20,
        end: 4.00,
        sill: 0,
        top: DOOR_HEIGHT,
        doubleDoor: true,
        pocketDoor: true,
        initialOpen: true,
      },
      // Second door from VARDAGSRUM L into HALL
      {
        type: 'door',
        id: 'door-living-hall',
        label: 'Living Room-Hall Door',
        start: 6.40,
        end: 7.53,
        sill: 0,
        top: DOOR_HEIGHT,
        hinge: 'end',
        swingDir: -1, // swings down (+Z) into VARDAGSRUM L, hinged on right corner jamb
        maxOpenDeg: 94,
        initialOpen: true,
      },
    ],
  },

  // Vertical divider between VARDAGSRUM L and VARDAGSRUM R
  {
    id: 'int-living-spine',
    p1: [7.68, 0.00],
    p2: [7.68, -7.18],
    thickness: WALL_INT,
    exterior: false,
    openings: [
      // Double doors between VARDAGSRUM L and VARDAGSRUM R
      {
        type: 'door',
        id: 'door-living-double',
        label: 'Living Room Double Doors',
        start: 2.07,
        end: 3.95,
        sill: 0,
        top: DOOR_HEIGHT,
        doubleDoor: true,
        swingDir: -1, // swings right (+X) into VARDAGSRUM R
        maxOpenDeg: 170,
        initialOpen: true,
      },
      // Door from HALL to VARDAGSRUM R
      {
        type: 'door',
        id: 'door-hall-living',
        label: 'Hall-East Living Door',
        start: 5.94,
        end: 7.04,
        sill: 0,
        top: DOOR_HEIGHT,
        hinge: 'end',
        swingDir: -1, // swings right (+X) into VARDAGSRUM R
        maxOpenDeg: 96,
        initialOpen: true,
      },
    ],
  },

  // Partition between HALL corridor and VARDAGSRUM R
  {
    id: 'int-hall-south-h',
    p1: [7.61, -7.25],
    p2: [10.48, -7.25],
    thickness: WALL_INT,
    exterior: false,
    openings: [],
  },

  // Thick masonry nib between coat niche / VARDAGSRUM R and WC
  {
    id: 'int-wc-pier',
    p1: [10.48, -7.57],
    p2: [11.08, -7.57],
    thickness: 0.64,
    exterior: true,
    openings: [],
  },

  // WC Left partition wall
  {
    id: 'int-wc-left',
    p1: [10.74, -9.21],
    p2: [10.74, -7.89],
    thickness: WALL_THIN,
    exterior: false,
    openings: [
      {
        type: 'door',
        id: 'door-wc',
        label: 'WC Door',
        start: 0.14,
        end: 1.09,
        sill: 0,
        top: DOOR_HEIGHT,
        hinge: 'end',
        swingDir: -1, // swings outward (-X) into HALL so compact WC fixtures stay unobstructed
        maxOpenDeg: 140,
        initialOpen: true,
      },
    ],
  },

  // WC Bottom wall connecting pier to courtyard exterior corner
  {
    id: 'int-wc-bottom',
    p1: [11.08, -7.94],
    p2: [12.17, -7.94],
    thickness: WALL_THIN,
    exterior: false,
    openings: [],
  },

  // Divider between VARDAGSRUM R and SOVRUM L / PASSAGE
  {
    id: 'int-passage-west',
    p1: [12.93, 0.00],
    p2: [12.93, -5.95],
    thickness: WALL_INT,
    exterior: false,
    openings: [
      {
        type: 'door',
        id: 'door-passage',
        label: 'Passage Door',
        start: 0.84,
        end: 1.96,
        sill: 0,
        top: DOOR_HEIGHT,
        hinge: 'end',
        swingDir: 1, // swings into VARDAGSRUM R (-X)
        maxOpenDeg: 170,
        initialOpen: true,
      },
    ],
  },

  // Partition between PASSAGE / WC/D and SOVRUM L / SOVRUM R
  {
    id: 'int-passage-north',
    p1: [13.00, -2.23],
    p2: [18.05, -2.23],
    thickness: WALL_INT,
    exterior: false,
    openings: [
      {
        type: 'door',
        id: 'door-sovrum-1',
        label: 'Bedroom 1 Door',
        start: 0.69,
        end: 1.77,
        sill: 0,
        top: DOOR_HEIGHT,
        hinge: 'start',
        swingDir: 1, // swings into SOVRUM L (-Z)
        maxOpenDeg: 135,
        initialOpen: true,
      },
      {
        type: 'door',
        id: 'door-sovrum-2',
        label: 'Bedroom 2 Door',
        start: 3.76,
        end: 4.72,
        sill: 0,
        top: DOOR_HEIGHT,
        hinge: 'end',
        swingDir: 1, // swings up-left (-Z) into SOVRUM R
        maxOpenDeg: 112,
        initialOpen: true,
      },
    ],
  },

  // Partition between SOVRUM L (wide) and SOVRUM R (narrow)
  {
    id: 'int-sovrum-div',
    p1: [16.62, -2.30],
    p2: [16.62, -6.53],
    thickness: WALL_INT,
    exterior: false,
    openings: [],
  },

  // WC/D West partition wall
  {
    id: 'int-wcd-west',
    p1: [17.78, 0.00],
    p2: [17.78, -2.16],
    thickness: WALL_THIN,
    exterior: false,
    openings: [
      {
        type: 'door',
        id: 'door-wcd',
        label: 'Bathroom (WC/D) Door',
        start: 0.87,
        end: 1.87,
        sill: 0,
        top: DOOR_HEIGHT,
        hinge: 'end',
        swingDir: -1, // swings inward (+X) into WC/D
        maxOpenDeg: 95,
        initialOpen: true,
      },
    ],
  },
];

// Balcony slab & railing outside KÖK West wall
export const BALCONY = {
  xMin: -1.94,
  xMax: -0.40,
  zMin: -10.39,
  zMax: -7.70,
  railHeight: 1.05,
};

// Built-in fixtures & cabinetry (standard 0.60 m appliances/cabinets in 161 m² apartment)
export const FIXTURES = [
  // --- KÖK (8 x 0.60m = 4.80m counter run from x = 1.41 to 6.21, flush at East wall) ---
  { id: 'kok-dm', type: 'dishwasher', x: 1.41, z: -10.08, w: 0.60, d: 0.60, h: 0.90, label: 'DM' },
  { id: 'kok-sink', type: 'sink_counter', x: 2.01, z: -10.08, w: 1.20, d: 0.60, h: 0.90, label: '' },
  { id: 'kok-cab-1', type: 'counter', x: 3.21, z: -10.08, w: 0.60, d: 0.60, h: 0.90, label: '' },
  { id: 'kok-stove', type: 'stove', x: 3.81, z: -10.08, w: 0.60, d: 0.60, h: 0.90, label: 'S' },
  { id: 'kok-cab-3', type: 'counter', x: 4.41, z: -10.08, w: 0.60, d: 0.60, h: 0.90, label: '' },
  { id: 'kok-cab-4', type: 'counter', x: 5.01, z: -10.08, w: 0.60, d: 0.60, h: 0.90, label: '' },
  { id: 'kok-cab-5', type: 'counter', x: 5.61, z: -10.08, w: 0.60, d: 0.60, h: 0.90, label: '' },
  // Overhead wall cabinets
  { id: 'kok-upper', type: 'upper_cabinets', x: 1.41, z: -10.08, w: 4.80, d: 0.36, y0: 1.48, h: 0.92 },

  // --- KÖK East Wall: K (Kyl) & F (Frys) ---
  { id: 'kok-k', type: 'fridge', x: 5.61, z: -9.48, w: 0.60, d: 0.60, h: 2.08, label: 'K' },
  { id: 'kok-f', type: 'freezer', x: 5.61, z: -8.88, w: 0.60, d: 0.60, h: 2.08, label: 'F' },

  // --- HALL: coat niche ---
  { id: 'hall-niche', type: 'coat_rack', x: 9.69, z: -7.32, w: 0.60, d: 0.42, h: 2.00, label: '' },

  // --- WC (Guest half-bath) ---
  { id: 'wc-toilet', type: 'toilet', x: 11.33, z: -9.06, w: 0.64, d: 0.44, h: 0.80, facing: '-X' },
  { id: 'wc-sink', type: 'vanity', x: 11.25, z: -8.37, w: 0.48, d: 0.38, h: 0.86, facing: '-Z' },

  // --- VARDAGSRUM L (SE corner): Open fireplace (öppen spis) angled 45° towards the room ---
  {
    id: 'living-fireplace',
    type: 'open_fireplace',
    cornerX: 7.61,
    cornerZ: 0.00,
    arm: 1.32,
    returnD: 0.24,
    h: CEILING_HEIGHT,
    label: 'Öppen spis',
  },

  // --- PASSAGE: ST + 5 x G (spanning 4.71m flush along South wall from x = 13.01 to 17.72) ---
  { id: 'pas-st', type: 'wardrobe', x: 13.01, z: -0.60, w: 0.785, d: 0.60, h: 2.35, label: 'ST', doorFace: '-Z' },
  { id: 'pas-g1', type: 'wardrobe', x: 13.795, z: -0.60, w: 0.785, d: 0.60, h: 2.35, label: 'G', doorFace: '-Z' },
  { id: 'pas-g2', type: 'wardrobe', x: 14.58, z: -0.60, w: 0.785, d: 0.60, h: 2.35, label: 'G', doorFace: '-Z' },
  { id: 'pas-g3', type: 'wardrobe', x: 15.365, z: -0.60, w: 0.785, d: 0.60, h: 2.35, label: 'G', doorFace: '-Z' },
  { id: 'pas-g4', type: 'wardrobe', x: 16.15, z: -0.60, w: 0.785, d: 0.60, h: 2.35, label: 'G', doorFace: '-Z' },
  { id: 'pas-g5', type: 'wardrobe', x: 16.935, z: -0.60, w: 0.785, d: 0.60, h: 2.35, label: 'G', doorFace: '-Z' },

  // --- WC/D (Full Bathroom) ---
  { id: 'wcd-sink', type: 'vanity', x: 18.88, z: -1.95, w: 0.84, d: 0.46, h: 0.86, facing: '+Z' },
  { id: 'wcd-toilet', type: 'toilet', x: 18.45, z: -0.76, w: 0.44, d: 0.68, h: 0.80, facing: '-Z' },
  { id: 'wcd-shower', type: 'shower', x: 19.40, z: -1.12, w: 0.96, d: 1.08, h: 2.15, label: 'D' },
];

// Room polygons (net indoor sum = 161.0 m²)
export const ROOMS = [
  {
    id: 'entre',
    name: 'ENTRÉ',
    floorType: 'terrazzo',
    wallTheme: 'greige',
    labelPos: [7.14, -10.44],
    spawnPos: [7.02, -10.80],
    spawnYaw: Math.PI, // looking South (+Z) into Hall
    polygon: [
      [6.35, -11.65],
      [7.18, -11.65],
      [8.09, -10.48],
      [8.09, -9.21],
      [6.35, -9.21],
    ],
  },
  {
    id: 'hall',
    name: 'HALL',
    floorType: 'oak_plank',
    wallTheme: 'greige',
    labelPos: [7.02, -7.58],
    spawnPos: [7.02, -7.58],
    spawnYaw: Math.PI,
    polygon: [
      [6.35, -9.21],
      [10.69, -9.21],
      [10.69, -7.32],
      [7.61, -7.32],
      [7.61, -5.77],
      [6.35, -5.77],
    ],
  },
  {
    id: 'wc',
    name: 'WC',
    floorType: 'terrazzo',
    wallTheme: 'cool_grey',
    labelPos: [11.38, -8.62],
    spawnPos: [11.24, -8.56],
    spawnYaw: -Math.PI / 2,
    polygon: [
      [10.79, -9.25],
      [11.58, -9.45],
      [11.97, -9.12],
      [11.97, -7.99],
      [10.79, -7.99],
    ],
  },
  {
    id: 'kok',
    name: 'KÖK',
    floorType: 'oak_plank',
    floorElevation: KITCHEN_FLOOR_ELEVATION,
    wallTheme: 'cool_grey',
    labelPos: [3.10, -7.92],
    spawnPos: [3.10, -7.25],
    spawnYaw: 0,
    polygon: [
      [0.00, -10.08],
      [6.21, -10.08],
      [6.21, -5.77],
      [0.00, -5.77],
    ],
  },
  {
    id: 'balkong',
    name: 'BALKONG',
    floorType: 'balcony',
    wallTheme: 'exterior',
    outdoor: true,
    labelPos: [-1.17, -9.05],
    spawnPos: [-1.17, -8.80],
    spawnYaw: -Math.PI / 2,
    polygon: [
      [BALCONY.xMin, BALCONY.zMin],
      [BALCONY.xMax, BALCONY.zMin],
      [BALCONY.xMax, BALCONY.zMax],
      [BALCONY.xMin, BALCONY.zMax],
    ],
  },
  {
    id: 'vardagsrum-l',
    name: 'VARDAGSRUM / ALLRUM (West)',
    shortName: 'VARDAGSRUM /\nALLRUM',
    floorType: 'herringbone',
    wallTheme: 'cool_grey',
    labelPos: [3.80, -2.81],
    spawnPos: [3.80, -2.32],
    spawnYaw: 0,
    polygon: [
      [0.00, -5.63],
      [7.61, -5.63],
      [7.61, 0.00],
      [0.00, 0.00],
    ],
  },
  {
    id: 'vardagsrum-r',
    name: 'VARDAGSRUM / ALLRUM (East)',
    shortName: 'VARDAGSRUM /\nALLRUM',
    floorType: 'herringbone',
    wallTheme: 'striped_wainscot',
    labelPos: [10.35, -3.42],
    spawnPos: [10.22, -2.72],
    spawnYaw: 0,
    polygon: [
      [7.75, -7.18],
      [10.93, -7.18],
      [11.06, -7.89],
      [12.11, -7.89],
      [12.86, -6.28],
      [12.86, 0.00],
      [7.75, 0.00],
    ],
  },
  {
    id: 'sovrum-l',
    name: 'SOVRUM (West)',
    shortName: 'SOVRUM',
    floorType: 'oak_plank',
    wallTheme: 'cool_grey',
    labelPos: [14.80, -4.42],
    spawnPos: [14.80, -3.76],
    spawnYaw: 0,
    polygon: [
      [13.00, -5.76],
      [14.17, -6.53],
      [16.55, -6.53],
      [16.55, -2.30],
      [13.00, -2.30],
    ],
  },
  {
    id: 'sovrum-r',
    name: 'SOVRUM (East)',
    shortName: 'SOVRUM',
    floorType: 'oak_plank',
    wallTheme: 'cool_grey',
    labelPos: [17.84, -4.77],
    spawnPos: [17.74, -4.12],
    spawnYaw: 0,
    polygon: [
      [16.69, -6.53],
      [18.96, -6.53],
      [18.96, -3.30],
      [18.05, -3.30],
      [18.05, -2.30],
      [16.69, -2.30],
    ],
  },
  {
    id: 'passage',
    name: 'PASSAGE',
    floorType: 'oak_plank',
    wallTheme: 'greige',
    labelPos: [15.36, -1.44],
    spawnPos: [15.36, -1.44],
    spawnYaw: -Math.PI / 2,
    polygon: [
      [13.00, -2.16],
      [17.73, -2.16],
      [17.73, 0.00],
      [13.00, 0.00],
    ],
  },
  {
    id: 'wcd',
    name: 'WC/D',
    floorType: 'terrazzo',
    wallTheme: 'bath_tile',
    labelPos: [19.10, -1.03],
    spawnPos: [18.70, -1.46],
    spawnYaw: Math.PI,
    polygon: [
      [17.83, -1.97],
      [20.38, -1.97],
      [20.38, 0.00],
      [17.83, 0.00],
    ],
  },
];

// Point-in-polygon check for room detection & minimap click-to-teleport
export function pointInPolygon(x, z, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i];
    const [xj, zj] = poly[j];
    const intersect = zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function getRoomAt(x, z) {
  for (const room of ROOMS) {
    if (pointInPolygon(x, z, room.polygon)) {
      return room;
    }
  }
  return null;
}

// Floor surface elevation at world (x, z): KÖK is elevated +4 cm above adjacent indoor rooms
export function getFloorElevation(x, z) {
  if (x >= -0.05 && x <= 6.28 && z >= -10.10 && z <= -5.70) {
    return KITCHEN_FLOOR_ELEVATION;
  }
  if (x <= BALCONY.xMax && x >= BALCONY.xMin && z >= BALCONY.zMin && z <= BALCONY.zMax) {
    return -0.04;
  }
  return 0;
}

export function getRoomMeasurements(room) {
  if (!room?.polygon || room.polygon.length < 3) return null;
  const poly = room.polygon;
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  let areaTwice = 0;

  for (let i = 0; i < poly.length; i++) {
    const [x1, z1] = poly[i];
    const [x2, z2] = poly[(i + 1) % poly.length];
    if (x1 < minX) minX = x1;
    if (x1 > maxX) maxX = x1;
    if (z1 < minZ) minZ = z1;
    if (z1 > maxZ) maxZ = z1;
    areaTwice += x1 * z2 - x2 * z1;
  }

  const edges = [];
  for (let i = 0; i < poly.length; i++) {
    const p1 = poly[i];
    const p2 = poly[(i + 1) % poly.length];
    const dx = p2[0] - p1[0];
    const dz = p2[1] - p1[1];
    const len = Math.hypot(dx, dz);
    if (len < 0.85) continue;
    const ux = dx / len;
    const uz = dz / len;
    let nx = -uz;
    let nz = ux;
    const mx = (p1[0] + p2[0]) * 0.5;
    const mz = (p1[1] + p2[1]) * 0.5;
    if (!pointInPolygon(mx + nx * 0.05, mz + nz * 0.05, poly)) {
      nx = -nx;
      nz = -nz;
    }
    edges.push({ p1, p2, ux, uz, nx, nz, lengthM: len });
  }

  return {
    widthM: maxX - minX,
    depthM: maxZ - minZ,
    areaSqm: Math.abs(areaTwice) * 0.5,
    edges,
  };
}

export function getBoundingBox() {
  return {
    minX: -2.35,
    maxX: 21.15,
    minZ: -12.35,
    maxZ: 0.70,
  };
}
