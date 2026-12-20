"use strict";

const canvas = document.getElementById("gameCanvas");
const context = canvas ? canvas.getContext("2d") : null;
const loadingScreen = document.getElementById("loadingScreen");
const loadingProgress = document.getElementById("loadingProgress");

const gameState = {
  running: false,
  mode: "menu",
  elapsedTime: 0,
  lastFrameTime: 0,
  viewportWidth: 1280,
  viewportHeight: 720,
  pixelRatio: 1,
  completed: false,
  victoryAction: null,
  menuOpen: true,
  selectedLevel: 1,
  instructionsOpen: false
};

const levelOneTutorial = {
  activeStep: 0,
  dismissed: new Set(),
  steps: [
    { id: "movement", title: "Movement", text: "Move with A / D or the Left / Right Arrow keys." },
    { id: "jump", title: "Jump", text: "Press Space to jump onto platforms." },
    { id: "approach", title: "Approach", titleText: "Reach the tungsten-glow capstan.", text: "Walk close to the glowing machine. A prompt appears nearby." },
    { id: "engage", title: "Engage", text: "Press E near the capstan to engage it." },
    { id: "ratchet", title: "Haul", text: "While engaged, press E repeatedly to ratchet the chain and pull the barge." },
    { id: "current", title: "Currents", text: "Shifting currents push the barge backward. Time ratchet pulls against strong flow." }
  ]
};

const player = {
  x: 0,
  y: 0,
  width: 34,
  height: 58,
  speed: 230,
  velocityX: 0,
  velocityY: 0,
  acceleration: 1800,
  friction: 2200,
  gravity: 1450,
  jumpStrength: 560,
  onGround: true,
  facing: 1,
  state: "idle",
  initialized: false,
  health: 100,
  maxHealth: 100,
  invulnerableFor: 0,
  damageFlash: 0
};

const pressedKeys = new Set();
let jumpRequested = false;

function createPlatform(normalizedX, normalizedY, normalizedWidth, normalizedHeight, type = "elevated") {
  return {
    x: normalizedX,
    y: normalizedY,
    width: normalizedWidth,
    height: normalizedHeight,
    type
  };
}

const laboratoryPlatforms = [
  createPlatform(0.08, 0.79, 0.24, 0.025),
  createPlatform(0.38, 0.64, 0.24, 0.025),
  createPlatform(0.68, 0.79, 0.24, 0.025)
];

const levelTwoPlatforms = [
  createPlatform(0.06, 0.76, 0.28, 0.025),
  createPlatform(0.36, 0.58, 0.28, 0.025),
  createPlatform(0.66, 0.76, 0.28, 0.025),
  createPlatform(0.42, 0.36, 0.16, 0.022),
  createPlatform(0.18, 0.48, 0.14, 0.022)
];

const levelTwoIndustrialObstacles = [
  { x: 0.12, y: 0.64, width: 0.055, height: 0.12 },
  { x: 0.58, y: 0.70, width: 0.060, height: 0.14 },
  { x: 0.83, y: 0.54, width: 0.050, height: 0.22 }
];

function getActivePlatforms() {
  return barrierPhaseSystem.level === 2 ? levelTwoPlatforms : laboratoryPlatforms;
}

function getActivePlatformRects() {
  return getActivePlatforms().map(getPlatformRect);
}

const barrierPalette = {
  red: { core: "#ff4d55", glow: "#ff2438", label: "THERMAL" },
  amber: { core: "#ffad43", glow: "#ff861a", label: "PHASE" },
  cyan: { core: "#79d5d0", glow: "#35bfc8", label: "ION" }
};

function createBarrier(type, normalizedX, normalizedY, normalizedWidth, normalizedHeight) {
  if (!barrierPalette[type]) {
    throw new Error(`Unknown barrier type: ${type}`);
  }
  return {
    type,
    x: normalizedX,
    y: normalizedY,
    width: normalizedWidth,
    height: normalizedHeight,
    active: true
  };
}

const barrierLayouts = {
  annex: [
    createBarrier("red", 0.22, 0.43, 0.018, 0.38),
    createBarrier("amber", 0.45, 0.49, 0.018, 0.32),
    createBarrier("cyan", 0.67, 0.30, 0.016, 0.51)
  ],
  reserve: [
    createBarrier("cyan", 0.15, 0.30, 0.018, 0.47),
    createBarrier("red", 0.50, 0.25, 0.016, 0.58),
    createBarrier("amber", 0.78, 0.42, 0.018, 0.37)
  ]
};

let activeBarrierLayout = "annex";

function createGlassAnode(normalizedX, normalizedY, normalizedWidth, normalizedHeight) {
  return {
    x: normalizedX,
    y: normalizedY,
    width: normalizedWidth,
    height: normalizedHeight,
    temperature: 22,
    maxTemperature: 120,
    warningThreshold: 82,
    overheatingThreshold: 112,
    activeDuration: 6,
    cooldownDuration: 5,
    cycleElapsed: 0,
    cooldownRemaining: 0,
    state: "idle",
    active: false,
    overheated: false
  };
}

const glassAnodeHazardSettings = {
  1: { activeDuration: 6, cooldownDuration: 5, warningThreshold: 82, heatingRate: 13, coolingRate: 10 },
  2: { activeDuration: 3.8, cooldownDuration: 5.5, warningThreshold: 68, heatingRate: 24, coolingRate: 6.5 }
};

function getAnodeHazardSettings() {
  return glassAnodeHazardSettings[barrierPhaseSystem.level] || glassAnodeHazardSettings[1];
}

const glassAnodeLayouts = {
  annex: [
    createGlassAnode(0.31, 0.50, 0.055, 0.22),
    createGlassAnode(0.75, 0.54, 0.050, 0.20)
  ],
  reserve: [
    createGlassAnode(0.10, 0.50, 0.055, 0.25),
    createGlassAnode(0.35, 0.32, 0.050, 0.20),
    createGlassAnode(0.68, 0.45, 0.055, 0.25),
    createGlassAnode(0.88, 0.58, 0.050, 0.18)
  ]
};

function getActiveGlassAnodes() {
  return glassAnodeLayouts[activeBarrierLayout] || glassAnodeLayouts.annex;
}

function getGlassAnodeRect(anode) {
  return {
    x: gameState.viewportWidth * anode.x,
    y: gameState.viewportHeight * anode.y,
    width: Math.max(18, gameState.viewportWidth * anode.width),
    height: Math.max(30, gameState.viewportHeight * anode.height)
  };
}

function updateGlassAnodes(deltaTime) {
  const settings = getAnodeHazardSettings();
  getActiveGlassAnodes().forEach((anode, index) => {
    anode.warningThreshold = settings.warningThreshold;
    anode.activeDuration = settings.activeDuration;
    anode.cooldownDuration = settings.cooldownDuration;
    anode.cycleElapsed += deltaTime;

    if (anode.cooldownRemaining > 0) {
      anode.cooldownRemaining = Math.max(0, anode.cooldownRemaining - deltaTime);
      anode.active = false;
      anode.state = anode.cooldownRemaining > 0 ? "cooldown" : "idle";
    } else if (anode.cycleElapsed >= anode.activeDuration) {
      anode.active = false;
      anode.cycleElapsed = 0;
      anode.state = "cooldown";
      anode.cooldownRemaining = anode.cooldownDuration;
    } else {
      anode.active = anode.cycleElapsed < anode.activeDuration;
      anode.state = anode.active ? "active" : "idle";
    }

    if (anode.active) {
      anode.temperature = Math.min(
        anode.maxTemperature,
        anode.temperature + settings.heatingRate * deltaTime
      );
    } else {
      anode.temperature = Math.max(
        22,
        anode.temperature - settings.coolingRate * deltaTime
      );
    }

    anode.overheated = anode.temperature >= anode.overheatingThreshold;
    if (anode.overheated) {
      anode.active = false;
      anode.state = "overheat";
      anode.cooldownRemaining = anode.cooldownDuration;
      anode.cycleElapsed = 0;
    } else if (anode.active && anode.temperature >= anode.warningThreshold) {
      anode.state = "warning";
    }
  });
}

const barrierPhaseSystem = {
  level: 1,
  phases: ["red", "amber", "cyan"],
  phaseIndex: 0,
  elapsed: 0,
  warningSeconds: 3,
  timings: {
    1: { red: 18, amber: 16, cyan: 18 },
    2: { red: 7.5, amber: 6.5, cyan: 8 }
  },
  rules: {
    1: { collisionGrace: 0.08, bargeCollisionBuffer: 8, feedbackIntensity: 1 },
    2: { collisionGrace: 0.04, bargeCollisionBuffer: 5, feedbackIntensity: 1.35 }
  },
  collisionFeedback: 0,
  lastCollisionType: null
};

function getBarrierRuleSet() {
  return barrierPhaseSystem.rules[barrierPhaseSystem.level] || barrierPhaseSystem.rules[1];
}

function getActiveBarrierPhase() {
  return barrierPhaseSystem.phases[barrierPhaseSystem.phaseIndex];
}

function isBarrierBlocking(barrier) {
  return Boolean(
    barrier &&
    barrier.active &&
    barrier.type === getActiveBarrierPhase()
  );
}

function getBarrierPhaseDuration() {
  const levelTimings =
    barrierPhaseSystem.timings[barrierPhaseSystem.level] ||
    barrierPhaseSystem.timings[1];
  const phase = barrierPhaseSystem.phases[barrierPhaseSystem.phaseIndex];
  return levelTimings[phase];
}

function getBarrierPhaseRemaining() {
  return Math.max(0, getBarrierPhaseDuration() - barrierPhaseSystem.elapsed);
}

function updateBarrierPhases(deltaTime) {
  barrierPhaseSystem.elapsed += deltaTime;
  const duration = getBarrierPhaseDuration();

  if (barrierPhaseSystem.elapsed >= duration) {
    barrierPhaseSystem.elapsed -= duration;
    barrierPhaseSystem.phaseIndex =
      (barrierPhaseSystem.phaseIndex + 1) % barrierPhaseSystem.phases.length;
  }

  const activePhase = barrierPhaseSystem.phases[barrierPhaseSystem.phaseIndex];
  getActiveBarriers().forEach((barrier) => {
    barrier.active = barrier.type === activePhase;
  });
  barrierPhaseSystem.collisionFeedback = Math.max(
    0,
    barrierPhaseSystem.collisionFeedback - deltaTime * 2.8
  );
}

function setBarrierLevel(level) {
  barrierPhaseSystem.level = level === 2 ? 2 : 1;
  barrierPhaseSystem.elapsed = 0;
  barrierPhaseSystem.phaseIndex = 0;
  activeBarrierLayout = level === 2 ? "reserve" : "annex";
  updateBarrierPhases(0);
}

function getBarrierRect(barrier) {
  return {
    ...barrier,
    x: gameState.viewportWidth * barrier.x,
    y: gameState.viewportHeight * barrier.y,
    width: Math.max(8, gameState.viewportWidth * barrier.width),
    height: Math.max(8, gameState.viewportHeight * barrier.height)
  };
}

function getActiveBarriers() {
  return barrierLayouts[activeBarrierLayout] || barrierLayouts.annex;
}

const tungstenCapstan = {
  normalizedX: 0.5,
  normalizedY: 0.765,
  width: 150,
  height: 120,
  rotation: 0,
  rotationSpeed: 0,
  targetRotationSpeed: 0,
  ratchetStep: 0.34,
  ratchetCooldown: 0,
  interactionRange: 118,
  inRange: false,
  chainLength: 520,
  chainTension: 0.5,
  minChainLength: 100,
  maxChainLength: 620,
  anchorNormalizedX: 0.96,
  anchorNormalizedY: 0.72,
  ratchetFlash: 0,
  active: false
};

let ratchetRequested = false;
let capstanActivateRequested = false;

const laboratoryCurrent = {
  levelPreset: "calm",
  presets: {
    calm: 0.35,
    medium: 0.65,
    strong: 1
  },
  strength: 0.65,
  direction: 1,
  baseStrength: 0.65,
  phase: 0
};

function updateLaboratoryCurrent(deltaTime) {
  laboratoryCurrent.phase += deltaTime;
  const preset = laboratoryCurrent.presets[laboratoryCurrent.levelPreset]
    || laboratoryCurrent.presets.medium;
  laboratoryCurrent.baseStrength = preset;
  laboratoryCurrent.strength = Math.max(
    0,
    Math.min(
      1,
      preset *
        (0.78 +
          Math.sin(laboratoryCurrent.phase * 0.48) * 0.14 +
          Math.sin(laboratoryCurrent.phase * 1.13) * 0.08)
    )
  );
}

const barge = {
  normalizedX: 0.82,
  normalizedY: 0.78,
  width: 230,
  height: 78,
  weight: 185,
  velocityX: 0,
  velocityY: 0,
  rollingResistance: 0.32,
  currentResistance: 0.18,
  progress: 0,
  startNormalizedX: 0.82,
  destinationNormalizedX: 0.24,
  destinationNormalizedY: 0.78
};

const levelTwoCapstans = [
  {
    id: "upper",
    normalizedX: 0.42,
    normalizedY: 0.34,
    rotation: 0,
    rotationSpeed: 0,
    targetRotationSpeed: 0,
    ratchetStep: 0.34,
    ratchetCooldown: 0,
    interactionRange: 118,
    inRange: false,
    active: false,
    chainLength: 520,
    chainTension: 0.5,
    minChainLength: 100,
    maxChainLength: 620,
    ratchetFlash: 0
  },
  {
    id: "lower",
    normalizedX: 0.72,
    normalizedY: 0.73,
    rotation: 0,
    rotationSpeed: 0,
    targetRotationSpeed: 0,
    ratchetStep: 0.34,
    ratchetCooldown: 0,
    interactionRange: 118,
    inRange: false,
    active: false,
    chainLength: 520,
    chainTension: 0.5,
    minChainLength: 100,
    maxChainLength: 620,
    ratchetFlash: 0
  }
];

