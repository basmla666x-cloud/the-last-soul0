import { NF_AUDIO_LOGS } from './story';
import type { NfStageDef, SecretStageId } from './types';

const G = 520;

const logFor = (stageId: SecretStageId) => NF_AUDIO_LOGS.filter((l) => l.stageId === stageId);

export const NF_STAGES: Record<SecretStageId, NfStageDef> = {
  // ============================================================================
  // STAGE 1: THE AWAKENING (Abandoned Hospital)
  // ============================================================================
  nf_awakening: {
    id: 'nf_awakening',
    index: 1,
    titleEn: 'THE AWAKENING',
    titleAr: 'الاستيقاظ',
    subtitleEn: 'ABANDONED HOSPITAL',
    subtitleAr: 'المستشفى المهجور',
    psychStage: 'denial',
    musicTheme: 'nf_hospital',
    weather: 'drips',
    backdropVariant: 'hospital',
    width: 3100,
    height: 760,
    groundY: G,
    spawnX: 160,
    spawnY: G - 44,
    exitX: 2920,
    nextStageId: 'nf_left_behind',
    openingSceneId: 's1_mara_intro',
    palette: {
      skyTop: '#0a0f14',
      skyBottom: '#152028',
      fog: 'rgba(130, 155, 175, 0.14)',
      groundFill: '#11161c',
      groundTop: '#2c3944',
      accent: '#9a3a3a',
      light: 'rgba(170, 200, 220, 0.12)',
    },
    platforms: [
      // Continuous cold hospital floor
      { x: 0, y: G, w: 3100, h: 240, kind: 'tile' },
      // Ward upper balcony reachable via stairs / ladder
      { x: 860, y: 400, w: 460, h: 18, kind: 'steel', oneWay: true },
      { x: 1460, y: 400, w: 360, h: 18, kind: 'steel', oneWay: true },
      // Electronic door sealed until generator is switched on!
      { x: 1920, y: 260, w: 28, h: G - 260, kind: 'steel', gateId: 'hosp_door_1' },
      // Elevator ride platform leading to final corridor exit
      { x: 2260, y: 430, w: 120, h: 16, kind: 'steel', oneWay: true, moveAxis: 'y', moveRange: 110, movePeriod: 4.4 },
      { x: 2480, y: 360, w: 580, h: 18, kind: 'concrete', oneWay: true },
      { x: 2040, y: 438, w: 150, h: 16, kind: 'steel', oneWay: true },
    ],
    ladders: [
      { id: 'hosp_lad_1', x: 960, y: 400, h: G - 400 },
      { id: 'hosp_lad_2', x: 1680, y: 400, h: G - 400 },
    ],
    interactables: [
      {
        id: 'hosp_mirror',
        kind: 'mirror',
        x: 340,
        y: G - 96,
        w: 48,
        h: 96,
        labelEn: 'Broken Mirror',
        labelAr: 'مرآة مكسورة',
        revisitTextEn: 'The reflection moved half a second too late.',
        revisitTextAr: 'تحرك الانعكاس بعد نصف ثانية.',
      },
      {
        id: 'hosp_mara_npc',
        kind: 'npc',
        character: 'mara',
        x: 560,
        y: G - 88,
        w: 44,
        h: 88,
        labelEn: 'Mara',
        labelAr: 'مارا',
        sceneId: 's1_mara_intro',
      },
      {
        id: 'hosp_clock',
        kind: 'clock',
        x: 720,
        y: G - 135,
        w: 36,
        h: 36,
        labelEn: 'Stopped Clock · 10:15',
        labelAr: 'ساعة متوقفة · ١٠:١٥',
      },
      {
        id: 'hosp_gen',
        kind: 'generator',
        x: 1540,
        y: 340,
        w: 58,
        h: 60,
        labelEn: 'Power Generator',
        labelAr: 'المولد الكهربائي',
        unlocksGateId: 'hosp_door_1',
      },
      {
        id: 'hosp_wall_revisit',
        kind: 'wallText',
        x: 2150,
        y: G - 80,
        w: 48,
        h: 80,
        labelEn: 'Hallway Wall',
        labelAr: 'جدار الممر',
        revisitTextEn: 'Written in dust: "You stopped listening."',
        revisitTextAr: 'مكتوب على الغبار: "توقفت عن الاستماع."',
      },
      {
        id: 'hosp_elevator_exit',
        kind: 'elevator',
        x: 2880,
        y: G - 110,
        w: 76,
        h: 110,
        labelEn: 'Old Elevator',
        labelAr: 'المصعد القديم',
        isStageExit: true,
      },
    ],
    hazards: [
      { x: 1320, y: G - 16, w: 96, h: 16, kind: 'glitch', damage: 12 },
    ],
    enemies: [
      { id: 'hp_1', kind: 'hollow_patient', x: 1080, y: G - 56, patrolMinX: 900, patrolMaxX: 1300 },
      { id: 'hp_2', kind: 'hollow_patient', x: 1600, y: G - 56, patrolMinX: 1380, patrolMaxX: 1840 },
      { id: 'hp_3', kind: 'hollow_patient', x: 2540, y: G - 56, patrolMinX: 2220, patrolMaxX: 2780 },
    ],
    audioLogs: logFor('nf_awakening'),
    bgFigures: [
      { id: 'bf_h1', character: 'witness', x: 1820, y: 400, vanishOnLook: true },
    ],
  },

  // ============================================================================
  // STAGE 2: THE ONES LEFT BEHIND (Old Rainy Neighborhood)
  // ============================================================================
  nf_left_behind: {
    id: 'nf_left_behind',
    index: 2,
    titleEn: 'THE ONES LEFT BEHIND',
    titleAr: 'الذين تُركوا خلفك',
    subtitleEn: 'OLD NEIGHBORHOOD',
    subtitleAr: 'الحي القديم',
    psychStage: 'resentment',
    musicTheme: 'nf_neighborhood',
    weather: 'rain',
    backdropVariant: 'neighborhood',
    width: 3400,
    height: 760,
    groundY: G,
    spawnX: 120,
    spawnY: G - 44,
    exitX: 3250,
    nextStageId: 'nf_no_escape',
    palette: {
      skyTop: '#080b12',
      skyBottom: '#1c2430',
      fog: 'rgba(110, 125, 145, 0.16)',
      groundFill: '#12151b',
      groundTop: '#313742',
      accent: '#7a8a9e',
      light: 'rgba(205, 195, 165, 0.10)',
    },
    platforms: [
      { x: 0, y: G, w: 3400, h: 240, kind: 'concrete' },
      // Multi-story balconies across abandoned homes
      { x: 420, y: 420, w: 280, h: 16, kind: 'wood', oneWay: true },
      { x: 820, y: 360, w: 260, h: 16, kind: 'wood', oneWay: true },
      { x: 1220, y: 410, w: 340, h: 16, kind: 'stone', oneWay: true },
      { x: 1700, y: 370, w: 240, h: 16, kind: 'wood', oneWay: true },
      // Boss arena raised side ledges
      { x: 2420, y: 410, w: 150, h: 14, kind: 'wood', oneWay: true },
      { x: 2920, y: 410, w: 150, h: 14, kind: 'wood', oneWay: true },
      // Boss arena gate
      { x: 2290, y: 240, w: 26, h: G - 240, kind: 'stone', bossGate: true },
    ],
    ladders: [
      { id: 'nb_lad_1', x: 520, y: 420, h: G - 420 },
    ],
    interactables: [
      {
        id: 'nb_photo',
        kind: 'photo',
        x: 340,
        y: G - 82,
        w: 44,
        h: 82,
        labelEn: 'Scratched Family Photo',
        labelAr: 'صورة عائلية مخدوشة',
        sceneId: 's2_witness_house',
        revisitTextEn: 'Only your face was scratched out.',
        revisitTextAr: 'وجهك وحده هو الذي خُدش.',
      },
      {
        id: 'nb_mara_npc',
        kind: 'npc',
        character: 'mara',
        x: 1120,
        y: G - 88,
        w: 44,
        h: 88,
        labelEn: 'Mara',
        labelAr: 'مارا',
        sceneId: 's2_mara_street',
      },
      {
        id: 'nb_exit_door',
        kind: 'door',
        x: 3220,
        y: G - 104,
        w: 62,
        h: 104,
        labelEn: 'Basement Stairs',
        labelAr: 'درج القبو',
        isStageExit: true,
      },
    ],
    hazards: [
      { x: 1560, y: G - 18, w: 110, h: 18, kind: 'spikes', damage: 14 },
    ],
    enemies: [
      { id: 'lb_1', kind: 'left_behind', x: 760, y: G - 56, patrolMinX: 600, patrolMaxX: 980 },
      { id: 'lb_2', kind: 'left_behind', x: 1380, y: G - 56, patrolMinX: 1200, patrolMaxX: 1620 },
      { id: 'lb_3', kind: 'left_behind', x: 1960, y: G - 56, patrolMinX: 1740, patrolMaxX: 2180 },
    ],
    boss: {
      id: 'the_abandoned',
      nameEn: 'THE ABANDONED',
      nameAr: 'المتروكون',
      spawnX: 2790,
      spawnY: G - 104,
      arenaMinX: 2320,
      arenaMaxX: 3180,
      triggerX: 2420,
      maxHp: 220,
      phases: 2,
    },
    audioLogs: logFor('nf_left_behind'),
    bgFigures: [
      { id: 'bf_n1', character: 'witness', x: 960, y: 360, vanishOnLook: true },
      { id: 'bf_n2', character: 'mother_echo', x: 1820, y: 370, vanishOnLook: true, onlyOnRevisit: false },
    ],
  },

  // ============================================================================
  // STAGE 3: NO ESCAPE (Subterranean Industrial Prison)
  // ============================================================================
  nf_no_escape: {
    id: 'nf_no_escape',
    index: 3,
    titleEn: 'NO ESCAPE',
    titleAr: 'لا مهرب',
    subtitleEn: 'SUBTERRANEAN PRISON',
    subtitleAr: 'السجن الصناعي تحت الأرض',
    psychStage: 'anger',
    musicTheme: 'nf_prison',
    weather: 'none',
    backdropVariant: 'prison',
    width: 3600,
    height: 760,
    groundY: G,
    spawnX: 120,
    spawnY: G - 44,
    exitX: 3440,
    nextStageId: 'nf_child',
    palette: {
      skyTop: '#0b0809',
      skyBottom: '#1c1514',
      fog: 'rgba(130, 85, 72, 0.14)',
      groundFill: '#141112',
      groundTop: '#3d2f2b',
      accent: '#b4483a',
      light: 'rgba(220, 125, 85, 0.11)',
    },
    platforms: [
      { x: 0, y: G, w: 1200, h: 240, kind: 'steel' },
      { x: 1320, y: G, w: 2280, h: 240, kind: 'steel' },
      // Crumbling gap bridge
      { x: 1200, y: G, w: 120, h: 16, kind: 'crumble', crumble: true },
      // Multi-floor cellblocks
      { x: 520, y: 400, w: 420, h: 16, kind: 'catwalk', oneWay: true },
      { x: 1060, y: 370, w: 300, h: 16, kind: 'crumble', oneWay: true, crumble: true },
      { x: 1500, y: 370, w: 500, h: 16, kind: 'catwalk', oneWay: true },
      // Prison lever gate
      { x: 2140, y: 240, w: 30, h: G - 240, kind: 'steel', gateId: 'prison_gate_1' },
      // Keeper arena ledges
      { x: 2480, y: 410, w: 160, h: 14, kind: 'catwalk', oneWay: true },
      { x: 3060, y: 410, w: 160, h: 14, kind: 'catwalk', oneWay: true },
      { x: 2360, y: 240, w: 28, h: G - 240, kind: 'steel', bossGate: true },
    ],
    ladders: [
      { id: 'pr_lad_1', x: 640, y: 400, h: G - 400 },
      { id: 'pr_lad_2', x: 1620, y: 370, h: G - 370 },
    ],
    interactables: [
      {
        id: 'pr_lever_1',
        kind: 'lever',
        x: 1860,
        y: 312,
        w: 44,
        h: 58,
        labelEn: 'Cellblock Lever',
        labelAr: 'رافعة الزنزانة',
        unlocksGateId: 'prison_gate_1',
      },
      {
        id: 'pr_exit_door',
        kind: 'door',
        x: 3420,
        y: G - 106,
        w: 64,
        h: 106,
        labelEn: 'Unlocked Iron Door',
        labelAr: 'الباب الحديدي المفتوح',
        isStageExit: true,
      },
    ],
    hazards: [
      { x: 960, y: 220, w: 26, h: 190, kind: 'chain', period: 2.8, phase: 0, damage: 15 },
      { x: 1420, y: 210, w: 26, h: 200, kind: 'chain', period: 3.1, phase: 0.4, damage: 15 },
    ],
    enemies: [
      { id: 'pr_1', kind: 'prisoner', x: 820, y: G - 58, patrolMinX: 600, patrolMaxX: 1120 },
      { id: 'pr_2', kind: 'prisoner', x: 1680, y: G - 58, patrolMinX: 1420, patrolMaxX: 2060 },
      { id: 'pr_3', kind: 'prisoner', x: 1700, y: 312, patrolMinX: 1520, patrolMaxX: 1960 },
    ],
    boss: {
      id: 'the_keeper',
      nameEn: 'THE KEEPER',
      nameAr: 'الحارس',
      spawnX: 2940,
      spawnY: G - 110,
      arenaMinX: 2390,
      arenaMaxX: 3340,
      triggerX: 2500,
      maxHp: 280,
      phases: 2,
      preSceneId: 's3_keeper_pre',
      postSceneId: 's3_keeper_post',
    },
    audioLogs: logFor('nf_no_escape'),
    bgFigures: [
      { id: 'bf_p1', character: 'witness', x: 1200, y: 370, vanishOnLook: true },
    ],
  },

  // ============================================================================
  // STAGE 4: THE CHILD WHO REMEMBERED (Old School)
  // ============================================================================
  nf_child: {
    id: 'nf_child',
    index: 4,
    titleEn: 'THE CHILD WHO REMEMBERED',
    titleAr: 'الطفل الذي تذكّر',
    subtitleEn: 'OLD SCHOOL',
    subtitleAr: 'المدرسة القديمة',
    psychStage: 'fracture',
    musicTheme: 'nf_school',
    weather: 'fog',
    backdropVariant: 'school',
    width: 3000,
    height: 760,
    groundY: G,
    spawnX: 130,
    spawnY: G - 44,
    exitX: 2820,
    nextStageId: 'nf_created',
    palette: {
      skyTop: '#121311',
      skyBottom: '#252620',
      fog: 'rgba(195, 192, 168, 0.14)',
      groundFill: '#171614',
      groundTop: '#4a4337',
      accent: '#b8aa82',
      light: 'rgba(235, 224, 185, 0.12)',
    },
    platforms: [
      { x: 0, y: G, w: 3000, h: 240, kind: 'wood' },
      // Surreal floating classroom ledges
      { x: 640, y: 428, w: 240, h: 16, kind: 'wood', oneWay: true },
      { x: 1020, y: 368, w: 280, h: 16, kind: 'wood', oneWay: true },
      { x: 1460, y: 428, w: 240, h: 16, kind: 'wood', oneWay: true },
      { x: 1860, y: 378, w: 260, h: 16, kind: 'wood', oneWay: true },
      // Door sealed until chalkboard memories are ordered (I -> II -> III)
      { x: 2280, y: 240, w: 28, h: G - 240, kind: 'wood', gateId: 'school_gate_1' },
    ],
    ladders: [],
    interactables: [
      {
        id: 'sch_child_intro',
        kind: 'npc',
        character: 'child',
        x: 420,
        y: G - 68,
        w: 40,
        h: 68,
        labelEn: 'The Child',
        labelAr: 'الطفل',
        sceneId: 's4_child_chalk',
      },
      {
        id: 'sch_chalk_1',
        kind: 'chalkboard',
        x: 740,
        y: 356,
        w: 84,
        h: 72,
        labelEn: 'Chalkboard I · Laughter',
        labelAr: 'سبورة ١ · الضحك',
        puzzleGroup: 'school_mem',
        puzzleOrder: 1,
        unlocksGateId: 'school_gate_1',
      },
      {
        id: 'sch_chalk_2',
        kind: 'chalkboard',
        x: 1120,
        y: 296,
        w: 84,
        h: 72,
        labelEn: 'Chalkboard II · Shouting',
        labelAr: 'سبورة ٢ · الصراخ',
        puzzleGroup: 'school_mem',
        puzzleOrder: 2,
        unlocksGateId: 'school_gate_1',
      },
      {
        id: 'sch_chalk_3',
        kind: 'chalkboard',
        x: 1960,
        y: 306,
        w: 84,
        h: 72,
        labelEn: 'Chalkboard III · Alone',
        labelAr: 'سبورة ٣ · الوحدة',
        puzzleGroup: 'school_mem',
        puzzleOrder: 3,
        unlocksGateId: 'school_gate_1',
      },
      {
        id: 'sch_child_end',
        kind: 'npc',
        character: 'child',
        x: 2560,
        y: G - 68,
        w: 40,
        h: 68,
        labelEn: 'The Child',
        labelAr: 'الطفل',
        sceneId: 's4_child_end',
      },
      {
        id: 'sch_exit_door',
        kind: 'door',
        x: 2800,
        y: G - 104,
        w: 62,
        h: 104,
        labelEn: 'Hallway Door',
        labelAr: 'باب الممر',
        isStageExit: true,
      },
    ],
    hazards: [],
    enemies: [
      { id: 'cl_1', kind: 'classmate', x: 960, y: G - 48, patrolMinX: 780, patrolMaxX: 1280 },
      { id: 'cl_2', kind: 'classmate', x: 1580, y: G - 48, patrolMinX: 1380, patrolMaxX: 1860 },
      { id: 'cl_3', kind: 'classmate', x: 2040, y: G - 48, patrolMinX: 1820, patrolMaxX: 2220 },
    ],
    audioLogs: logFor('nf_child'),
    bgFigures: [
      { id: 'bf_s1', character: 'mother_echo', x: 1540, y: 428, vanishOnLook: true },
    ],
  },

  // ============================================================================
  // STAGE 5: WHAT YOU CREATED (Massive Industrial Factory)
  // ============================================================================
  nf_created: {
    id: 'nf_created',
    index: 5,
    titleEn: 'WHAT YOU CREATED',
    titleAr: 'ما صنعته',
    subtitleEn: 'THE FACTORY',
    subtitleAr: 'المصنع الضخم',
    psychStage: 'confrontation',
    musicTheme: 'nf_factory',
    weather: 'embers',
    backdropVariant: 'factory',
    width: 3500,
    height: 760,
    groundY: G,
    spawnX: 120,
    spawnY: G - 44,
    exitX: 3340,
    nextStageId: 'nf_drowned',
    palette: {
      skyTop: '#120b09',
      skyBottom: '#2b1610',
      fog: 'rgba(180, 92, 58, 0.14)',
      groundFill: '#16110f',
      groundTop: '#4c3227',
      accent: '#d05b3b',
      light: 'rgba(240, 125, 65, 0.14)',
    },
    platforms: [
      { x: 0, y: G, w: 3500, h: 240, kind: 'steel' },
      // Conveyor belts pushing backward/forward
      { x: 460, y: 426, w: 360, h: 18, kind: 'conveyor', oneWay: true, conveyorVx: -95 },
      { x: 960, y: 400, w: 340, h: 18, kind: 'conveyor', oneWay: true, conveyorVx: 105 },
      // Moving industrial lift
      { x: 1420, y: 420, w: 130, h: 16, kind: 'steel', oneWay: true, moveAxis: 'y', moveRange: 115, movePeriod: 3.8 },
      { x: 1680, y: 368, w: 460, h: 18, kind: 'catwalk', oneWay: true },
      // Boss arena ledges
      { x: 2440, y: 406, w: 150, h: 14, kind: 'catwalk', oneWay: true },
      { x: 2940, y: 406, w: 150, h: 14, kind: 'catwalk', oneWay: true },
      { x: 2290, y: 240, w: 30, h: G - 240, kind: 'steel', bossGate: true },
    ],
    ladders: [
      { id: 'fac_lad_1', x: 1740, y: 368, h: G - 368 },
    ],
    interactables: [
      {
        id: 'fac_witness_intro',
        kind: 'npc',
        character: 'witness',
        x: 340,
        y: G - 96,
        w: 44,
        h: 96,
        labelEn: 'The Witness',
        labelAr: 'الشاهد',
        sceneId: 's5_witness_factory',
      },
      {
        id: 'fac_exit_door',
        kind: 'door',
        x: 3320,
        y: G - 104,
        w: 62,
        h: 104,
        labelEn: 'Flooded Tunnel',
        labelAr: 'النفق الغارق',
        isStageExit: true,
      },
    ],
    hazards: [
      { x: 860, y: G - 96, w: 46, h: 96, kind: 'steam', period: 2.6, phase: 0, damage: 14 },
      { x: 1560, y: G - 96, w: 46, h: 96, kind: 'steam', period: 2.6, phase: 0.5, damage: 14 },
      { x: 2120, y: G - 96, w: 46, h: 96, kind: 'steam', period: 3.0, phase: 0.2, damage: 14 },
    ],
    enemies: [
      { id: 'fn_1', kind: 'furnace', x: 1120, y: G - 62, patrolMinX: 920, patrolMaxX: 1380 },
      { id: 'fn_2', kind: 'furnace', x: 1920, y: G - 62, patrolMinX: 1680, patrolMaxX: 2180 },
    ],
    boss: {
      id: 'the_consequence',
      nameEn: 'THE CONSEQUENCE',
      nameAr: 'النتيجة',
      spawnX: 2840,
      spawnY: G - 116,
      arenaMinX: 2320,
      arenaMaxX: 3240,
      triggerX: 2430,
      maxHp: 300,
      phases: 2,
      postSceneId: 's5_consequence_post',
    },
    audioLogs: logFor('nf_created'),
    bgFigures: [
      { id: 'bf_f1', character: 'witness', x: 2040, y: 368, vanishOnLook: true },
    ],
  },

  // ============================================================================
  // STAGE 6: THE DROWNED MEMORIES (Flooded City & Station)
  // ============================================================================
  nf_drowned: {
    id: 'nf_drowned',
    index: 6,
    titleEn: 'THE DROWNED MEMORIES',
    titleAr: 'الذكريات الغارقة',
    subtitleEn: 'FLOODED STATION',
    subtitleAr: 'المدينة الغارقة',
    psychStage: 'grief',
    musicTheme: 'nf_drowned',
    weather: 'underwater',
    backdropVariant: 'drowned',
    width: 3100,
    height: 760,
    groundY: G,
    spawnX: 120,
    spawnY: G - 44,
    exitX: 2920,
    nextStageId: 'nf_everyone',
    waterLevelY: 478,
    palette: {
      skyTop: '#060c14',
      skyBottom: '#132436',
      fog: 'rgba(95, 145, 185, 0.16)',
      groundFill: '#0e1722',
      groundTop: '#243c52',
      accent: '#5b8fb8',
      light: 'rgba(130, 185, 225, 0.12)',
    },
    platforms: [
      { x: 0, y: G, w: 3100, h: 240, kind: 'stone' },
      // Floating flooded station walkways
      { x: 640, y: 432, w: 220, h: 16, kind: 'floating', oneWay: true, moveAxis: 'y', moveRange: 18, movePeriod: 3.2 },
      { x: 980, y: 400, w: 280, h: 16, kind: 'floating', oneWay: true, moveAxis: 'y', moveRange: 14, movePeriod: 3.8 },
      { x: 1400, y: 420, w: 260, h: 16, kind: 'floating', oneWay: true, moveAxis: 'y', moveRange: 16, movePeriod: 3.5 },
      // Water pump gate
      { x: 2040, y: 240, w: 28, h: G - 240, kind: 'steel', gateId: 'pump_gate_1' },
    ],
    ladders: [],
    interactables: [
      {
        id: 'dr_clock',
        kind: 'clock',
        x: 310,
        y: G - 130,
        w: 44,
        h: 44,
        labelEn: 'Station Clock · 10:15',
        labelAr: 'ساعة المحطة · ١٠:١٥',
      },
      {
        id: 'dr_phone',
        kind: 'phone',
        x: 470,
        y: G - 88,
        w: 42,
        h: 88,
        labelEn: 'Missed Call · 10:15',
        labelAr: 'مكالمة فائتة · ١٠:١٥',
        sceneId: 's6_mother_echo',
      },
      {
        id: 'dr_pump',
        kind: 'pump',
        x: 1520,
        y: 360,
        w: 56,
        h: 60,
        labelEn: 'Water Pump',
        labelAr: 'مضخة المياه',
        unlocksGateId: 'pump_gate_1',
      },
      {
        id: 'dr_exit_door',
        kind: 'door',
        x: 2900,
        y: G - 104,
        w: 62,
        h: 104,
        labelEn: 'Forest Archway',
        labelAr: 'بوابة الغابة',
        isStageExit: true,
      },
    ],
    hazards: [],
    enemies: [
      { id: 'dr_1', kind: 'drowned', x: 860, y: G - 56, patrolMinX: 640, patrolMaxX: 1180 },
      { id: 'dr_2', kind: 'drowned', x: 1420, y: G - 56, patrolMinX: 1200, patrolMaxX: 1740 },
      { id: 'dr_3', kind: 'drowned', x: 2560, y: G - 56, patrolMinX: 2200, patrolMaxX: 2780 },
    ],
    audioLogs: logFor('nf_drowned'),
    bgFigures: [
      { id: 'bf_d1', character: 'mother_echo', x: 1840, y: G - 88, vanishOnLook: true },
    ],
  },

  // ============================================================================
  // STAGE 7: EVERYONE REMEMBERS (Distorted Memory Forest)
  // ============================================================================
  nf_everyone: {
    id: 'nf_everyone',
    index: 7,
    titleEn: 'EVERYONE REMEMBERS',
    titleAr: 'الجميع يتذكر',
    subtitleEn: 'MEMORY FOREST',
    subtitleAr: 'غابة الذكريات',
    psychStage: 'exhaustion',
    musicTheme: 'nf_forest',
    weather: 'fog',
    backdropVariant: 'forest',
    width: 3600,
    height: 760,
    groundY: G,
    spawnX: 130,
    spawnY: G - 44,
    exitX: 3440,
    nextStageId: 'nf_no_forgiveness',
    palette: {
      skyTop: '#08080a',
      skyBottom: '#1a181e',
      fog: 'rgba(130, 122, 138, 0.16)',
      groundFill: '#0e0d10',
      groundTop: '#2b2830',
      accent: '#8a6d7a',
      light: 'rgba(180, 170, 190, 0.10)',
    },
    platforms: [
      { x: 0, y: G, w: 3600, h: 240, kind: 'stone' },
      { x: 780, y: 422, w: 220, h: 14, kind: 'stone', oneWay: true },
      { x: 1380, y: 410, w: 260, h: 14, kind: 'stone', oneWay: true },
      { x: 2480, y: 410, w: 160, h: 14, kind: 'stone', oneWay: true },
      { x: 2980, y: 410, w: 160, h: 14, kind: 'stone', oneWay: true },
      { x: 2280, y: 240, w: 28, h: G - 240, kind: 'stone', bossGate: true },
    ],
    ladders: [],
    interactables: [
      {
        id: 'ev_gather',
        kind: 'npc',
        character: 'mara',
        x: 460,
        y: G - 88,
        w: 44,
        h: 88,
        labelEn: 'Mara, Child & Witness',
        labelAr: 'مارا والطفل والشاهد',
        sceneId: 's7_everyone_talks',
      },
      {
        id: 'ev_exit_door',
        kind: 'door',
        x: 3420,
        y: G - 106,
        w: 64,
        h: 106,
        labelEn: 'Final City Gate',
        labelAr: 'بوابة المدينة الأخيرة',
        isStageExit: true,
      },
    ],
    hazards: [],
    enemies: [
      { id: 'rm_1', kind: 'remembered', x: 960, y: G - 56, patrolMinX: 740, patrolMaxX: 1260 },
      { id: 'rm_2', kind: 'remembered', x: 1580, y: G - 56, patrolMinX: 1320, patrolMaxX: 1920 },
      { id: 'rm_3', kind: 'remembered', x: 2040, y: G - 56, patrolMinX: 1840, patrolMaxX: 2240 },
    ],
    boss: {
      id: 'echo_despair',
      nameEn: 'ECHOES OF THE SIX',
      nameAr: 'أصداء الزعماء الستة',
      spawnX: 2880,
      spawnY: G - 110,
      arenaMinX: 2310,
      arenaMaxX: 3320,
      triggerX: 2440,
      maxHp: 320,
      phases: 3,
    },
    audioLogs: logFor('nf_everyone'),
    bgFigures: [
      { id: 'bf_e1', character: 'child', x: 640, y: G - 68, vanishOnLook: false },
      { id: 'bf_e2', character: 'witness', x: 760, y: G - 96, vanishOnLook: false },
    ],
  },

  // ============================================================================
  // STAGE 8: NO FORGIVENESS (Gothic Final City & Abandoned Church)
  // ============================================================================
  nf_no_forgiveness: {
    id: 'nf_no_forgiveness',
    index: 8,
    titleEn: 'NO FORGIVENESS',
    titleAr: 'لا غفران',
    subtitleEn: 'THE FINAL CHURCH',
    subtitleAr: 'الكنيسة الأخيرة',
    psychStage: 'confession',
    musicTheme: 'silence',
    weather: 'redRain',
    backdropVariant: 'cathedral',
    width: 3000,
    height: 760,
    groundY: G,
    spawnX: 120,
    spawnY: G - 44,
    exitX: 2880,
    isFinalStage: true,
    palette: {
      skyTop: '#050406',
      skyBottom: '#1a0c0e',
      fog: 'rgba(135, 36, 42, 0.14)',
      groundFill: '#0e0b0d',
      groundTop: '#332426',
      accent: '#a82f35',
      light: 'rgba(195, 70, 68, 0.12)',
    },
    platforms: [
      { x: 0, y: G, w: 3000, h: 240, kind: 'stone' },
      // Monumental gothic church stairs
      { x: 760, y: 472, w: 220, h: 48, kind: 'stairs' },
      { x: 980, y: 432, w: 200, h: 88, kind: 'stairs' },
      { x: 1180, y: 472, w: 180, h: 48, kind: 'stairs' },
      // Cathedral arena platforms
      { x: 1820, y: 410, w: 160, h: 14, kind: 'stone', oneWay: true },
      { x: 2420, y: 410, w: 160, h: 14, kind: 'stone', oneWay: true },
      { x: 1640, y: 200, w: 30, h: G - 200, kind: 'stone', bossGate: true },
    ],
    ladders: [],
    interactables: [
      {
        id: 'nf_witness_final',
        kind: 'npc',
        character: 'witness',
        x: 520,
        y: G - 96,
        w: 44,
        h: 96,
        labelEn: 'The Witness',
        labelAr: 'الشاهد',
        sceneId: 's8_witness_walk',
      },
    ],
    hazards: [],
    enemies: [],
    boss: {
      id: 'the_final_judge',
      nameEn: 'THE FINAL JUDGE',
      nameAr: 'القاضي الأخير',
      spawnX: 2220,
      spawnY: G - 134,
      arenaMinX: 1670,
      arenaMaxX: 2820,
      triggerX: 1760,
      maxHp: 420,
      phases: 3,
      preSceneId: 's8_judge_pre',
    },
    audioLogs: logFor('nf_no_forgiveness'),
    bgFigures: [
      { id: 'bf_c1', character: 'mara', x: 340, y: G - 88, vanishOnLook: true },
      { id: 'bf_c2', character: 'mother_echo', x: 1080, y: 344, vanishOnLook: true },
    ],
  },
};

