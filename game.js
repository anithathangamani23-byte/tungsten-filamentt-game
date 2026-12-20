"use strict";

const canvas = document.getElementById("gameCanvas");
const context = canvas.getContext("2d");
const loadingScreen = document.getElementById("loadingScreen");
const loadingProgress = document.getElementById("loadingProgress");

function resizeCanvas() {
  const bounds = canvas.getBoundingClientRect();
  const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
  const width = Math.max(1, Math.round(bounds.width * pixelRatio));
  const height = Math.max(1, Math.round(bounds.height * pixelRatio));

  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }

  drawLaboratory();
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

function drawVacuumTube(x, y, scale) {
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
  context.shadowBlur = 18;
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

function drawLaboratory() {
  if (!context) {
    return;
  }

  const width = canvas.width;
  const height = canvas.height;
  const background = context.createRadialGradient(
    width * 0.5,
    height * 0.4,
    0,
    width * 0.5,
    height * 0.4,
    width * 0.72
  );
  background.addColorStop(0, "#28232a");
  background.addColorStop(0.55, "#15131a");
  background.addColorStop(1, "#09080d");

  context.fillStyle = background;
  context.fillRect(0, 0, width, height);
  drawGrid(width, height);

  const tubeScale = Math.min(width / 1280, height / 720);
  const tubeY = height * 0.44;
  drawVacuumTube(width * 0.18, tubeY, tubeScale * 1.05);
  drawVacuumTube(width * 0.82, tubeY, tubeScale * 1.05);

  context.save();
  context.fillStyle = "rgba(255, 173, 67, 0.12)";
  context.font = `${Math.max(12, width * 0.018)}px monospace`;
  context.textAlign = "center";
  context.fillText("ANNEX 07 // FILAMENT ARRAY", width * 0.5, height * 0.2);
  context.restore();

  drawPanel(width, height);
}

function runLoadingSequence() {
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

function initializeGame() {
  resizeCanvas();
  runLoadingSequence();
}

window.addEventListener("resize", resizeCanvas);
window.addEventListener("DOMContentLoaded", initializeGame);