const levelTwoBarges = [
  {
    id: "upper",
    normalizedX: 0.88,
    normalizedY: 0.40,
    startNormalizedX: 0.88,
    destinationNormalizedX: 0.62,
    width: 210,
    height: 68,
    weight: 210,
    velocityX: 0,
    progress: 0,
    completed: false,
    rollingResistance: 0.32,
    currentResistance: 0.18
  },
  {
    id: "lower",
    normalizedX: 0.88,
    normalizedY: 0.78,
    startNormalizedX: 0.88,
    destinationNormalizedX: 0.20,
    width: 230,
    height: 78,
    weight: 225,
    velocityX: 0,
    progress: 0,
    completed: false,
    rollingResistance: 0.32,
    currentResistance: 0.18
  }
];

const levelTwoDifficulty = {
  currentMultiplier: 1.18,
  haulingForceMultiplier: 0.9,
  anodeDamage: 25,
  destinationTolerance: 0.995
};

const levelOneConfig = {
  name: "Guided Starter",
  environment: "calm",
  playerSpawnNormalizedX: 0.34,
  destinationNormalizedX: 0.24,
  bargeWeight: 185,
  capstanCount: 1,
  barrierLevel: 1
};

function getBargePosition() {
  return {
    x: gameState.viewportWidth * barge.normalizedX,
    y: gameState.viewportHeight * barge.normalizedY
  };
}

function getBargeDestination() {
  return {
    x: gameState.viewportWidth * barge.destinationNormalizedX,
    y: gameState.viewportHeight * barge.destinationNormalizedY
  };
}

function getLevelTwoCapstanPosition(capstan) {
  return {
    x: gameState.viewportWidth * capstan.normalizedX,
    y: gameState.viewportHeight * capstan.normalizedY
  };
}

function getLevelTwoBargePosition(targetBarge) {
  return {
    x: gameState.viewportWidth * targetBarge.normalizedX,
    y: gameState.viewportHeight * targetBarge.normalizedY
  };
}

function updateLevelTwoHauling(deltaTime) {
  if (barrierPhaseSystem.level !== 2) {
    return;
  }

  levelTwoCapstans.forEach((capstan, index) => {
    const targetBarge = levelTwoBarges[index];
    const capstanPosition = getLevelTwoCapstanPosition(capstan);
    const bargePosition = getLevelTwoBargePosition(targetBarge);
    const playerCenterX = player.x + player.width * 0.5;
    const playerCenterY = player.y + player.height * 0.5;
    capstan.inRange =
      Math.hypot(playerCenterX - capstanPosition.x, playerCenterY - capstanPosition.y) <=
      capstan.interactionRange;

    capstan.targetRotationSpeed *= Math.pow(0.18, deltaTime);
    capstan.rotationSpeed +=
      (capstan.targetRotationSpeed - capstan.rotationSpeed) *
      Math.min(1, deltaTime * 12);
    capstan.rotation += capstan.rotationSpeed * deltaTime;

    if (capstan.active && capstan.rotationSpeed > 0.01) {
      capstan.chainLength = Math.max(
        capstan.minChainLength,
        capstan.chainLength - 18 * deltaTime
      );
      capstan.chainTension = Math.min(
        1,
        capstan.chainTension + 0.16 * deltaTime
      );
    } else {
      capstan.chainTension = Math.max(
        0.25,
        capstan.chainTension - 0.08 * deltaTime
      );
    }

    if (targetBarge.completed) {
      targetBarge.velocityX *= Math.pow(0.08, deltaTime);
    } else {
      const haulingForce =
        capstan.rotationSpeed > 0.01
          ? capstan.rotationSpeed * 820 * levelTwoDifficulty.haulingForceMultiplier
          : 0;
      const currentForce =
        targetBarge.weight *
        laboratoryCurrent.direction *
        Math.min(1.2, laboratoryCurrent.strength * levelTwoDifficulty.currentMultiplier) *
        (0.58 + targetBarge.currentResistance);
      const resistance =
        targetBarge.weight *
        (targetBarge.rollingResistance + targetBarge.currentResistance) *
        (0.55 + laboratoryCurrent.strength * 0.45);
      const netForce = haulingForce - resistance - currentForce;

      if (netForce > 0 && capstanPosition.x < bargePosition.x) {
        targetBarge.velocityX -=
          (netForce / targetBarge.weight) * deltaTime;
      } else {
        targetBarge.velocityX +=
          (laboratoryCurrent.direction * currentForce / targetBarge.weight) * deltaTime;
      }

      targetBarge.velocityX = Math.max(-34, Math.min(34, targetBarge.velocityX));
      targetBarge.normalizedX +=
        targetBarge.velocityX * deltaTime / Math.max(1, gameState.viewportWidth);

      const travel = targetBarge.startNormalizedX - targetBarge.destinationNormalizedX;
      targetBarge.progress = travel > 0
        ? Math.max(0, Math.min(1, (targetBarge.startNormalizedX - targetBarge.normalizedX) / travel))
        : 1;
      if (targetBarge.progress >= levelTwoDifficulty.destinationTolerance) {
        targetBarge.progress = 1;
        targetBarge.completed = true;
        targetBarge.velocityX = 0;
      }
    }
  });

  if (
    barrierPhaseSystem.level === 2 &&
    levelTwoBarges.every((targetBarge) => targetBarge.completed)
  ) {
    gameState.completed = true;
    gameState.mode = "victory";
  }
}

function updateBarge(deltaTime) {
  updateLaboratoryCurrent(deltaTime);
  const capstan = getCapstanPosition();
  const bargePosition = getBargePosition();
  const chainVectorX = capstan.x - bargePosition.x;
  const chainDistance = Math.abs(chainVectorX);
  const chainDirection = chainVectorX === 0 ? 0 : Math.sign(chainVectorX);
  const validHaulDirection = chainDirection < 0;
  const haulingForce =
    validHaulDirection && tungstenCapstan.rotationSpeed > 0.01
      ? tungstenCapstan.rotationSpeed * 820
      : 0;
  const currentForce =
    barge.weight *
    laboratoryCurrent.direction *
    laboratoryCurrent.strength *
    (0.58 + barge.currentResistance);
  const resistance =
    barge.weight *
    (barge.rollingResistance + barge.currentResistance) *
    (0.55 + laboratoryCurrent.strength * 0.45);
  const netForce = haulingForce - resistance - currentForce;
  const acceleration = netForce / Math.max(1, barge.weight);

  if (netForce > 0 && haulingForce > 0 && chainDirection < 0 && chainDistance > 40) {
    barge.velocityX += chainDirection * acceleration * deltaTime;
  } else if (currentForce > 0) {
    barge.velocityX += laboratoryCurrent.direction * currentForce / barge.weight * deltaTime;
  } else {
    barge.velocityX *= Math.pow(0.025, deltaTime);
  }

  const maxVelocity = 34;
  barge.velocityX = Math.max(-maxVelocity, Math.min(maxVelocity, barge.velocityX));
  const proposedNormalizedX =
    barge.normalizedX + barge.velocityX * deltaTime / Math.max(1, gameState.viewportWidth);
  const proposedBargeLeft =
    proposedNormalizedX * gameState.viewportWidth - barge.width * 0.5;
  const proposedBargeRight =
    proposedNormalizedX * gameState.viewportWidth + barge.width * 0.5;
  const buffer = getBarrierRuleSet().bargeCollisionBuffer;
  let blockedByBarrier = false;

  getActiveBarriers().forEach((barrier) => {
    if (!isBarrierBlocking(barrier)) {
      return;
    }
    const rect = getBarrierRect(barrier);
    const bargeVerticalOverlap =
      bargePosition.y + barge.height * 0.38 >= rect.y &&
      bargePosition.y - barge.height * 0.62 <= rect.y + rect.height;
    if (
      bargeVerticalOverlap &&
      proposedBargeRight + buffer > rect.x &&
      proposedBargeLeft - buffer < rect.x + rect.width
    ) {
      blockedByBarrier = true;
    }
  });

  if (blockedByBarrier) {
    barge.velocityX = 0;
    barrierPhaseSystem.collisionFeedback = getBarrierRuleSet().feedbackIntensity;
    barrierPhaseSystem.lastCollisionType = "barge";
  }

  if (!blockedByBarrier) {
    barge.normalizedX += barge.velocityX * deltaTime / Math.max(1, gameState.viewportWidth);
  }

  const destination = getBargeDestination();
  const destinationPadding = barge.width * 0.5;
  const minNormalizedX = destination.x / gameState.viewportWidth - destinationPadding / gameState.viewportWidth;
  const maxNormalizedX = 0.94;
  barge.normalizedX = Math.max(minNormalizedX, Math.min(maxNormalizedX, barge.normalizedX));
  if (barge.normalizedX <= minNormalizedX || barge.normalizedX >= maxNormalizedX) {
    barge.velocityX = 0;
  }

  const travelDistance = barge.startNormalizedX - barge.destinationNormalizedX;
  barge.progress = travelDistance > 0
    ? Math.max(0, Math.min(1, (barge.startNormalizedX - barge.normalizedX) / travelDistance))
    : 1;

  if (
    barrierPhaseSystem.level === 1 &&
    barge.progress >= 0.995 &&
    !gameState.completed
  ) {
    gameState.completed = true;
    barge.velocityX = 0;
    tungstenCapstan.active = false;
    gameState.mode = "victory";
  }
}

function getCapstanPosition() {
  return {
    x: gameState.viewportWidth * tungstenCapstan.normalizedX,
    y: gameState.viewportHeight * tungstenCapstan.normalizedY
  };
}

function updateCapstan(deltaTime) {
  const position = getCapstanPosition();
  const playerCenterX = player.x + player.width * 0.5;
  const playerCenterY = player.y + player.height * 0.5;
  tungstenCapstan.inRange =
    Math.hypot(playerCenterX - position.x, playerCenterY - position.y) <=
    tungstenCapstan.interactionRange;

  if (capstanActivateRequested) {
    if (!tungstenCapstan.active && tungstenCapstan.inRange) {
      tungstenCapstan.active = true;
      player.state = "operating";
    } else if (tungstenCapstan.active) {
      tungstenCapstan.active = false;
      player.state = "idle";
    }
  }
  capstanActivateRequested = false;

  if (!tungstenCapstan.inRange && tungstenCapstan.active) {
    tungstenCapstan.active = false;
  }

  if (
    ratchetRequested &&
    tungstenCapstan.active &&
    tungstenCapstan.inRange &&
    tungstenCapstan.ratchetCooldown <= 0
  ) {
    const canPull = tungstenCapstan.chainLength > tungstenCapstan.minChainLength;
    if (canPull) {
      tungstenCapstan.targetRotationSpeed = tungstenCapstan.ratchetStep;
      tungstenCapstan.chainLength = Math.max(
        tungstenCapstan.minChainLength,
        tungstenCapstan.chainLength - 18
      );
      tungstenCapstan.chainTension = Math.min(
        1,
        tungstenCapstan.chainTension + 0.12
      );
      tungstenCapstan.ratchetFlash = 1;
      tungstenCapstan.ratchetCooldown = 0.16;
    }
  }
  ratchetRequested = false;

  tungstenCapstan.ratchetCooldown = Math.max(0, tungstenCapstan.ratchetCooldown - deltaTime);
  tungstenCapstan.ratchetFlash = Math.max(0, tungstenCapstan.ratchetFlash - deltaTime * 3.8);
  tungstenCapstan.targetRotationSpeed *= Math.pow(0.18, deltaTime);
  tungstenCapstan.rotationSpeed +=
    (tungstenCapstan.targetRotationSpeed - tungstenCapstan.rotationSpeed) *
    Math.min(1, deltaTime * 12);
  tungstenCapstan.rotation += tungstenCapstan.rotationSpeed * deltaTime;

  const anchorDistance = getAnchorChainDistance();
  const preferredLength = Math.max(
    tungstenCapstan.minChainLength,
    Math.min(tungstenCapstan.chainLength, tungstenCapstan.maxChainLength)
  );
  tungstenCapstan.chainTension = Math.max(
    0,
    Math.min(1, preferredLength / tungstenCapstan.maxChainLength)
  );
  if (preferredLength < anchorDistance) {
    tungstenCapstan.chainLength = Math.min(
      tungstenCapstan.chainLength,
      tungstenCapstan.maxChainLength
    );
  }
}

function getAnchorPosition() {
  const bargePosition = getBargePosition();
  return {
    x: bargePosition.x - barge.width * 0.48,
    y: bargePosition.y - barge.height * 0.05
  };
}

function getAnchorChainDistance() {
  const capstan = getCapstanPosition();
  const anchor = getAnchorPosition();
  return Math.hypot(anchor.x - capstan.x, anchor.y - capstan.y);
}

function getPlatformRect(platform) {
  return {
    x: gameState.viewportWidth * platform.x,
    y: gameState.viewportHeight * platform.y,
    width: gameState.viewportWidth * platform.width,
    height: Math.max(12, gameState.viewportHeight * platform.height),
    type: platform.type
  };
}

function getCollisionPlatforms() {
  const platforms = getActivePlatforms().map(getPlatformRect);
  platforms.push({
    x: 0,
    y: gameState.viewportHeight * 0.81,
    width: gameState.viewportWidth,
    height: gameState.viewportHeight * 0.19,
    type: "ground"
  });
  return platforms;
}

function horizontalOverlap(rect, left, right) {
  return right > rect.x && left < rect.x + rect.width;
}

function initializePlayer() {
  const groundY = gameState.viewportHeight * 0.81 - player.height;
  const spawnNormalizedX =
    barrierPhaseSystem.level === 2 ? 0.18 : levelOneConfig.playerSpawnNormalizedX;
  player.x = gameState.viewportWidth * spawnNormalizedX - player.width * 0.5;
  player.y = Math.max(0, groundY);
  player.velocityX = 0;
  player.velocityY = 0;
  player.onGround = true;
  player.health = player.maxHealth;
  player.invulnerableFor = 0;
  player.damageFlash = 0;
  gameState.lost = false;
  gameState.levelName = levelOneConfig.name;
  gameState.levelEnvironment = levelOneConfig.environment;
  player.initialized = true;
}