// === PART II WORLD RECONSTRUCTION & EXPANSION BLUEPRINTS ===
// Enriches all 8 Part II stages with curated gothic-demonic props, destructible reliquaries,
// rare Soul/Thermal chests, secret elevated alcoves, and Lucifer's Staff acolytes / warped creatures.
(function enrichPartTwoStages() {
  const s1 = NF_STAGES.nf_awakening;
  s1.props = [
    { id: 's1_p1', kind: 'saint_statue', x: 260, y: G, scale: 1.15 },
    { id: 's1_p2', kind: 'crimson_banner', x: 420, y: G - 220, scale: 1.0 },
    { id: 's1_p3', kind: 'ritual_brazier', x: 640, y: G, scale: 0.9 },
    { id: 's1_p4', kind: 'gibbet_cage', x: 960, y: 120, scale: 0.95 },
    { id: 's1_p5', kind: 'reliquary_shrine', x: 1320, y: G, scale: 1.05 },
    { id: 's1_p6', kind: 'bone_arch', x: 1680, y: G, scale: 1.25 },
    { id: 's1_p7', kind: 'swaying_chain', x: 1840, y: 0, scale: 1 },
    { id: 's1_p8', kind: 'soul_furnace', x: 2040, y: G, scale: 1.05 },
    { id: 's1_p9', kind: 'crimson_banner', x: 2290, y: G - 220, scale: 1.0 },
    { id: 's1_p10', kind: 'sacrificial_altar', x: 2490, y: G, scale: 1.0 },
    { id: 's1_p11', kind: 'torch', x: 520, y: G, scale: 1.0 },
    { id: 's1_p12', kind: 'torch', x: 1480, y: G, scale: 1.0 },
    { id: 's1_p13', kind: 'infernal_gate', x: s1.exitX, y: G, scale: 1.18 },
  ];
  s1.platforms.push(
    { x: 1520, y: 420, w: 190, h: 16, kind: 'stone', oneWay: true },
    { x: 1790, y: 350, w: 180, h: 16, kind: 'stone', oneWay: true }
  );
  s1.secretRooms = [{ id: 's1_sec', x: 1790, y: 275, w: 180, h: 75 }];
  s1.chests = [
    { id: 's1_ch_thermal', x: 1880, y: 350, thermal: true, souls: 6, redEnergy: 45 },
  ];
  s1.destructibles = [
    { id: 's1_d1', x: 760, y: G, kind: 'urn', soulDrop: 2, redEnergyDrop: 18 },
    { id: 's1_d2', x: 1590, y: G, kind: 'reliquary', soulDrop: 3, redEnergyDrop: 22 },
  ];
  s1.enemies.push(
    { id: 's1_e_bone', kind: 'bone_crawler', x: 1740, y: G - 48, patrolMinX: 1520, patrolMaxX: 1960 },
    { id: 's1_e_wing', kind: 'winged_horror', x: 2140, y: G - 185, patrolMinX: 1900, patrolMaxX: 2360 }
  );

  const s2 = NF_STAGES.nf_left_behind;
  s2.props = [
    { id: 's2_p1', kind: 'bone_arch', x: 300, y: G, scale: 1.25 },
    { id: 's2_p2', kind: 'saint_statue', x: 640, y: G, scale: 1.1 },
    { id: 's2_p3', kind: 'gibbet_cage', x: 880, y: 110, scale: 0.9 },
    { id: 's2_p4', kind: 'ritual_brazier', x: 1080, y: G, scale: 0.92 },
    { id: 's2_p5', kind: 'crimson_banner', x: 1360, y: G - 230, scale: 1.05 },
    { id: 's2_p6', kind: 'reliquary_shrine', x: 1780, y: G, scale: 1.0 },
    { id: 's2_p7', kind: 'soul_furnace', x: 2140, y: G, scale: 1.05 },
    { id: 's2_p8', kind: 'sacrificial_altar', x: 2560, y: G, scale: 1.0 },
    { id: 's2_p9', kind: 'swaying_chain', x: 2220, y: 0, scale: 1 },
    { id: 's2_p10', kind: 'torch', x: 480, y: G, scale: 1.0 },
    { id: 's2_p11', kind: 'torch', x: 1580, y: G, scale: 1.0 },
    { id: 's2_p12', kind: 'infernal_gate', x: s2.exitX, y: G, scale: 1.2 },
  ];
  s2.platforms.push(
    { x: 1220, y: 425, w: 190, h: 16, kind: 'catwalk', oneWay: true },
    { x: 1960, y: 355, w: 200, h: 16, kind: 'stone', oneWay: true }
  );
  s2.secretRooms = [{ id: 's2_sec', x: 1960, y: 280, w: 200, h: 75 }];
  s2.chests = [
    { id: 's2_ch_soul', x: 2060, y: 355, thermal: false, souls: 8, redEnergy: 30 },
  ];
  s2.destructibles = [
    { id: 's2_d1', x: 960, y: G, kind: 'crate', soulDrop: 2, redEnergyDrop: 16 },
    { id: 's2_d2', x: 2340, y: G, kind: 'urn', soulDrop: 3, redEnergyDrop: 24 },
  ];
  s2.enemies.push(
    { id: 's2_e_aco', kind: 'lucifer_acolyte', x: 1980, y: G - 76, patrolMinX: 1760, patrolMaxX: 2240 },
    { id: 's2_e_wing', kind: 'winged_horror', x: 1480, y: G - 190, patrolMinX: 1220, patrolMaxX: 1780 }
  );

  const s3 = NF_STAGES.nf_no_escape;
  s3.props = [
    { id: 's3_p1', kind: 'gibbet_cage', x: 380, y: 100, scale: 1.0 },
    { id: 's3_p2', kind: 'gibbet_cage', x: 920, y: 120, scale: 0.92 },
    { id: 's3_p3', kind: 'sacrificial_altar', x: 640, y: G, scale: 1.0 },
    { id: 's3_p4', kind: 'bone_arch', x: 1260, y: G, scale: 1.25 },
    { id: 's3_p5', kind: 'ritual_brazier', x: 1520, y: G, scale: 0.95 },
    { id: 's3_p6', kind: 'soul_furnace', x: 1920, y: G, scale: 1.1 },
    { id: 's3_p7', kind: 'crimson_banner', x: 2240, y: G - 240, scale: 1.1 },
    { id: 's3_p8', kind: 'saint_statue', x: 2480, y: G, scale: 1.15 },
    { id: 's3_p9', kind: 'swaying_chain', x: 1120, y: 0, scale: 1 },
    { id: 's3_p10', kind: 'swaying_chain', x: 2040, y: 0, scale: 1 },
    { id: 's3_p11', kind: 'torch', x: 800, y: G, scale: 1.0 },
    { id: 's3_p12', kind: 'infernal_gate', x: s3.exitX, y: G, scale: 1.2 },
  ];
  s3.platforms.push(
    { x: 1460, y: 360, w: 210, h: 16, kind: 'steel', oneWay: true }
  );
  s3.secretRooms = [{ id: 's3_sec', x: 1460, y: 285, w: 210, h: 75 }];
  s3.chests = [
    { id: 's3_ch_thermal', x: 1565, y: 360, thermal: true, souls: 8, redEnergy: 50 },
  ];
  s3.destructibles = [
    { id: 's3_d1', x: 1020, y: G, kind: 'reliquary', soulDrop: 3, redEnergyDrop: 25 },
    { id: 's3_d2', x: 2100, y: G, kind: 'crate', soulDrop: 2, redEnergyDrop: 20 },
  ];
  s3.enemies.push(
    { id: 's3_e_aco', kind: 'lucifer_acolyte', x: 1680, y: G - 76, patrolMinX: 1460, patrolMaxX: 1920 },
    { id: 's3_e_bone', kind: 'bone_crawler', x: 1180, y: G - 48, patrolMinX: 980, patrolMaxX: 1380 }
  );

  const s4 = NF_STAGES.nf_child;
  s4.props = [
    { id: 's4_p1', kind: 'reliquary_shrine', x: 340, y: G, scale: 1.05 },
    { id: 's4_p2', kind: 'crimson_banner', x: 740, y: G - 230, scale: 1.05 },
    { id: 's4_p3', kind: 'saint_statue', x: 1040, y: G, scale: 1.1 },
    { id: 's4_p4', kind: 'ritual_brazier', x: 1380, y: G, scale: 0.9 },
    { id: 's4_p5', kind: 'bone_arch', x: 1860, y: G, scale: 1.2 },
    { id: 's4_p6', kind: 'gibbet_cage', x: 2120, y: 120, scale: 0.9 },
    { id: 's4_p7', kind: 'soul_furnace', x: 2380, y: G, scale: 1.0 },
    { id: 's4_p8', kind: 'torch', x: 580, y: G, scale: 1.0 },
    { id: 's4_p9', kind: 'torch', x: 1680, y: G, scale: 1.0 },
    { id: 's4_p10', kind: 'infernal_gate', x: s4.exitX, y: G, scale: 1.2 },
  ];
  s4.platforms.push(
    { x: 1160, y: 360, w: 190, h: 16, kind: 'wood', oneWay: true }
  );
  s4.secretRooms = [{ id: 's4_sec', x: 1160, y: 285, w: 190, h: 75 }];
  s4.chests = [
    { id: 's4_ch_soul', x: 1255, y: 360, thermal: false, souls: 9, redEnergy: 35 },
  ];
  s4.destructibles = [
    { id: 's4_d1', x: 860, y: G, kind: 'urn', soulDrop: 2, redEnergyDrop: 18 },
    { id: 's4_d2', x: 1980, y: G, kind: 'reliquary', soulDrop: 3, redEnergyDrop: 24 },
  ];
  s4.enemies.push(
    { id: 's4_e_wing', kind: 'winged_horror', x: 1460, y: G - 180, patrolMinX: 1160, patrolMaxX: 1780 },
    { id: 's4_e_bone', kind: 'bone_crawler', x: 2220, y: G - 48, patrolMinX: 1960, patrolMaxX: 2460 }
  );

  const s5 = NF_STAGES.nf_created;
  s5.props = [
    { id: 's5_p1', kind: 'soul_furnace', x: 360, y: G, scale: 1.12 },
    { id: 's5_p2', kind: 'ritual_brazier', x: 760, y: G, scale: 0.96 },
    { id: 's5_p3', kind: 'gibbet_cage', x: 1080, y: 95, scale: 1.0 },
    { id: 's5_p4', kind: 'swaying_chain', x: 1280, y: 0, scale: 1 },
    { id: 's5_p5', kind: 'bone_arch', x: 1620, y: G, scale: 1.25 },
    { id: 's5_p6', kind: 'sacrificial_altar', x: 2040, y: G, scale: 1.05 },
    { id: 's5_p7', kind: 'soul_furnace', x: 2340, y: G, scale: 1.12 },
    { id: 's5_p8', kind: 'crimson_banner', x: 2640, y: G - 230, scale: 1.05 },
    { id: 's5_p9', kind: 'torch', x: 1440, y: G, scale: 1.0 },
    { id: 's5_p10', kind: 'infernal_gate', x: s5.exitX, y: G, scale: 1.2 },
  ];
  s5.platforms.push(
    { x: 1840, y: 355, w: 200, h: 16, kind: 'steel', oneWay: true }
  );
  s5.secretRooms = [{ id: 's5_sec', x: 1840, y: 280, w: 200, h: 75 }];
  s5.chests = [
    { id: 's5_ch_thermal', x: 1940, y: 355, thermal: true, souls: 9, redEnergy: 55 },
  ];
  s5.destructibles = [
    { id: 's5_d1', x: 940, y: G, kind: 'crate', soulDrop: 2, redEnergyDrop: 22 },
    { id: 's5_d2', x: 2180, y: G, kind: 'reliquary', soulDrop: 4, redEnergyDrop: 28 },
  ];
  s5.enemies.push(
    { id: 's5_e_aco', kind: 'lucifer_acolyte', x: 1880, y: G - 76, patrolMinX: 1650, patrolMaxX: 2150 },
    { id: 's5_e_wing', kind: 'winged_horror', x: 1220, y: G - 200, patrolMinX: 960, patrolMaxX: 1520 }
  );

  const s6 = NF_STAGES.nf_drowned;
  s6.props = [
    { id: 's6_p1', kind: 'saint_statue', x: 320, y: G, scale: 1.15 },
    { id: 's6_p2', kind: 'bone_arch', x: 780, y: G, scale: 1.25 },
    { id: 's6_p3', kind: 'reliquary_shrine', x: 1180, y: G, scale: 1.05 },
    { id: 's6_p4', kind: 'gibbet_cage', x: 1560, y: 110, scale: 0.95 },
    { id: 's6_p5', kind: 'ritual_brazier', x: 1920, y: G, scale: 0.92 },
    { id: 's6_p6', kind: 'swaying_chain', x: 2140, y: 0, scale: 1 },
    { id: 's6_p7', kind: 'sacrificial_altar', x: 2380, y: G, scale: 1.05 },
    { id: 's6_p8', kind: 'torch', x: 640, y: G, scale: 1.0 },
    { id: 's6_p9', kind: 'torch', x: 1740, y: G, scale: 1.0 },
    { id: 's6_p10', kind: 'infernal_gate', x: s6.exitX, y: G, scale: 1.2 },
  ];
  s6.platforms.push(
    { x: 1520, y: 360, w: 190, h: 16, kind: 'stone', oneWay: true }
  );
  s6.secretRooms = [{ id: 's6_sec', x: 1520, y: 285, w: 190, h: 75 }];
  s6.chests = [
    { id: 's6_ch_soul', x: 1615, y: 360, thermal: false, souls: 10, redEnergy: 40 },
  ];
  s6.destructibles = [
    { id: 's6_d1', x: 960, y: G, kind: 'urn', soulDrop: 3, redEnergyDrop: 22 },
    { id: 's6_d2', x: 2100, y: G, kind: 'reliquary', soulDrop: 3, redEnergyDrop: 26 },
  ];
  s6.enemies.push(
    { id: 's6_e_bone', kind: 'bone_crawler', x: 1380, y: G - 48, patrolMinX: 1120, patrolMaxX: 1680 },
    { id: 's6_e_aco', kind: 'lucifer_acolyte', x: 2240, y: G - 76, patrolMinX: 1980, patrolMaxX: 2500 }
  );

  const s7 = NF_STAGES.nf_everyone;
  s7.props = [
    { id: 's7_p1', kind: 'bone_arch', x: 420, y: G, scale: 1.22 },
    { id: 's7_p2', kind: 'saint_statue', x: 880, y: G, scale: 1.15 },
    { id: 's7_p3', kind: 'crimson_banner', x: 1220, y: G - 235, scale: 1.05 },
    { id: 's7_p4', kind: 'ritual_brazier', x: 1560, y: G, scale: 0.94 },
    { id: 's7_p5', kind: 'reliquary_shrine', x: 1890, y: G, scale: 1.05 },
    { id: 's7_p6', kind: 'soul_furnace', x: 2180, y: G, scale: 1.08 },
    { id: 's7_p7', kind: 'sacrificial_altar', x: 2620, y: G, scale: 1.05 },
    { id: 's7_p8', kind: 'gibbet_cage', x: 2880, y: 110, scale: 0.95 },
    { id: 's7_p9', kind: 'crimson_banner', x: 3180, y: G - 235, scale: 1.1 },
    { id: 's7_p10', kind: 'infernal_gate', x: s7.exitX, y: G, scale: 1.22 },
  ];
  s7.platforms.push(
    { x: 1420, y: 355, w: 210, h: 16, kind: 'stone', oneWay: true }
  );
  s7.secretRooms = [{ id: 's7_sec', x: 1420, y: 280, w: 210, h: 75 }];
  s7.chests = [
    { id: 's7_ch_thermal', x: 1525, y: 355, thermal: true, souls: 10, redEnergy: 60 },
  ];
  s7.destructibles = [
    { id: 's7_d1', x: 1080, y: G, kind: 'reliquary', soulDrop: 3, redEnergyDrop: 24 },
    { id: 's7_d2', x: 2040, y: G, kind: 'urn', soulDrop: 3, redEnergyDrop: 24 },
  ];
  s7.enemies.push(
    { id: 's7_e_aco', kind: 'lucifer_acolyte', x: 1760, y: G - 76, patrolMinX: 1520, patrolMaxX: 2020 },
    { id: 's7_e_wing', kind: 'winged_horror', x: 1180, y: G - 195, patrolMinX: 900, patrolMaxX: 1480 },
    { id: 's7_e_bone', kind: 'bone_crawler', x: 2100, y: G - 48, patrolMinX: 1860, patrolMaxX: 2290 }
  );

  const s8 = NF_STAGES.nf_no_forgiveness;
  s8.props = [
    { id: 's8_p1', kind: 'bone_arch', x: 280, y: G, scale: 1.25 },
    { id: 's8_p2', kind: 'crimson_banner', x: 460, y: G - 250, scale: 1.15 },
    { id: 's8_p3', kind: 'saint_statue', x: 690, y: G, scale: 1.2 },
    { id: 's8_p4', kind: 'ritual_brazier', x: 860, y: 472, scale: 0.9 },
    { id: 's8_p5', kind: 'reliquary_shrine', x: 1080, y: 432, scale: 1.0 },
    { id: 's8_p6', kind: 'ritual_brazier', x: 1270, y: 472, scale: 0.9 },
    { id: 's8_p7', kind: 'sacrificial_altar', x: 1500, y: G, scale: 1.1 },
    { id: 's8_p8', kind: 'crimson_banner', x: 1880, y: G - 260, scale: 1.18 },
    { id: 's8_p9', kind: 'gibbet_cage', x: 2060, y: 100, scale: 0.95 },
    { id: 's8_p10', kind: 'crimson_banner', x: 2480, y: G - 260, scale: 1.18 },
    { id: 's8_p11', kind: 'soul_furnace', x: 2740, y: G, scale: 1.12 },
    { id: 's8_p12', kind: 'swaying_chain', x: 2340, y: 0, scale: 1 },
    { id: 's8_p13', kind: 'infernal_gate', x: s8.exitX, y: G, scale: 1.26 },
  ];
  s8.secretRooms = [{ id: 's8_sec', x: 990, y: 357, w: 180, h: 75 }];
  s8.chests = [
    { id: 's8_ch_thermal', x: 1080, y: 432, thermal: true, souls: 12, redEnergy: 70 },
  ];
  s8.destructibles = [
    { id: 's8_d1', x: 1380, y: G, kind: 'reliquary', soulDrop: 4, redEnergyDrop: 30 },
  ];
  s8.enemies.push(
    { id: 's8_e_aco', kind: 'lucifer_acolyte', x: 1420, y: G - 76, patrolMinX: 1240, patrolMaxX: 1600 }
  );
})();

export const NF_STAGES_LIST: NfStageDef[] = [
  NF_STAGES.nf_awakening,
  NF_STAGES.nf_left_behind,
  NF_STAGES.nf_no_escape,
  NF_STAGES.nf_child,
  NF_STAGES.nf_created,
  NF_STAGES.nf_drowned,
  NF_STAGES.nf_everyone,
  NF_STAGES.nf_no_forgiveness,
];