function resetCurrentLevel() {
  barge.normalizedX = barge.startNormalizedX;
  barge.velocityX = 0;
  barge.progress = 0;
  tungstenCapstan.active = false;
  tungstenCapstan.rotation = 0;
  tungstenCapstan.rotationSpeed = 0;
  tungstenCapstan.targetRotationSpeed = 0;
  tungstenCapstan.chainLength = 520;
  tungstenCapstan.chainTension = 0.5;
  levelTwoBarges.forEach((targetBarge) => {
    targetBarge.normalizedX = targetBarge.startNormalizedX;
    targetBarge.velocityX = 0;
    targetBarge.progress = 0;
    targetBarge.completed = false;
  });
  levelTwoCapstans.forEach((capstan) => {
    capstan.active = false;
    capstan.rotation = 0;
    capstan.rotationSpeed = 0;
    capstan.targetRotationSpeed = 0;
  });
  getActiveGlassAnodes().forEach((anode) => {
    anode.temperature = 22;
    anode.active = false;
    anode.overheated = false;
    anode.cooldownRemaining = 0;
    anode.cycleElapsed = 0;
    anode.state = "idle";
  });
  gameState.completed = false;
  gameState.lost = false;
  gameState.mode = "playing";
  initializePlayer();
  setBarrierLevel(barrierPhaseSystem.level);
}

function returnToMenu() {
  gameState.menuOpen = true;
  gameState.mode = "menu";
  gameState.completed = false;
  gameState.lost = false;
}

function getTutorialStep() {
  const capstanDistance = Math.hypot(
    player.x + player.width * 0.5 - getCapstanPosition().x,
    player.y + player.height * 0.5 - getCapstanPosition().y
  );

  if (barge.progress > 0.05) return levelOneTutorial.steps[5];
  if (tungstenCapstan.active) return levelOneTutorial.steps[4];
  if (tungstenCapstan.inRange) return levelOneTutorial.steps[3];
  if (capstanDistance < 260) return levelOneTutorial.steps[2];
  if (pressedKeys.size > 0 && !levelOneTutorial.dismissed.has("movement")) {
    return levelOneTutorial.steps[1];
  }
  return levelOneTutorial.steps[0];
}

function dismissTutorialStep(stepId) {
  levelOneTutorial.dismissed.add(stepId);
}

function clampPlayerToBoundaries() {
  if (!player.initialized) {
    return;
  }

  player.x = Math.max(0, Math.min(gameState.viewportWidth - player.width, player.x));
  player.y = Math.max(0, Math.min(gameState.viewportHeight - player.height, player.y));
}

function resizeCanvas() {
  if (!canvas || !context) {
    return;
  }

  const bounds = canvas.getBoundingClientRect();
  const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
  const width = Math.max(1, bounds.width);
  const height = Math.max(1, bounds.height);
  const backingWidth = Math.round(width * pixelRatio);
  const backingHeight = Math.round(height * pixelRatio);

  if (canvas.width !== backingWidth || canvas.height !== backingHeight) {
    canvas.width = backingWidth;
    canvas.height = backingHeight;
  }

  gameState.viewportWidth = width;
  gameState.viewportHeight = height;
  gameState.pixelRatio = pixelRatio;
  context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  clampPlayerToBoundaries();
}

function clearCanvas() {
  if (!context) {
    return;
  }

  context.save();
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.clearRect(0, 0, canvas.width, canvas.height);
  context.restore();
  context.setTransform(
    gameState.pixelRatio,
    0,
    0,
    gameState.pixelRatio,
    0,
    0
  );
}

function drawGrid(width, height) {
  context.save();
  context.strokeStyle = "rgba(121, 213, 208, 0.08)";
  context.lineWidth = 1;

  const spacing = Math.max(32, width / 24);
  for (let x = 0; x < width; x += spacing) {
    context.beginPath();
    context.moveTo(x, 0);
    context.lineTo(x, height);
    context.stroke();
  }
  for (let y = 0; y < height; y += spacing) {
    context.beginPath();
    context.moveTo(0, y);
    context.lineTo(width, y);
    context.stroke();
  }
  context.restore();
}

function drawVacuumTube(x, y, scale, elapsedTime) {
  context.save();
  context.translate(x, y);
  context.scale(scale, scale);

  const glassGradient = context.createLinearGradient(-32, 0, 32, 0);
  glassGradient.addColorStop(0, "rgba(121, 213, 208, 0.16)");
  glassGradient.addColorStop(0.5, "rgba(255, 255, 255, 0.08)");
  glassGradient.addColorStop(1, "rgba(121, 213, 208, 0.12)");

  context.fillStyle = glassGradient;
  context.strokeStyle = "rgba(210, 215, 205, 0.48)";
  context.lineWidth = 2;
  context.beginPath();
  context.moveTo(-25, -48);
  context.quadraticCurveTo(-34, -38, -34, -10);
  context.lineTo(-34, 32);
  context.quadraticCurveTo(-34, 50, 0, 58);
  context.quadraticCurveTo(34, 50, 34, 32);
  context.lineTo(34, -10);
  context.quadraticCurveTo(34, -38, 25, -48);
  context.quadraticCurveTo(0, -58, -25, -48);
  context.fill();
  context.stroke();

  context.strokeStyle = "rgba(202, 195, 178, 0.8)";
  context.beginPath();
  context.moveTo(-18, 58);
  context.lineTo(-18, 82);
  context.moveTo(-6, 58);
  context.lineTo(-6, 82);
  context.moveTo(6, 58);
  context.lineTo(6, 82);
  context.moveTo(18, 58);
  context.lineTo(18, 82);
  context.stroke();

  context.shadowColor = "#ffad43";
  context.shadowBlur = 16 + Math.sin(elapsedTime * 2.4) * 3;
  context.strokeStyle = "#ffd38a";
  context.lineWidth = 3;
  context.beginPath();
  context.moveTo(-12, 24);
  context.lineTo(-12, 5);
  context.quadraticCurveTo(0, -15, 12, 5);
  context.lineTo(12, 24);
  context.stroke();

  context.restore();
}

function drawPanel(width, height) {
  const panelHeight = height * 0.19;
  context.fillStyle = "#17151b";
  context.fillRect(0, height - panelHeight, width, panelHeight);
  context.fillStyle = "rgba(255, 173, 67, 0.28)";
  context.fillRect(0, height - panelHeight, width, 2);

  const instrumentCount = Math.max(3, Math.floor(width / 150));
  const gap = width / (instrumentCount + 1);
  for (let i = 1; i <= instrumentCount; i += 1) {
    const x = gap * i;
    const y = height - panelHeight * 0.45;
    context.strokeStyle = "rgba(121, 213, 208, 0.38)";
    context.lineWidth = Math.max(1, width / 900);
    context.beginPath();
    context.arc(x, y, Math.min(26, width / 34), 0, Math.PI * 2);
    context.stroke();

    context.fillStyle = i % 3 === 0 ? "#79d5d0" : "#ffad43";
    context.beginPath();
    context.arc(x, y, 3, 0, Math.PI * 2);
    context.fill();
  }
}

function drawPlayer(elapsedTime) {
  if (!player.initialized) {
    return;
  }

  const protectedBlink = player.invulnerableFor > 0 &&
    Math.floor(gameState.elapsedTime * 12) % 2 === 0;
  if (protectedBlink) {
    context.globalAlpha = 0.38;
  }

  const runCycle = player.state === "running"
    ? Math.sin(elapsedTime * 12) * 7
    : Math.sin(elapsedTime * 2.2) * 1.2;

  context.save();
  context.translate(player.x + player.width * 0.5, player.y + player.height * 0.5);
  context.scale(player.facing, 1);

  context.fillStyle = "rgba(0, 0, 0, 0.38)";
  context.beginPath();
  context.ellipse(0, player.height * 0.5 + 3, player.width * 0.62, 5, 0, 0, Math.PI * 2);
  context.fill();

  context.strokeStyle = "#77727a";
  context.fillStyle = "#302e35";
  context.lineWidth = 3;

  context.beginPath();
  context.moveTo(-7, 17);
  context.lineTo(-11 + runCycle * 0.35, 28);
  context.stroke();
  context.beginPath();
  context.moveTo(7, 17);
  context.lineTo(11 - runCycle * 0.35, 28);
  context.stroke();

  context.fillStyle = "#3d3941";
  context.strokeRect(-13, -13, 26, 32);
  context.fillRect(-13, -13, 26, 32);

  context.fillStyle = "#17151b";
  context.beginPath();
  context.arc(0, -22, 11, 0, Math.PI * 2);
  context.fill();
  context.strokeStyle = "#aaa5a0";
  context.stroke();

  context.shadowColor = "#79d5d0";
  context.shadowBlur = 9;
  context.fillStyle = "#79d5d0";
  context.fillRect(3, -24, 8, 4);

  context.shadowColor = "#ffad43";
  context.shadowBlur = 10;
  context.fillStyle = "#ffd38a";
  context.fillRect(-3, -5, 6, 10);

  context.shadowBlur = 0;
  context.strokeStyle = "#77727a";
  context.beginPath();
  context.moveTo(-13, -6);
  context.lineTo(-21 - runCycle * 0.22, 8);
  context.moveTo(13, -6);
  context.lineTo(21 + runCycle * 0.22, 8);
  context.stroke();

  context.restore();
  context.globalAlpha = 1;
}

function drawIndustrialBackground(width, height) {
  context.save();

  const wallGradient = context.createLinearGradient(0, 0, 0, height);
  wallGradient.addColorStop(0, "#242129");
  wallGradient.addColorStop(0.58, "#16151b");
  wallGradient.addColorStop(1, "#0b0b10");
  context.fillStyle = wallGradient;
  context.fillRect(0, 0, width, height);

  context.fillStyle = "#1c1b21";
  context.fillRect(0, 0, width, height * 0.09);
  context.fillRect(0, height * 0.09, width * 0.045, height);
  context.fillRect(width * 0.955, height * 0.09, width * 0.045, height);

  context.strokeStyle = "rgba(151, 145, 137, 0.2)";
  context.lineWidth = Math.max(1, width / 900);
  for (let x = width * 0.045; x < width * 0.955; x += width / 10) {
    context.beginPath();
    context.moveTo(x, height * 0.09);
    context.lineTo(x, height);
    context.stroke();
  }

  context.fillStyle = "rgba(5, 5, 8, 0.48)";
  for (let i = 0; i < 7; i += 1) {
    const bayWidth = width / 8;
    const bayX = width * 0.095 + i * bayWidth;
    context.fillRect(bayX, height * 0.14, bayWidth * 0.72, height * 0.42);
  }

  context.fillStyle = "#353239";
  context.fillRect(0, height * 0.09, width, Math.max(3, height * 0.012));
  context.fillStyle = "#09090d";
  context.fillRect(0, height * 0.102, width, Math.max(2, height * 0.006));
  context.restore();
}

function drawMechanicalPipes(width, height) {
  context.save();
  context.lineCap = "round";

  const pipeSpecs = [
    { y: 0.17, start: 0.05, end: 0.36, bend: 0.27, size: 0.018 },
    { y: 0.27, start: 0.64, end: 0.96, bend: 0.74, size: 0.014 },
    { y: 0.61, start: 0.02, end: 0.28, bend: 0.18, size: 0.012 }
  ];

  pipeSpecs.forEach((pipe, index) => {
    const pipeWidth = Math.max(8, height * pipe.size);
    const y = height * pipe.y;
    const startX = width * pipe.start;
    const endX = width * pipe.end;
    const bendX = width * pipe.bend;
    const pipeGradient = context.createLinearGradient(0, y - pipeWidth, 0, y + pipeWidth);
    pipeGradient.addColorStop(0, index === 1 ? "#77737a" : "#666269");
    pipeGradient.addColorStop(0.42, "#29282e");
    pipeGradient.addColorStop(0.62, "#aaa5a0");
    pipeGradient.addColorStop(1, "#343139");

    context.strokeStyle = "#09090d";
    context.lineWidth = pipeWidth + 8;
    context.beginPath();
    context.moveTo(startX, y);
    context.lineTo(bendX, y);
    context.quadraticCurveTo(bendX + (endX - bendX) * 0.45, y - pipeWidth * 2.2, endX, y);
    context.stroke();

    context.strokeStyle = pipeGradient;
    context.lineWidth = pipeWidth;
    context.beginPath();
    context.moveTo(startX, y);
    context.lineTo(bendX, y);
    context.quadraticCurveTo(bendX + (endX - bendX) * 0.45, y - pipeWidth * 2.2, endX, y);
    context.stroke();

    for (let jointX = startX + pipeWidth * 2.5; jointX < bendX; jointX += width * 0.13) {
      context.fillStyle = "#77727a";
      context.fillRect(jointX - pipeWidth * 0.3, y - pipeWidth * 0.85, pipeWidth * 0.6, pipeWidth * 1.7);
    }
  });

  context.restore();
}

function drawAtmosphericLighting(width, height, elapsedTime) {
  context.save();
  context.globalCompositeOperation = "screen";

  const pulse = 0.78 + Math.sin(elapsedTime * 1.8) * 0.08;
  const lightGradient = context.createRadialGradient(
    width * 0.5,
    height * 0.34,
    0,
    width * 0.5,
    height * 0.34,
    width * 0.38
  );
  lightGradient.addColorStop(0, `rgba(255, 174, 68, ${0.16 * pulse})`);
  lightGradient.addColorStop(0.45, "rgba(255, 132, 43, 0.05)");
  lightGradient.addColorStop(1, "rgba(255, 132, 43, 0)");
  context.fillStyle = lightGradient;
  context.fillRect(0, 0, width, height);

  context.fillStyle = `rgba(121, 213, 208, ${0.018 + pulse * 0.008})`;
  context.beginPath();
  context.moveTo(width * 0.1, 0);
  context.lineTo(width * 0.24, 0);
  context.lineTo(width * 0.42, height);
  context.lineTo(width * 0.29, height);
  context.closePath();
  context.fill();
  context.restore();

  context.save();
  context.fillStyle = "#09090d";
  context.beginPath();
  context.arc(width * 0.5, height * 0.11, Math.max(12, width * 0.018), 0, Math.PI * 2);
  context.fill();
  context.strokeStyle = "#77727a";
  context.lineWidth = Math.max(2, width / 640);
  context.stroke();
  context.shadowColor = "#79d5d0";
  context.shadowBlur = 18;
  context.fillStyle = "#79d5d0";
  context.beginPath();
  context.arc(width * 0.5, height * 0.11, Math.max(3, width * 0.004), 0, Math.PI * 2);
  context.fill();
  context.restore();
}

function drawTungstenMachinery(width, height, elapsedTime) {
  context.save();
  const units = [
    { x: 0.1, y: 0.58, scale: 0.72 },
    { x: 0.9, y: 0.58, scale: 0.72 }
  ];

  units.forEach((unit, index) => {
    const x = width * unit.x;
    const y = height * unit.y;
    const scale = Math.min(width / 1280, height / 720) * unit.scale;
    const glow = 8 + Math.sin(elapsedTime * 2.1 + index) * 3;

    context.save();
    context.translate(x, y);
    context.scale(scale, scale);
    context.fillStyle = "#27252b";
    context.strokeStyle = "#77727a";
    context.lineWidth = 3;
    context.fillRect(-52, -25, 104, 50);
    context.strokeRect(-52, -25, 104, 50);

    context.fillStyle = "#0b0a0e";
    context.fillRect(-38, -14, 76, 28);
    context.strokeStyle = "#ffad43";
    context.shadowColor = "#ffad43";
    context.shadowBlur = glow;
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(-27, 8);
    context.lineTo(-27, -5);
    context.quadraticCurveTo(0, -15, 27, -5);
    context.lineTo(27, 8);
    context.stroke();
    context.restore();
  });
  context.restore();
}

function drawPlatforms(width, height) {
  context.save();

  getActivePlatforms().forEach((platform) => {
    const rect = getPlatformRect(platform);
    const x = rect.x;
    const y = rect.y;
    const platformWidth = rect.width;
    const platformHeight = rect.height;
    const metal = context.createLinearGradient(0, y, 0, y + platformHeight);
    metal.addColorStop(0, "#aaa59e");
    metal.addColorStop(0.18, "#55535a");
    metal.addColorStop(0.7, "#29282e");
    metal.addColorStop(1, "#111116");

    context.fillStyle = "#09090d";
    context.fillRect(x - 5, y - 5, platformWidth + 10, platformHeight + 10);
    context.fillStyle = metal;
    context.fillRect(x, y, platformWidth, platformHeight);
    context.fillStyle = "rgba(255, 173, 67, 0.45)";
    context.fillRect(x, y, platformWidth, Math.max(2, platformHeight * 0.13));

    context.strokeStyle = "#77727a";
    context.lineWidth = 2;
    for (let supportX = x + platformWidth * 0.12; supportX < x + platformWidth; supportX += platformWidth * 0.25) {
      context.beginPath();
      context.moveTo(supportX, y + platformHeight);
      context.lineTo(supportX - platformWidth * 0.06, y + platformHeight * 3.2);
      context.stroke();
    }
  });
  context.restore();
}

function drawLevelTwoEnvironment(width, height, elapsedTime) {
  if (barrierPhaseSystem.level !== 2) {
    return;
  }

  context.save();
  context.fillStyle = "rgba(4, 18, 24, 0.18)";
  context.fillRect(width * 0.5 - 2, height * 0.11, 4, height * 0.70);
  context.strokeStyle = "rgba(121, 213, 208, 0.24)";
  context.setLineDash([10, 12]);
  context.beginPath();
  context.moveTo(width * 0.5, height * 0.11);
  context.lineTo(width * 0.5, height * 0.81);
  context.stroke();
  context.setLineDash([]);

  levelTwoIndustrialObstacles.forEach((obstacle, index) => {
    const x = width * obstacle.x;
    const y = height * obstacle.y;
    const obstacleWidth = width * obstacle.width;
    const obstacleHeight = height * obstacle.height;
    context.fillStyle = "#29272e";
    context.strokeStyle = "#77727a";
    context.lineWidth = 3;
    context.fillRect(x, y, obstacleWidth, obstacleHeight);
    context.strokeRect(x, y, obstacleWidth, obstacleHeight);
    context.fillStyle = index % 2 ? "#ffad43" : "#79d5d0";
    context.shadowColor = context.fillStyle;
    context.shadowBlur = 8 + Math.sin(elapsedTime * 3 + index) * 3;
    context.fillRect(x + obstacleWidth * 0.25, y + obstacleHeight * 0.18, obstacleWidth * 0.5, 4);
  });
  context.restore();
}

function drawGlassAnodes(elapsedTime) {
  getActiveGlassAnodes().forEach((anode, index) => {
    const rect = getGlassAnodeRect(anode);
    const heat = Math.max(0, Math.min(1, (anode.temperature - 22) / (anode.maxTemperature - 22)));
    const pulse = 0.72 + Math.sin(elapsedTime * 4.5 + index) * 0.18;
    const warning = anode.state === "warning";
    const overheated = anode.state === "overheat";
    const cooling = anode.state === "cooldown";

    context.save();
    context.translate(rect.x + rect.width * 0.5, rect.y + rect.height * 0.5);

    context.fillStyle = overheated
      ? `rgba(255, 55, 55, ${0.18 + pulse * 0.12})`
      : `rgba(121, 213, 208, ${0.06 + heat * 0.07})`;
    context.strokeStyle = overheated
      ? `rgba(255, 95, 72, ${0.75 + pulse * 0.2})`
      : warning
        ? `rgba(255, 173, 67, ${0.75 + pulse * 0.2})`
        : `rgba(205, 235, 232, ${0.48 + pulse * 0.16})`;
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(-rect.width * 0.38, rect.height * 0.5);
    context.quadraticCurveTo(-rect.width * 0.5, 0, -rect.width * 0.34, -rect.height * 0.42);
    context.quadraticCurveTo(0, -rect.height * 0.58, rect.width * 0.34, -rect.height * 0.42);
    context.quadraticCurveTo(rect.width * 0.5, 0, rect.width * 0.38, rect.height * 0.5);
    context.closePath();
    context.fill();
    context.stroke();

    context.shadowColor = overheated ? "#ff2438" : warning ? "#ffad43" : anode.active ? "#79d5d0" : "#77727a";
    context.shadowBlur = (overheated || warning ? 24 : anode.active ? 18 : 8) * pulse;
    context.strokeStyle = overheated ? "#ff5a50" : warning ? "#ffd38a" : anode.active ? "#a8fff7" : "#aaa5a0";
    context.fillStyle = overheated ? "#ff2438" : warning ? "#ffad43" : anode.active ? "#79d5d0" : "#77727a";
    context.lineWidth = 2.5;
    context.beginPath();
    context.moveTo(-rect.width * 0.2, rect.height * 0.34);
    context.lineTo(-rect.width * 0.16, -rect.height * 0.12);
    context.quadraticCurveTo(0, -rect.height * 0.26, rect.width * 0.16, -rect.height * 0.12);
    context.lineTo(rect.width * 0.2, rect.height * 0.34);
    context.stroke();

    context.globalAlpha = overheated || warning ? 1 : anode.active ? 0.9 : 0.45;
    context.beginPath();
    context.arc(0, -rect.height * 0.18, 4 + heat * 3, 0, Math.PI * 2);
    context.fill();

    if (warning || overheated) {
      context.shadowBlur = 0;
      context.fillStyle = overheated ? "#ff2438" : "#ffd38a";
      context.font = "10px monospace";
      context.textAlign = "center";
      context.fillText(overheated ? "OVERHEAT" : "WARNING", 0, -rect.height * 0.7);
    } else if (cooling) {
      context.fillStyle = "#79d5d0";
      context.font = "9px monospace";
      context.textAlign = "center";
      context.fillText("COOL", 0, -rect.height * 0.7);
    }

    context.globalAlpha = 0.9;
    context.shadowBlur = 0;
    context.strokeStyle = "#77727a";
    context.lineWidth = 4;
    context.beginPath();
    context.moveTo(-rect.width * 0.38, rect.height * 0.5);
    context.lineTo(-rect.width * 0.38, rect.height * 0.68);
    context.moveTo(rect.width * 0.38, rect.height * 0.5);
    context.lineTo(rect.width * 0.38, rect.height * 0.68);
    context.stroke();

    context.restore();
  });
}

function drawEnergyBarriers(elapsedTime) {
  getActiveBarriers().forEach((barrier, barrierIndex) => {
    if (!barrier.active) {
      return;
    }

    const rect = getBarrierRect(barrier);
    const palette = barrierPalette[barrier.type];
    const pulse = 0.72 + Math.sin(elapsedTime * 3.2 + barrierIndex * 1.7) * 0.18;
    context.save();
    context.shadowColor = palette.glow;
    context.shadowBlur = 16 * pulse;
    context.fillStyle = palette.core;
    context.globalAlpha = 0.48 + pulse * 0.18;
    context.fillRect(rect.x, rect.y, rect.width, rect.height);

    context.globalAlpha = 0.95;
    context.strokeStyle = palette.core;
    context.lineWidth = 2;
    context.strokeRect(rect.x, rect.y, rect.width, rect.height);

    context.shadowBlur = 8;
    context.fillStyle = "#fff7dd";
    const energySpacing = 14;
    context.globalAlpha = 0.62;
    for (let offset = -rect.height; offset < rect.height * 2; offset += energySpacing) {
      const energyOffset = (elapsedTime * 18 + barrierIndex * 8) % energySpacing;
      const y = rect.y + rect.height - ((offset + energyOffset + rect.height) % (rect.height + energySpacing));
      if (y >= rect.y && y <= rect.y + rect.height) {
        context.fillRect(rect.x - 2, y, rect.width + 4, 2);
      }
    }

    context.restore();
  });

  if (barrierPhaseSystem.collisionFeedback > 0) {
    const width = gameState.viewportWidth;
    const height = gameState.viewportHeight;
    context.save();
    context.globalAlpha = Math.min(
      0.38,
      barrierPhaseSystem.collisionFeedback * 0.16
    );
    context.fillStyle =
      barrierPalette[getActiveBarrierPhase()].core;
    context.fillRect(0, 0, width, height);
    context.globalAlpha = 1;
    context.fillStyle = "#fff7dd";
    context.textAlign = "center";
    context.font = "13px monospace";
    context.fillText(
      `${barrierPhaseSystem.lastCollisionType === "barge" ? "BARGE" : barrierPhaseSystem.lastCollisionType === "anode" ? "ANODE" : "PLAYER"} // BARRIER BLOCK`,
      width * 0.5,
      82
    );
    context.restore();
  }
}

function drawBarrierPhaseWarning(elapsedTime) {
  const remaining = getBarrierPhaseRemaining();
  if (remaining > barrierPhaseSystem.warningSeconds) {
    return;
  }

  const width = gameState.viewportWidth;
  const nextIndex =
    (barrierPhaseSystem.phaseIndex + 1) % barrierPhaseSystem.phases.length;
  const nextPhase = barrierPhaseSystem.phases[nextIndex];
  const pulse = 0.72 + Math.sin(elapsedTime * 8) * 0.28;
  const palette = barrierPalette[nextPhase];

  context.save();
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillStyle = `rgba(9, 8, 13, ${0.78 + pulse * 0.12})`;
  context.fillRect(width * 0.5 - 150, 18, 300, 52);
  context.strokeStyle = palette.core;
  context.globalAlpha = pulse;
  context.lineWidth = 2;
  context.strokeRect(width * 0.5 - 150, 18, 300, 52);
  context.globalAlpha = 1;
  context.fillStyle = palette.core;
  context.font = "13px monospace";
  context.fillText(
    `PHASE SHIFT // ${nextPhase.toUpperCase()} ${Math.ceil(remaining)}s`,
    width * 0.5,
    44
  );
  context.restore();
}

function drawLaboratoryCurrent(elapsedTime) {
  const width = gameState.viewportWidth;
  const height = gameState.viewportHeight;
  const flowDirection = laboratoryCurrent.direction;
  const flowOffset = (elapsedTime * (25 + laboratoryCurrent.strength * 55) * flowDirection) % 90;

  context.save();
  context.globalCompositeOperation = "screen";
  context.lineWidth = 1.5;
  context.strokeStyle = `rgba(121, 213, 208, ${0.08 + laboratoryCurrent.strength * 0.16})`;
  for (let row = 0; row < 5; row += 1) {
    const y = height * (0.24 + row * 0.11);
    for (let x = -100 + flowOffset; x < width + 100; x += 90) {
      context.beginPath();
      context.moveTo(x, y);
      context.quadraticCurveTo(x + 24 * flowDirection, y - 7, x + 48 * flowDirection, y);
      context.stroke();
    }
  }

  const glow = context.createLinearGradient(0, 0, width, 0);
  if (flowDirection > 0) {
    glow.addColorStop(0, "rgba(121, 213, 208, 0)");
    glow.addColorStop(1, `rgba(121, 213, 208, ${0.035 * laboratoryCurrent.strength})`);
  } else {
    glow.addColorStop(0, `rgba(121, 213, 208, ${0.035 * laboratoryCurrent.strength})`);
    glow.addColorStop(1, "rgba(121, 213, 208, 0)");
  }
  context.fillStyle = glow;
  context.fillRect(0, height * 0.18, width, height * 0.58);
  context.restore();
}

function drawDestination() {
  const destination = getBargeDestination();
  context.save();
  context.strokeStyle = "rgba(121, 213, 208, 0.46)";
  context.fillStyle = "rgba(121, 213, 208, 0.05)";
  context.lineWidth = 2;
  context.setLineDash([8, 7]);
  context.beginPath();
  context.arc(destination.x, destination.y - 18, 34, 0, Math.PI * 2);
  context.fill();
  context.stroke();
  context.setLineDash([]);
  context.fillStyle = "rgba(121, 213, 208, 0.7)";
  context.font = "12px monospace";
  context.textAlign = "center";
  context.fillText("BARGE DESTINATION", destination.x, destination.y - 62);
  context.restore();
}

function drawBarge() {
  const position = getBargePosition();
  context.save();
  context.translate(position.x, position.y);

  context.fillStyle = "#09090d";
  context.beginPath();
  context.moveTo(-barge.width * 0.55, -barge.height * 0.18);
  context.lineTo(barge.width * 0.55, -barge.height * 0.18);
  context.lineTo(barge.width * 0.45, barge.height * 0.38);
  context.lineTo(-barge.width * 0.45, barge.height * 0.38);
  context.closePath();
  context.fill();

  const hull = context.createLinearGradient(0, -barge.height * 0.18, 0, barge.height * 0.38);
  hull.addColorStop(0, "#aaa59e");
  hull.addColorStop(0.22, "#5a5860");
  hull.addColorStop(1, "#25232a");
  context.fillStyle = hull;
  context.strokeStyle = "#77727a";
  context.lineWidth = 4;
  context.beginPath();
  context.moveTo(-barge.width * 0.55, -barge.height * 0.18);
  context.lineTo(barge.width * 0.55, -barge.height * 0.18);
  context.lineTo(barge.width * 0.45, barge.height * 0.38);
  context.lineTo(-barge.width * 0.45, barge.height * 0.38);
  context.closePath();
  context.fill();
  context.stroke();

  context.fillStyle = "#302e35";
  context.fillRect(-barge.width * 0.29, -barge.height * 0.62, barge.width * 0.58, barge.height * 0.44);
  context.strokeStyle = "#aaa5a0";
  context.strokeRect(-barge.width * 0.29, -barge.height * 0.62, barge.width * 0.58, barge.height * 0.44);

  context.fillStyle = "#ffad43";
  context.shadowColor = "#ffad43";
  context.shadowBlur = 10;
  for (let i = -2; i <= 2; i += 1) {
    context.fillRect(i * 22 - 3, -barge.height * 0.46, 6, 5);
  }
  context.restore();
}

function drawTungstenCapstan(elapsedTime) {
  const position = getCapstanPosition();
  const scale = Math.max(0.68, Math.min(gameState.viewportWidth / 1280, gameState.viewportHeight / 720));

  context.save();
  context.translate(position.x, position.y);
  context.scale(scale, scale);

  context.strokeStyle = tungstenCapstan.inRange
    ? "rgba(121, 213, 208, 0.58)"
    : "rgba(255, 173, 67, 0.16)";
  context.lineWidth = 2;
  context.setLineDash([7, 8]);
  context.beginPath();
  context.arc(0, 0, tungstenCapstan.interactionRange / scale, 0, Math.PI * 2);
  context.stroke();
  context.setLineDash([]);

  context.fillStyle = "#09090d";
  context.fillRect(-70, -38, 20, 92);
  context.fillRect(50, -38, 20, 92);
  context.strokeStyle = "#77727a";
  context.lineWidth = 5;
  context.strokeRect(-70, -38, 20, 92);
  context.strokeRect(50, -38, 20, 92);

  context.fillStyle = "#24232a";
  context.fillRect(-78, 47, 156, 17);
  context.strokeStyle = "#aaa5a0";
  context.lineWidth = 3;
  context.strokeRect(-78, 47, 156, 17);

  context.save();
  context.rotate(tungstenCapstan.rotation);
  const drumGradient = context.createLinearGradient(-48, -34, 48, 34);
  drumGradient.addColorStop(0, "#5f5b63");
  drumGradient.addColorStop(0.22, "#bbb5ad");
  drumGradient.addColorStop(0.5, "#343239");
  drumGradient.addColorStop(0.78, "#918d91");
  drumGradient.addColorStop(1, "#25232a");
  context.fillStyle = drumGradient;
  context.strokeStyle = "#151419";
  context.lineWidth = 5;
  context.beginPath();
  context.moveTo(-40, -44);
  context.lineTo(40, -44);
  context.quadraticCurveTo(53, -44, 53, -31);
  context.lineTo(53, 31);
  context.quadraticCurveTo(53, 44, 40, 44);
  context.lineTo(-40, 44);
  context.quadraticCurveTo(-53, 44, -53, 31);
  context.lineTo(-53, -31);
  context.quadraticCurveTo(-53, -44, -40, -44);
  context.closePath();
  context.fill();
  context.stroke();

  context.strokeStyle = "#aaa5a0";
  context.lineWidth = 4;
  for (let spoke = 0; spoke < 8; spoke += 1) {
    context.save();
    context.rotate((Math.PI * 2 * spoke) / 8);
    context.beginPath();
    context.moveTo(13, 0);
    context.lineTo(42, 0);
    context.stroke();
    context.restore();
  }
  context.restore();

  const pulse = 0.82 + Math.sin(elapsedTime * 4.2) * 0.12;
  context.shadowColor = "#ffad43";
  context.shadowBlur = 24 * pulse;
  context.fillStyle = "#ffd38a";
  context.beginPath();
  context.arc(0, 0, 7 + pulse * 2, 0, Math.PI * 2);
  context.fill();

  context.shadowBlur = 10;
  context.strokeStyle = "#fff0c7";
  context.lineWidth = 2;
  context.beginPath();
  context.moveTo(-18, 0);
  context.quadraticCurveTo(-9, -12, 0, 0);
  context.quadraticCurveTo(9, 12, 18, 0);
  context.stroke();

  context.restore();
}

function drawAnchorChain() {
  const capstan = getCapstanPosition();
  const anchor = getAnchorPosition();
  const dx = anchor.x - capstan.x;
  const dy = anchor.y - capstan.y;
  const totalDistance = Math.max(1, Math.hypot(dx, dy));
  const lengthScale = Math.max(
    0.18,
    Math.min(1, tungstenCapstan.chainLength / tungstenCapstan.maxChainLength)
  );
  const renderedDistance = Math.min(totalDistance, totalDistance * lengthScale);
  const ux = dx / totalDistance;
  const uy = dy / totalDistance;
  const endX = capstan.x + ux * renderedDistance;
  const endY = capstan.y + uy * renderedDistance;

  context.save();
  context.lineWidth = 2.5;
  context.strokeStyle = "#77727a";
  context.shadowColor = "#ffad43";
  context.shadowBlur = 5 + tungstenCapstan.ratchetFlash * 12;

  const linkCount = Math.max(8, Math.floor(renderedDistance / 15));
  for (let i = 0; i < linkCount; i += 1) {
    const t = i / linkCount;
    const nextT = (i + 0.5) / linkCount;
    const x = capstan.x + dx * t * (renderedDistance / totalDistance);
    const y = capstan.y + dy * t * (renderedDistance / totalDistance);
    const sag = Math.sin(Math.PI * nextT) * (18 * (1 - tungstenCapstan.chainTension));
    context.save();
    context.translate(x, y + sag);
    context.rotate(Math.atan2(dy, dx) + (i % 2 === 0 ? Math.PI * 0.5 : 0));
    context.beginPath();
    context.ellipse(0, 0, 7, 3.5, 0, 0, Math.PI * 2);
    context.stroke();
    context.restore();
  }

  context.shadowBlur = 0;
  context.fillStyle = "#302e35";
  context.strokeStyle = "#aaa5a0";
  context.lineWidth = 3;
  context.beginPath();
  context.arc(anchor.x, anchor.y, 13, 0, Math.PI * 2);
  context.fill();
  context.stroke();
  context.beginPath();
  context.moveTo(anchor.x - 7, anchor.y - 5);
  context.lineTo(anchor.x + 7, anchor.y - 5);
  context.lineTo(anchor.x + 13, anchor.y + 17);
  context.lineTo(anchor.x - 13, anchor.y + 17);
  context.closePath();
  context.stroke();

  context.restore();
}

function drawLegacyCapstanHUD() {
  const width = gameState.viewportWidth;
  const height = gameState.viewportHeight;
  const position = getCapstanPosition();

  context.save();
  context.textAlign = "center";
  context.textBaseline = "middle";

  if (tungstenCapstan.inRange && !tungstenCapstan.active) {
    const promptY = position.y - Math.max(90, height * 0.14);
    context.fillStyle = "rgba(9, 8, 13, 0.88)";
    context.fillRect(position.x - 86, promptY - 20, 172, 40);
    context.strokeStyle = "#79d5d0";
    context.lineWidth = 1;
    context.strokeRect(position.x - 86, promptY - 20, 172, 40);
    context.fillStyle = "#79d5d0";
    context.font = `${Math.max(11, width * 0.011)}px monospace`;
    context.fillText("[ E ] ENGAGE CAPSTAN", position.x, promptY);
  }

  if (tungstenCapstan.active) {
    context.fillStyle = "rgba(9, 8, 13, 0.9)";
    context.fillRect(18, 18, Math.min(280, width * 0.34), 74);
    context.strokeStyle = "#ffad43";
    context.strokeRect(18, 18, Math.min(280, width * 0.34), 74);
    context.fillStyle = "#ffd38a";
    context.font = `${Math.max(12, width * 0.012)}px monospace`;
    context.textAlign = "left";
    context.fillText("CAPSTAN ENGAGED", 34, 38);
    context.fillStyle = "#79d5d0";
    context.font = `${Math.max(10, width * 0.009)}px monospace`;
    context.fillText("E: ratchet  |  E/Escape: release", 34, 60);
    context.fillStyle = "#302e35";
    context.fillRect(34, 70, 220, 8);
    context.fillStyle = "#ffad43";
    context.fillRect(34, 70, 220 * barge.progress, 8);
  }

  context.fillStyle = "rgba(9, 8, 13, 0.82)";
  context.fillRect(width - 214, 18, 196, 86);
  context.strokeStyle = "#77727a";
  context.strokeRect(width - 214, 18, 196, 86);
  context.textAlign = "left";
  context.fillStyle = "#aaa5a0";
  context.font = `${Math.max(10, width * 0.009)}px monospace`;
  context.fillText("BARGE HAULING", width - 198, 38);
  context.fillStyle = "#79d5d0";
  context.fillText(`${Math.round(barge.progress * 100)}% COMPLETE`, width - 198, 57);
  context.fillStyle = "#aaa5a0";
  context.fillText("CURRENT", width - 198, 76);
  context.fillStyle =
    laboratoryCurrent.strength > 0.75 ? "#ff7548" :
    laboratoryCurrent.strength > 0.5 ? "#ffad43" : "#79d5d0";
  context.fillText(
    `${laboratoryCurrent.levelPreset.toUpperCase()} ${Math.round(laboratoryCurrent.strength * 100)}%`,
    width - 198,
    95
  );

  if (barrierPhaseSystem.level === 2) {
    context.fillStyle = "rgba(9, 8, 13, 0.88)";
    context.fillRect(18, height - 100, 210, 42);
    context.strokeStyle = "#77727a";
    context.strokeRect(18, height - 100, 210, 42);
    context.fillStyle = "#79d5d0";
    context.textAlign = "left";
    context.font = "10px monospace";
    context.fillText(
      `UPPER ${Math.round(levelTwoBarges[0].progress * 100)}%  |  LOWER ${Math.round(levelTwoBarges[1].progress * 100)}%`,
      30,
      height - 75
    );
  }

  const activePhase = barrierPhaseSystem.phases[barrierPhaseSystem.phaseIndex];
  const phasePalette = barrierPalette[activePhase];
  context.fillStyle = "rgba(9, 8, 13, 0.88)";
  context.fillRect(width * 0.5 - 94, height - 62, 188, 44);
  context.strokeStyle = phasePalette.core;
  context.strokeRect(width * 0.5 - 94, height - 62, 188, 44);
  context.textAlign = "center";
  context.fillStyle = phasePalette.core;
  context.fillText(
    `${activePhase.toUpperCase()} PHASE // ${getBarrierPhaseRemaining().toFixed(1)}s`,
    width * 0.5,
    height - 40
  );

  const hazardousAnode = getActiveGlassAnodes().find((anode) =>
    ["warning", "overheat"].includes(anode.state)
  );
  if (hazardousAnode) {
    const warningColor = hazardousAnode.state === "overheat" ? "#ff2438" : "#ffad43";
    context.fillStyle = "rgba(9, 8, 13, 0.9)";
    context.fillRect(width * 0.5 - 120, 78, 240, 38);
    context.strokeStyle = warningColor;
    context.strokeRect(width * 0.5 - 120, 78, 240, 38);
    context.fillStyle = warningColor;
    context.fillText(
      `${hazardousAnode.state.toUpperCase()} // ${Math.round(hazardousAnode.temperature)} C`,
      width * 0.5,
      97
    );
  }

  const healthWidth = 180;
  context.fillStyle = "rgba(9, 8, 13, 0.9)";
  context.fillRect(18, height - 52, healthWidth + 32, 34);
  context.strokeStyle = player.damageFlash > 0 ? "#ff2438" : "#77727a";
  context.strokeRect(18, height - 52, healthWidth + 32, 34);
  context.textAlign = "left";
  context.fillStyle = "#aaa5a0";
  context.font = "10px monospace";
  context.fillText("HEALTH", 30, height - 35);
  context.fillStyle = player.health > 35 ? "#79d5d0" : "#ff4d55";
  context.fillRect(78, height - 44, healthWidth * (player.health / player.maxHealth), 10);

  context.restore();
}

function drawCapstanHUD() {
  const width = gameState.viewportWidth;
  const height = gameState.viewportHeight;
  const scale = Math.max(0.78, Math.min(width / 1280, 1));
  const leftWidth = Math.min(250, width * 0.27);
  const rightWidth = Math.min(220, width * 0.24);
  const activePhase = barrierPhaseSystem.phases[barrierPhaseSystem.phaseIndex];
  const phaseColor = barrierPalette[activePhase].core;

  context.save();
  context.textBaseline = "middle";
  context.font = `${Math.max(9, 10 * scale)}px monospace`;

  context.fillStyle = "rgba(9, 8, 13, 0.88)";
  context.fillRect(14, 14, leftWidth, 116);
  context.strokeStyle = "#77727a";
  context.strokeRect(14, 14, leftWidth, 116);
  context.textAlign = "left";
  context.fillStyle = "#79d5d0";
  context.fillText(`LEVEL ${barrierPhaseSystem.level} // ${barrierPhaseSystem.level === 1 ? "GUIDED" : "SPLIT-LANE"}`, 26, 34);
  context.fillStyle = "#aaa5a0";
  context.fillText("HEALTH", 26, 58);
  context.fillStyle = "#302e35";
  context.fillRect(82, 50, leftWidth - 96, 8);
  context.fillStyle = player.health > 35 ? "#79d5d0" : "#ff4d55";
  context.fillRect(82, 50, (leftWidth - 96) * player.health / player.maxHealth, 8);
  context.fillStyle = "#aaa5a0";
  context.fillText("CHAIN", 26, 82);
  context.fillStyle = "#302e35";
  context.fillRect(82, 74, leftWidth - 96, 8);
  context.fillStyle = "#ffad43";
  context.fillRect(82, 74, (leftWidth - 96) * tungstenCapstan.chainTension, 8);
  context.fillStyle = "#aaa5a0";
  context.fillText("CAPSTAN", 26, 106);
  const activeCapstan = barrierPhaseSystem.level === 2
    ? levelTwoCapstans.find((capstan) => capstan.active)
    : tungstenCapstan.active ? tungstenCapstan : null;
  context.fillStyle = activeCapstan ? "#79d5d0" : "#77727a";
  context.fillText(activeCapstan ? "ENGAGED" : "STANDBY", 90, 106);

  context.fillStyle = "rgba(9, 8, 13, 0.88)";
  context.fillRect(width - rightWidth - 14, 14, rightWidth, 116);
  context.strokeStyle = "#77727a";
  context.strokeRect(width - rightWidth - 14, 14, rightWidth, 116);
  context.fillStyle = "#aaa5a0";
  context.fillText("CURRENT", width - rightWidth, 34);
  context.fillStyle = laboratoryCurrent.strength > 0.75 ? "#ff7548" : laboratoryCurrent.strength > 0.5 ? "#ffad43" : "#79d5d0";
  context.fillText(`${laboratoryCurrent.levelPreset.toUpperCase()} ${Math.round(laboratoryCurrent.strength * 100)}%`, width - rightWidth, 58);
  context.fillStyle = "#aaa5a0";
  context.fillText("RED / AMBER / CYAN", width - rightWidth, 82);
  context.fillStyle = phaseColor;
  context.fillText(`${activePhase.toUpperCase()} // ${getBarrierPhaseRemaining().toFixed(1)}s`, width - rightWidth, 106);

  context.fillStyle = "rgba(9, 8, 13, 0.88)";
  context.fillRect(14, height - 82, 270, 68);
  context.strokeStyle = "#77727a";
  context.strokeRect(14, height - 82, 270, 68);
  context.fillStyle = "#79d5d0";
  if (barrierPhaseSystem.level === 2) {
    context.fillText(
      `UPPER ${Math.round(levelTwoBarges[0].progress * 100)}% // ${levelTwoBarges[0].completed ? "DONE" : "ACTIVE"}`,
      26,
      height - 58
    );
    context.fillText(
      `LOWER ${Math.round(levelTwoBarges[1].progress * 100)}% // ${levelTwoBarges[1].completed ? "DONE" : "ACTIVE"}`,
      26,
      height - 34
    );
  } else {
    context.fillText(`BARGE ${Math.round(barge.progress * 100)}%`, 26, height - 58);
    context.fillStyle = barge.progress >= 0.995 ? "#79d5d0" : "#aaa5a0";
    context.fillText(barge.progress >= 0.995 ? "OBJECTIVE COMPLETE" : "OBJECTIVE: REACH DESTINATION", 26, height - 34);
  }

  const hazardousAnode = getActiveGlassAnodes().find((anode) =>
    ["warning", "overheat"].includes(anode.state)
  );
  if (hazardousAnode) {
    const warningColor = hazardousAnode.state === "overheat" ? "#ff2438" : "#ffad43";
    context.fillStyle = "rgba(9, 8, 13, 0.92)";
    context.fillRect(width * 0.5 - 128, 14, 256, 38);
    context.strokeStyle = warningColor;
    context.strokeRect(width * 0.5 - 128, 14, 256, 38);
    context.textAlign = "center";
    context.fillStyle = warningColor;
    context.fillText(`ANODE ${hazardousAnode.state.toUpperCase()} // ${Math.round(hazardousAnode.temperature)} C`, width * 0.5, 33);
  }

  context.restore();
}

function drawLevelOneTutorial() {
  if (barrierPhaseSystem.level !== 1) {
    return;
  }

  const step = getTutorialStep();
  if (!step || levelOneTutorial.dismissed.has(step.id)) {
    return;
  }

  const width = gameState.viewportWidth;
  const boxWidth = Math.min(430, width * 0.62);
  const boxX = width * 0.5 - boxWidth * 0.5;
  const boxY = 72;

  context.save();
  context.fillStyle = "rgba(9, 8, 13, 0.94)";
  context.fillRect(boxX, boxY, boxWidth, 68);
  context.strokeStyle = "#79d5d0";
  context.lineWidth = 1;
  context.strokeRect(boxX, boxY, boxWidth, 68);
  context.textAlign = "left";
  context.fillStyle = "#ffad43";
  context.font = "12px monospace";
  context.fillText(step.title.toUpperCase(), boxX + 14, boxY + 20);
  context.fillStyle = "#dcd5c6";
  context.font = "11px monospace";
  context.fillText(step.text, boxX + 14, boxY + 43);
  context.fillStyle = "#79d5d0";
  context.textAlign = "right";
  context.fillText("[X] DISMISS", boxX + boxWidth - 12, boxY + 20);
  context.restore();
}

function drawLevelTwoCapstansAndBarges(elapsedTime) {
  if (barrierPhaseSystem.level !== 2) {
    return;
  }

  levelTwoBarges.forEach((targetBarge) => {
    const position = getLevelTwoBargePosition(targetBarge);
    context.save();
    context.translate(position.x, position.y);
    context.fillStyle = targetBarge.completed ? "#465b58" : "#302e35";
    context.strokeStyle = targetBarge.completed ? "#79d5d0" : "#aaa5a0";
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(-targetBarge.width * 0.5, -targetBarge.height * 0.15);
    context.lineTo(targetBarge.width * 0.5, -targetBarge.height * 0.15);
    context.lineTo(targetBarge.width * 0.42, targetBarge.height * 0.38);
    context.lineTo(-targetBarge.width * 0.42, targetBarge.height * 0.38);
    context.closePath();
    context.fill();
    context.stroke();
    context.fillStyle = "#ffad43";
    context.fillRect(-targetBarge.width * 0.25, -targetBarge.height * 0.45, targetBarge.width * 0.5, 8);
    context.restore();
  });

  levelTwoCapstans.forEach((capstan, index) => {
    const position = getLevelTwoCapstanPosition(capstan);
    context.save();
    context.translate(position.x, position.y);
    context.fillStyle = "#24232a";
    context.strokeStyle = capstan.inRange ? "#79d5d0" : "#77727a";
    context.lineWidth = 3;
    context.beginPath();
    context.arc(0, 0, 34, 0, Math.PI * 2);
    context.fill();
    context.stroke();
    context.rotate(capstan.rotation);
    context.strokeStyle = "#ffad43";
    context.beginPath();
    context.moveTo(-24, 0);
    context.lineTo(24, 0);
    context.moveTo(0, -24);
    context.lineTo(0, 24);
    context.stroke();

    const targetBarge = levelTwoBarges[index];
    const bargePosition = getLevelTwoBargePosition(targetBarge);
    context.restore();
    context.save();
    context.strokeStyle = "#77727a";
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(position.x, position.y);
    context.lineTo(bargePosition.x - targetBarge.width * 0.5, bargePosition.y);
    context.stroke();
    context.restore();
  });
}

function drawLaboratory(elapsedTime) {
  if (!context) {
    return;
  }

  const width = gameState.viewportWidth;
  const height = gameState.viewportHeight;
  drawIndustrialBackground(width, height);
  drawMechanicalPipes(width, height);
  drawGrid(width, height);
  drawLaboratoryCurrent(gameState.elapsedTime);
  drawAtmosphericLighting(width, height, elapsedTime);
  drawTungstenMachinery(width, height, elapsedTime);
  drawLevelTwoEnvironment(width, height, elapsedTime);
  drawPlatforms(width, height);
  drawLevelTwoCapstansAndBarges(elapsedTime);
  drawGlassAnodes(elapsedTime);
  drawEnergyBarriers(elapsedTime);
  drawBarrierPhaseWarning(elapsedTime);
  drawDestination();
  drawBarge();
  drawTungstenCapstan(elapsedTime);
  drawAnchorChain();
  drawCapstanHUD();
  drawLevelOneTutorial();

  context.save();
  context.fillStyle = "rgba(255, 173, 67, 0.22)";
  context.font = `${Math.max(12, width * 0.018)}px monospace`;
  context.textAlign = "center";
  context.fillText("ANNEX 07 // FILAMENT ARRAY", width * 0.5, height * 0.2);
  context.restore();

  drawPanel(width, height);

  context.save();
  context.fillStyle = "rgba(9, 8, 13, 0.72)";
  context.fillRect(width * 0.5 - 110, 10, 220, 24);
  context.textAlign = "center";
  context.fillStyle = "#79d5d0";
  context.font = "11px monospace";
  context.fillText("LEVEL 1 // GUIDED STARTER", width * 0.5, 26);
  context.restore();

  if (gameState.lost) {
    context.save();
    context.fillStyle = "rgba(9, 8, 13, 0.82)";
    context.fillRect(0, 0, width, height);
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillStyle = "#ff4d55";
    context.font = `${Math.max(24, width * 0.04)}px monospace`;
    context.fillText("SYSTEM FAILURE", width * 0.5, height * 0.46);
    context.fillStyle = "#aaa5a0";
    context.font = `${Math.max(12, width * 0.014)}px monospace`;
    context.fillText("OPERATOR LOST", width * 0.5, height * 0.54);
    context.restore();
  }

  if (player.damageFlash > 0) {
    context.save();
    context.globalAlpha = player.damageFlash * 0.22;
    context.fillStyle = "#ff2438";
    context.fillRect(0, 0, width, height);
    context.restore();
  }

  function drawLevelOneVictory() {
    if (!gameState.completed) {
      return;
    }

    const width = gameState.viewportWidth;
    const height = gameState.viewportHeight;
    const panelWidth = Math.min(520, width * 0.78);
    const panelHeight = 280;
    const panelX = width * 0.5 - panelWidth * 0.5;
    const panelY = height * 0.5 - panelHeight * 0.5;

    context.save();
    context.fillStyle = "rgba(5, 5, 8, 0.88)";
    context.fillRect(0, 0, width, height);
    context.fillStyle = "#15131a";
    context.strokeStyle = "#79d5d0";
    context.lineWidth = 2;
    context.fillRect(panelX, panelY, panelWidth, panelHeight);
    context.strokeRect(panelX, panelY, panelWidth, panelHeight);

    context.textAlign = "center";
    context.fillStyle = "#ffad43";
    context.font = `${Math.max(24, width * 0.032)}px monospace`;
    context.fillText("LEVEL 1 COMPLETE", width * 0.5, panelY + 58);
    context.fillStyle = "#dcd5c6";
    context.font = "13px monospace";
    context.fillText("The heavy barge has reached the destination.", width * 0.5, panelY + 102);
    context.fillStyle = "#79d5d0";
    context.font = "11px monospace";

    const levelTwoButton = { x: panelX + 44, y: panelY + 150, width: panelWidth - 88, height: 42 };
    const replayButton = { x: panelX + 44, y: panelY + 204, width: panelWidth - 88, height: 42 };
    [levelTwoButton, replayButton].forEach((button) => {
      context.fillStyle = "#24232a";
      context.fillRect(button.x, button.y, button.width, button.height);
      context.strokeStyle = "#aaa5a0";
      context.strokeRect(button.x, button.y, button.width, button.height);
    });

    context.fillStyle = "#79d5d0";
    context.fillText("CONTINUE TO LEVEL 2", width * 0.5, levelTwoButton.y + 27);
    context.fillStyle = "#dcd5c6";
    context.fillText("REPLAY LEVEL 1", width * 0.5, replayButton.y + 27);

    context.restore();
  }

  function drawLevelTwoVictory() {
    if (!gameState.completed || barrierPhaseSystem.level !== 2) {
      return;
    }

    const width = gameState.viewportWidth;
    const height = gameState.viewportHeight;
    const panelWidth = Math.min(560, width * 0.82);
    const panelHeight = 320;
    const panelX = width * 0.5 - panelWidth * 0.5;
    const panelY = height * 0.5 - panelHeight * 0.5;

    context.save();
    context.fillStyle = "rgba(5, 5, 8, 0.9)";
    context.fillRect(0, 0, width, height);
    context.fillStyle = "#15131a";
    context.strokeStyle = "#79d5d0";
    context.lineWidth = 2;
    context.fillRect(panelX, panelY, panelWidth, panelHeight);
    context.strokeRect(panelX, panelY, panelWidth, panelHeight);
    context.textAlign = "center";
    context.fillStyle = "#ffad43";
    context.font = `${Math.max(22, width * 0.03)}px monospace`;
    context.fillText("LEVEL 2 COMPLETE", width * 0.5, panelY + 58);
    context.fillStyle = "#dcd5c6";
    context.font = "13px monospace";
    context.fillText("Both split-lane barges secured.", width * 0.5, panelY + 96);
    context.fillStyle = "#79d5d0";
    context.fillText("UPPER: SECURED   |   LOWER: SECURED", width * 0.5, panelY + 126);

    const replayY = panelY + 176;
    const restartY = panelY + 230;
    [replayY, restartY].forEach((y) => {
      context.fillStyle = "#24232a";
      context.fillRect(panelX + 54, y, panelWidth - 108, 40);
      context.strokeStyle = "#aaa5a0";
      context.strokeRect(panelX + 54, y, panelWidth - 108, 40);
    });
    context.fillStyle = "#79d5d0";
    context.fillText("REPLAY LEVEL 2", width * 0.5, replayY + 26);
    context.fillStyle = "#dcd5c6";
    context.fillText("RESTART LEVEL 1", width * 0.5, restartY + 26);
    context.restore();
  }
}

function runLoadingSequence() {
  if (!loadingScreen || !loadingProgress) {
    return;
  }

  const stages = [18, 43, 71, 100];
  let stageIndex = 0;

  function advance() {
    loadingProgress.style.width = `${stages[stageIndex]}%`;
    stageIndex += 1;

    if (stageIndex < stages.length) {
      window.setTimeout(advance, 280);
      return;
    }

    window.setTimeout(() => {
      loadingScreen.classList.add("is-hidden");
    }, 300);
  }

  window.setTimeout(advance, 180);
}

function update(deltaTime) {
  if (gameState.mode !== "playing") {
    return;
  }
  if (gameState.lost && gameState.mode !== "defeat") {
    gameState.mode = "defeat";
  }
  if (gameState.completed || gameState.lost) {
    gameState.elapsedTime += deltaTime;
    return;
  }

  gameState.elapsedTime += deltaTime;
  player.invulnerableFor = Math.max(0, player.invulnerableFor - deltaTime);
  player.damageFlash = Math.max(0, player.damageFlash - deltaTime * 3.4);
  updateBarrierPhases(deltaTime);
  updateGlassAnodes(deltaTime);
  updateCapstan(deltaTime);
  updateBarge(deltaTime);
  updateLevelTwoHauling(deltaTime);

  const movingLeft = pressedKeys.has("arrowleft") || pressedKeys.has("a");
  const movingRight = pressedKeys.has("arrowright") || pressedKeys.has("d");
  const direction = (movingRight ? 1 : 0) - (movingLeft ? 1 : 0);

  if (tungstenCapstan.active) {
    player.velocityX = 0;
    player.state = "operating";
  } else
  if (direction !== 0) {
    const targetVelocity = direction * player.speed;
    const velocityChange = player.acceleration * deltaTime;
    if (player.velocityX < targetVelocity) {
      player.velocityX = Math.min(targetVelocity, player.velocityX + velocityChange);
    } else {
      player.velocityX = Math.max(targetVelocity, player.velocityX - velocityChange);
    }
    player.facing = direction;
    player.state = "running";
  } else {
    if (player.velocityX > 0) {
      player.velocityX = Math.max(0, player.velocityX - player.friction * deltaTime);
    } else if (player.velocityX < 0) {
      player.velocityX = Math.min(0, player.velocityX + player.friction * deltaTime);
    }
    player.state = "idle";
  }

  if (jumpRequested && player.onGround && !tungstenCapstan.active) {
    player.velocityY = -player.jumpStrength;
    player.onGround = false;
  }
  jumpRequested = false;

  player.x += player.velocityX * deltaTime;
  for (const platform of getCollisionPlatforms()) {
    if (platform.type !== "elevated") {
      continue;
    }

    const playerBottom = player.y + player.height;
    const playerTop = player.y;
    const verticallyInside = playerBottom > platform.y + 4 && playerTop < platform.y + platform.height;
    if (!verticallyInside) {
      continue;
    }

    const previousLeft = player.x - player.velocityX * deltaTime;
    const previousRight = previousLeft + player.width;
    const playerLeft = player.x;
    const playerRight = player.x + player.width;
    if (previousRight <= platform.x && playerRight > platform.x) {
      player.x = platform.x - player.width;
      player.velocityX = 0;
    } else if (previousLeft >= platform.x + platform.width && playerLeft < platform.x + platform.width) {
      player.x = platform.x + platform.width;
      player.velocityX = 0;
    }
  }

  getActiveBarriers().forEach((barrier) => {
    if (!isBarrierBlocking(barrier)) {
      return;
    }
    const rect = getBarrierRect(barrier);
    const playerBottom = player.y + player.height;
    const verticallyInside = playerBottom > rect.y + 2 && player.y < rect.y + rect.height;
    if (!verticallyInside) {
      return;
    }

    const previousLeft = player.x - player.velocityX * deltaTime;
    const previousRight = previousLeft + player.width;
    const playerLeft = player.x;
    const playerRight = player.x + player.width;
    if (previousRight <= rect.x && playerRight > rect.x) {
      player.x = rect.x - player.width;
      player.velocityX = 0;
      barrierPhaseSystem.collisionFeedback = getBarrierRuleSet().feedbackIntensity;
      barrierPhaseSystem.lastCollisionType = "player";
    } else if (previousLeft >= rect.x + rect.width && playerLeft < rect.x + rect.width) {
      player.x = rect.x + rect.width;
      player.velocityX = 0;
      barrierPhaseSystem.collisionFeedback = getBarrierRuleSet().feedbackIntensity;
      barrierPhaseSystem.lastCollisionType = "player";
    }
  });

  getActiveGlassAnodes().forEach((anode) => {
    const rect = getGlassAnodeRect(anode);
    const playerBottom = player.y + player.height;
    const playerTop = player.y;
    const verticallyInside = playerBottom > rect.y && playerTop < rect.y + rect.height;
    const horizontallyInside =
      player.x + player.width > rect.x && player.x < rect.x + rect.width;
    if (verticallyInside && horizontallyInside) {
      const previousLeft = player.x - player.velocityX * deltaTime;
      const previousRight = previousLeft + player.width;
      if (previousRight <= rect.x) {
        player.x = rect.x - player.width;
      } else if (previousLeft >= rect.x + rect.width) {
        player.x = rect.x + rect.width;
      } else {
        player.x = player.x < rect.x ? rect.x - player.width : rect.x + rect.width;
      }
      player.velocityX = 0;
      barrierPhaseSystem.collisionFeedback = getBarrierRuleSet().feedbackIntensity;
      barrierPhaseSystem.lastCollisionType = "anode";
      if (anode.overheated && player.invulnerableFor <= 0) {
        player.health = Math.max(0, player.health - 20);
        player.invulnerableFor = 1.35;
        player.damageFlash = 1;
        if (player.health <= 0) {
          gameState.lost = true;
          gameState.mode = "defeat";
        }
      }
    }
  });

  const previousBottom = player.y + player.height;
  const previousTop = player.y;
  player.velocityY += player.gravity * deltaTime;
  player.y += player.velocityY * deltaTime;

  let landingSurface = null;
  if (player.velocityY >= 0) {
    const currentBottom = player.y + player.height;
    [...getCollisionPlatforms(), ...getActiveBarriers().filter(isBarrierBlocking).map(getBarrierRect)].forEach((surface) => {
      const playerLeft = player.x;
      const playerRight = player.x + player.width;
      const overlapsHorizontally = horizontalOverlap(surface, playerLeft, playerRight);
      const crossedSurface = previousBottom <= surface.y + 5 && currentBottom >= surface.y;

      if (overlapsHorizontally && crossedSurface) {
        if (!landingSurface || surface.y < landingSurface.y) {
          landingSurface = surface;
        }
      }
    });
  }

  if (landingSurface) {
    player.y = landingSurface.y - player.height;
    player.velocityY = 0;
    player.onGround = true;
  } else {
    const currentTop = player.y;
    let undersideSurface = null;
    if (player.velocityY < 0) {
      [...getCollisionPlatforms(), ...getActiveBarriers().filter(isBarrierBlocking).map(getBarrierRect)].forEach((surface) => {
        if (surface.type === "ground") {
          return;
        }
        const playerLeft = player.x;
        const playerRight = player.x + player.width;
        if (
          horizontalOverlap(surface, playerLeft, playerRight) &&
          previousTop >= surface.y + surface.height &&
          currentTop <= surface.y + surface.height
        ) {
          undersideSurface = undersideSurface || surface;
        }
      });
    }

    if (undersideSurface) {
      player.y = undersideSurface.y + undersideSurface.height;
      player.velocityY = 0;
    }
    player.onGround = false;
  }

  if (player.y <= 0) {
    player.y = 0;
    if (player.velocityY < 0) {
      player.velocityY = 0;
    }
  }

  clampPlayerToBoundaries();
}

function render() {
  if (!context) {
    return;
  }

  clearCanvas();
  if (gameState.menuOpen) {
    drawMainMenu(gameState.elapsedTime);
    return;
  }
  drawLaboratory(gameState.elapsedTime);
  drawPlayer(gameState.elapsedTime);
  if (gameState.mode === "paused") {
    drawPauseScreen();
  } else if (gameState.mode === "defeat") {
    drawDefeatScreen();
  }
  if (barrierPhaseSystem.level === 2) {
    drawLevelTwoVictory();
  } else {
    drawLevelOneVictory();
  }
}

function drawOverlayPanel(title, subtitle, actions) {
  const width = gameState.viewportWidth;
  const height = gameState.viewportHeight;
  const panelWidth = Math.min(520, width * 0.78);
  const panelHeight = 244;
  const panelX = width * 0.5 - panelWidth * 0.5;
  const panelY = height * 0.5 - panelHeight * 0.5;

  context.save();
  context.fillStyle = "rgba(5, 5, 8, 0.84)";
  context.fillRect(0, 0, width, height);
  context.fillStyle = "#15131a";
  context.strokeStyle = "#79d5d0";
  context.fillRect(panelX, panelY, panelWidth, panelHeight);
  context.strokeRect(panelX, panelY, panelWidth, panelHeight);
  context.textAlign = "center";
  context.fillStyle = "#ffad43";
  context.font = "26px monospace";
  context.fillText(title, width * 0.5, panelY + 58);
  context.fillStyle = "#dcd5c6";
  context.font = "12px monospace";
  context.fillText(subtitle, width * 0.5, panelY + 94);

  actions.forEach((action, index) => {
    const y = panelY + 128 + index * 48;
    context.fillStyle = "#24232a";
    context.fillRect(panelX + 54, y, panelWidth - 108, 38);
    context.strokeStyle = "#aaa5a0";
    context.strokeRect(panelX + 54, y, panelWidth - 108, 38);
    context.fillStyle = "#79d5d0";
    context.fillText(action.label, width * 0.5, y + 25);
  });
  context.restore();
  return { panelX, panelY, panelWidth, panelHeight };
}

function drawPauseScreen() {
  drawOverlayPanel("PAUSED", "Press P or Escape to resume.", [
    { label: "RESUME" },
    { label: "RESTART LEVEL" }
  ]);
}

function drawDefeatScreen() {
  drawOverlayPanel("OPERATOR LOST", "Health depleted.", [
    { label: "RESTART LEVEL" },
    { label: "MAIN MENU" }
  ]);
}

function gameLoop(timestamp) {
  if (!gameState.running) {
    return;
  }

  if (!gameState.lastFrameTime) {
    gameState.lastFrameTime = timestamp;
  }

  const deltaTime = Math.min((timestamp - gameState.lastFrameTime) / 1000, 0.1);
  gameState.lastFrameTime = timestamp;

  if (gameState.mode === "playing") {
    update(deltaTime);
  } else if (gameState.mode === "menu") {
    gameState.elapsedTime += deltaTime;
  }
  render();
  window.requestAnimationFrame(gameLoop);
}

function startSelectedLevel(level) {
  gameState.menuOpen = false;
  gameState.mode = "playing";
  gameState.instructionsOpen = false;
  gameState.completed = false;
  gameState.lost = false;
  if (level === 2) {
    configureLevelTwo();
  } else {
    laboratoryCurrent.levelPreset = "calm";
    laboratoryCurrent.strength = laboratoryCurrent.presets.calm;
    barge.weight = levelOneConfig.bargeWeight;
    barge.normalizedX = barge.startNormalizedX;
    barge.velocityX = 0;
    barge.progress = 0;
    tungstenCapstan.active = false;
    tungstenCapstan.rotation = 0;
    tungstenCapstan.rotationSpeed = 0;
    tungstenCapstan.targetRotationSpeed = 0;
    tungstenCapstan.chainLength = 520;
    tungstenCapstan.chainTension = 0.5;
    barrierPhaseSystem.warningSeconds = 4;
    setBarrierLevel(1);
  }
  initializePlayer();
  gameState.running = true;
  gameState.lastFrameTime = 0;
}

function initializeGame() {
  if (!canvas || !context) {
    return;
  }

  resizeCanvas();
  gameState.menuOpen = true;
  laboratoryCurrent.levelPreset = "calm";
  laboratoryCurrent.strength = laboratoryCurrent.presets.calm;
  barge.weight = levelOneConfig.bargeWeight;
  barge.destinationNormalizedX = levelOneConfig.destinationNormalizedX;
  barrierPhaseSystem.warningSeconds = 4;
  barrierPhaseSystem.level = levelOneConfig.barrierLevel;
  initializePlayer();
  setBarrierLevel(barrierPhaseSystem.level);
  runLoadingSequence();
  gameState.running = true;
  gameState.lastFrameTime = 0;
  window.requestAnimationFrame(gameLoop);
}

function configureLevelTwo() {
  barrierPhaseSystem.level = 2;
  barrierPhaseSystem.warningSeconds = 2;
  laboratoryCurrent.levelPreset = "strong";
  laboratoryCurrent.strength = 1;
  activeBarrierLayout = "reserve";
  setBarrierLevel(2);
  barge.normalizedX = 0.82;
  barge.destinationNormalizedX = 0.18;
  barge.weight = 225;
  player.x = gameState.viewportWidth * 0.18 - player.width * 0.5;
  player.y = gameState.viewportHeight * 0.76 - player.height;
  levelTwoBarges.forEach((targetBarge) => {
    targetBarge.normalizedX = targetBarge.startNormalizedX;
    targetBarge.velocityX = 0;
    targetBarge.progress = 0;
    targetBarge.completed = false;
  });
  levelTwoCapstans.forEach((capstan) => {
    capstan.active = false;
    capstan.rotation = 0;
    capstan.rotationSpeed = 0;
    capstan.targetRotationSpeed = 0;
    capstan.chainLength = 520;
    capstan.chainTension = 0.5;
  });
  gameState.levelName = "Hard Split-Lane";
  gameState.levelEnvironment = "complex";
}

function drawMainMenu(elapsedTime) {
  const width = gameState.viewportWidth;
  const height = gameState.viewportHeight;
  const pulse = 0.5 + Math.sin(elapsedTime * 2) * 0.2;

  context.save();
  const background = context.createRadialGradient(
    width * 0.5,
    height * 0.42,
    20,
    width * 0.5,
    height * 0.42,
    width * 0.65
  );
  background.addColorStop(0, `rgba(255, 173, 67, ${0.12 + pulse * 0.04})`);
  background.addColorStop(0.5, "#17151b");
  background.addColorStop(1, "#09080d");
  context.fillStyle = background;
  context.fillRect(0, 0, width, height);

  context.strokeStyle = "rgba(121, 213, 208, 0.12)";
  context.lineWidth = 1;
  for (let x = 0; x < width; x += 64) {
    context.beginPath();
    context.moveTo((x + elapsedTime * 8) % (width + 64), 0);
    context.lineTo((x - elapsedTime * 4) % (width + 64), height);
    context.stroke();
  }

  context.textAlign = "center";
  context.fillStyle = "#dcd5c6";
  context.font = `${Math.max(34, width * 0.055)}px Georgia`;
  context.fillText("TUNGSTEN-GLOW", width * 0.5, height * 0.18);
  context.fillStyle = "#ffad43";
  context.font = `${Math.max(42, width * 0.068)}px Georgia`;
  context.fillText("CAPSTAN", width * 0.5, height * 0.26);

  const levelY = height * 0.39;
  const cardWidth = Math.min(260, width * 0.23);
  const gap = 24;
  const leftX = width * 0.5 - cardWidth - gap * 0.5;
  const rightX = width * 0.5 + gap * 0.5;

  [
    { level: 1, x: leftX, name: "LEVEL 1", difficulty: "GUIDED // MILD" },
    { level: 2, x: rightX, name: "LEVEL 2", difficulty: "HARD // SPLIT-LANE" }
  ].forEach((option) => {
    const selected = gameState.selectedLevel === option.level;
    context.fillStyle = selected ? "rgba(255, 173, 67, 0.16)" : "rgba(36, 35, 42, 0.94)";
    context.fillRect(option.x, levelY, cardWidth, 92);
    context.strokeStyle = selected ? "#ffad43" : "#77727a";
    context.lineWidth = selected ? 3 : 1;
    context.strokeRect(option.x, levelY, cardWidth, 92);
    context.fillStyle = selected ? "#ffd38a" : "#dcd5c6";
    context.font = "18px monospace";
    context.fillText(option.name, option.x + cardWidth * 0.5, levelY + 35);
    context.fillStyle = selected ? "#79d5d0" : "#aaa5a0";
    context.font = "11px monospace";
    context.fillText(option.difficulty, option.x + cardWidth * 0.5, levelY + 62);
  });

  const playY = height * 0.59;
  context.fillStyle = "#79d5d0";
  context.fillRect(width * 0.5 - 104, playY, 208, 48);
  context.fillStyle = "#09080d";
  context.font = "16px monospace";
  context.fillText("PLAY LEVEL " + gameState.selectedLevel, width * 0.5, playY + 31);

  const instructionsY = height * 0.69;
  context.strokeStyle = "#aaa5a0";
  context.strokeRect(width * 0.5 - 104, instructionsY, 208, 38);
  context.fillStyle = "#dcd5c6";
  context.font = "12px monospace";
  context.fillText("INSTRUCTIONS", width * 0.5, instructionsY + 24);

  if (gameState.instructionsOpen) {
    context.fillStyle = "rgba(9, 8, 13, 0.96)";
    context.fillRect(width * 0.5 - 260, height * 0.25, 520, height * 0.58);
    context.strokeStyle = "#79d5d0";
    context.strokeRect(width * 0.5 - 260, height * 0.25, 520, height * 0.58);
    context.fillStyle = "#ffad43";
    context.font = "18px monospace";
    context.fillText("OPERATOR GUIDE", width * 0.5, height * 0.31);
    context.fillStyle = "#dcd5c6";
    context.font = "12px monospace";
    const instructions = [
      "A/D or Arrow Keys: Move",
      "Space: Jump",
      "Approach a capstan and press E to engage",
      "Press E while engaged to ratchet the chain",
      "Escape: release a capstan",
      "Avoid active barriers and overheating anodes",
      "Press I or Esc to close instructions"
    ];
    instructions.forEach((line, index) => {
      context.fillText(line, width * 0.5, height * 0.38 + index * 44);
    });
  }
  context.restore();
}

window.addEventListener("resize", resizeCanvas);

canvas.addEventListener("click", (event) => {
  if (gameState.mode === "paused" || gameState.mode === "defeat") {
    const bounds = canvas.getBoundingClientRect();
    const x = (event.clientX - bounds.left) * gameState.viewportWidth / bounds.width;
    const y = (event.clientY - bounds.top) * gameState.viewportHeight / bounds.height;
    const width = gameState.viewportWidth;
    const height = gameState.viewportHeight;
    const panelWidth = Math.min(520, width * 0.78);
    const panelX = width * 0.5 - panelWidth * 0.5;
    const panelY = height * 0.5 - 122;
    if (x >= panelX + 54 && x <= panelX + panelWidth - 54) {
      if (y >= panelY + 128 && y <= panelY + 166) {
        if (gameState.mode === "paused") {
          gameState.mode = "playing";
          gameState.lastFrameTime = 0;
        } else {
          resetCurrentLevel();
        }
        return;
      }
      if (y >= panelY + 176 && y <= panelY + 214) {
        if (gameState.mode === "paused") {
          resetCurrentLevel();
        } else {
          returnToMenu();
        }
        return;
      }
    }
  }
  if (gameState.menuOpen) {
    const bounds = canvas.getBoundingClientRect();
    const x = (event.clientX - bounds.left) * gameState.viewportWidth / bounds.width;
    const y = (event.clientY - bounds.top) * gameState.viewportHeight / bounds.height;
    const width = gameState.viewportWidth;
    const height = gameState.viewportHeight;
    const cardWidth = Math.min(260, width * 0.23);
    const gap = 24;
    const levelY = height * 0.39;
    const leftX = width * 0.5 - cardWidth - gap * 0.5;
    const rightX = width * 0.5 + gap * 0.5;

    if (gameState.instructionsOpen) {
      if (x < width * 0.5 - 260 || x > width * 0.5 + 260 ||
          y < height * 0.25 || y > height * 0.83) {
        gameState.instructionsOpen = false;
      }
      return;
    }

    if (x >= leftX && x <= leftX + cardWidth && y >= levelY && y <= levelY + 92) {
      gameState.selectedLevel = 1;
    } else if (x >= rightX && x <= rightX + cardWidth && y >= levelY && y <= levelY + 92) {
      gameState.selectedLevel = 2;
    } else if (x >= width * 0.5 - 104 && x <= width * 0.5 + 104 &&
               y >= height * 0.59 && y <= height * 0.59 + 48) {
      startSelectedLevel(gameState.selectedLevel);
    } else if (x >= width * 0.5 - 104 && x <= width * 0.5 + 104 &&
               y >= height * 0.69 && y <= height * 0.69 + 38) {
      gameState.instructionsOpen = true;
    }
    return;
  }

  if (!gameState.completed) {
    return;
  }

  const bounds = canvas.getBoundingClientRect();
  const scaleX = gameState.viewportWidth / bounds.width;
  const scaleY = gameState.viewportHeight / bounds.height;
  const x = (event.clientX - bounds.left) * scaleX;
  const y = (event.clientY - bounds.top) * scaleY;
  const panelWidth = Math.min(520, gameState.viewportWidth * 0.78);
  const panelHeight = barrierPhaseSystem.level === 2 ? 320 : 280;
  const panelX = gameState.viewportWidth * 0.5 - panelWidth * 0.5;
  const panelY = gameState.viewportHeight * 0.5 - panelHeight * 0.5;

  if (barrierPhaseSystem.level === 2) {
    if (
      x >= panelX + 54 &&
      x <= panelX + panelWidth - 54 &&
      y >= panelY + 176 &&
      y <= panelY + 216
    ) {
      configureLevelTwo();
      levelTwoBarges.forEach((targetBarge) => {
        targetBarge.normalizedX = targetBarge.startNormalizedX;
        targetBarge.velocityX = 0;
        targetBarge.progress = 0;
        targetBarge.completed = false;
      });
      gameState.completed = false;
      gameState.mode = "playing";
      gameState.lastFrameTime = 0;
    } else if (
      x >= panelX + 54 &&
      x <= panelX + panelWidth - 54 &&
      y >= panelY + 230 &&
      y <= panelY + 270
    ) {
      setBarrierLevel(1);
      laboratoryCurrent.levelPreset = "calm";
      gameState.completed = false;
      initializePlayer();
      gameState.mode = "playing";
      gameState.lastFrameTime = 0;
    }
    return;
  }

  if (
    x >= panelX + 44 &&
    x <= panelX + panelWidth - 44 &&
    y >= panelY + 150 &&
    y <= panelY + 192
  ) {
    configureLevelTwo();
    gameState.completed = false;
    gameState.mode = "playing";
    gameState.lastFrameTime = 0;
  } else if (
    x >= panelX + 44 &&
    x <= panelX + panelWidth - 44 &&
    y >= panelY + 204 &&
    y <= panelY + 246
  ) {
    barge.normalizedX = barge.startNormalizedX;
    barge.velocityX = 0;
    barge.progress = 0;
    tungstenCapstan.chainLength = 520;
    tungstenCapstan.active = false;
    initializePlayer();
    setBarrierLevel(1);
    gameState.completed = false;
    gameState.mode = "playing";
    gameState.lastFrameTime = 0;
  }
});

window.addEventListener("keydown", (event) => {
  const key = event.code === "Space" ? "space" : event.key.toLowerCase();
  if (
    key === "escape" &&
    !gameState.menuOpen &&
    (tungstenCapstan.active || levelTwoCapstans.some((capstan) => capstan.active))
  ) {
    event.preventDefault();
    tungstenCapstan.active = false;
    levelTwoCapstans.forEach((capstan) => {
      capstan.active = false;
    });
    player.state = "idle";
    gameState.mode = "paused";
    return;
  }
  if (!gameState.menuOpen && (key === "escape" || key === "p")) {
    event.preventDefault();
    if (gameState.mode === "playing") {
      gameState.mode = "paused";
    } else if (gameState.mode === "paused") {
      gameState.mode = "playing";
      gameState.lastFrameTime = 0;
    }
    return;
  }
  if (gameState.menuOpen) {
    if (key === "arrowleft" || key === "arrowright") {
      event.preventDefault();
      gameState.selectedLevel = gameState.selectedLevel === 1 ? 2 : 1;
      return;
    }
    if (key === "enter" || key === "space") {
      event.preventDefault();
      if (gameState.instructionsOpen) {
        gameState.instructionsOpen = false;
      } else {
        startSelectedLevel(gameState.selectedLevel);
      }
      return;
    }
    if (key === "i") {
      event.preventDefault();
      gameState.instructionsOpen = !gameState.instructionsOpen;
      return;
    }
    if (key === "escape" && gameState.instructionsOpen) {
      gameState.instructionsOpen = false;
      return;
    }
  }
  if (key === "x" && !event.repeat) {
    const step = getTutorialStep();
    if (step) {
      dismissTutorialStep(step.id);
    }
  }
  if (["arrowleft", "arrowright", "a", "d", "space"].includes(key)) {
    event.preventDefault();
    if (key === "space" && !event.repeat) {
      jumpRequested = true;
    }
    pressedKeys.add(key);
  }
  if (key === "e" && !event.repeat) {
    if (barrierPhaseSystem.level === 2) {
      const nearbyCapstan = levelTwoCapstans.find((capstan) => capstan.inRange);
      if (nearbyCapstan) {
        nearbyCapstan.active = true;
        nearbyCapstan.targetRotationSpeed = nearbyCapstan.ratchetStep;
      }
    } else if (tungstenCapstan.active) {
      ratchetRequested = true;
    } else {
      capstanActivateRequested = true;
    }
  }
  if (key === "escape" && tungstenCapstan.active && !event.repeat) {
    tungstenCapstan.active = false;
    player.state = "idle";
  }
  if (key === "escape" && barrierPhaseSystem.level === 2 && !event.repeat) {
    levelTwoCapstans.forEach((capstan) => {
      capstan.active = false;
    });
  }
});

window.addEventListener("keyup", (event) => {
  const key = event.code === "Space" ? "space" : event.key.toLowerCase();
  pressedKeys.delete(key);
});

window.addEventListener("blur", () => {
  pressedKeys.clear();
});

if (document.readyState === "loading") {
  window.addEventListener("DOMContentLoaded", initializeGame, { once: true });
} else {
  initializeGame();
}
