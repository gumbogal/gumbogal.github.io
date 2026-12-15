import "./style.css";
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { BokehPass } from "three/addons/postprocessing/BokehPass.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { SoftBodyBubble } from "./bubbles/SoftBodyBubble";
import { config } from "./config";
import { ProjectBubbleManager } from "./Projects/ProjectBubbleManager";
import { projects } from "./Projects/projectData";
import type { Project } from "./Projects/Project";
import { marked } from "marked";
import DOMPurify from "dompurify";

// Choose favicon based on local or remote version of site. For dev purposes.
const favicon = document.querySelector<HTMLLinkElement>("#favicon");

if (favicon && import.meta.env.DEV) {
  favicon.href = `${import.meta.env.BASE_URL}favicon-dev.svg`;
}

// Project detail panel elements.
const projectPanel = document.querySelector<HTMLDivElement>("#project-panel")!;

const projectPanelTitle = document.querySelector<HTMLHeadingElement>(
  "#project-panel-title",
)!;

const projectPanelContent = document.querySelector<HTMLDivElement>(
  "#project-panel-content",
)!;

const projectPanelClose = document.querySelector<HTMLButtonElement>(
  "#project-panel-close",
)!;

const cvLink = document.querySelector<HTMLAnchorElement>(
  '#site-header a[href="/cv"]',
);

// Fetch and display a project's GitHub README.
async function loadProjectReadme(
  project: Project,
  readmeContainer: HTMLDivElement,
): Promise<void> {
  if (!project.githubRepo) {
    readmeContainer.textContent = "No GitHub repository configured.";
    return;
  }

  readmeContainer.textContent = "Loading README...";

  try {
    const response = await fetch(
      `https://api.github.com/repos/${project.githubRepo}/readme`,
      {
        headers: {
          Accept: "application/vnd.github.raw+json",
        },
      },
    );

    if (!response.ok) {
      throw new Error(`GitHub returned ${response.status}`);
    }

    const markdown = await response.text();
    const html = await marked.parse(markdown);

    // Convert the rendered HTML into a document we can manipulate.
    const document = new DOMParser().parseFromString(html, "text/html");

    // Find the first level-one heading.
    const heading = document.querySelector("h1");

    if (heading) {
      // Use the heading as the project panel title.
      projectPanelTitle.textContent = heading.textContent ?? "";

      // Remove it from the README so it isn't displayed twice.
      heading.remove();
    } else {
      projectPanelTitle.textContent = project.title;
    }

    // Render the remaining README content.
    readmeContainer.innerHTML = DOMPurify.sanitize(document.body.innerHTML);
  } catch (error) {
    console.error("Failed to load project README:", error);
    readmeContainer.textContent =
      "Sorry, the project README couldn't be loaded.";
  }
}

function openCvPanel(): void {
  projectPanelContent.replaceChildren();

  projectPanelTitle.textContent = "Curriculum Vitae";
  projectPanelTitle.classList.add("active");
  projectPanelClose.classList.add("active");

  const cvContainer = document.createElement("div");
  cvContainer.classList.add("project-readme", "cv-content");
  projectPanelContent.appendChild(cvContainer);

  void loadCv(cvContainer);

  projectPanel.classList.add("active");
  projectPanel.setAttribute("aria-hidden", "false");
}

async function loadCv(container: HTMLDivElement): Promise<void> {
  container.textContent = "Loading CV...";

  try {
    const response = await fetch("/cv.md");

    if (!response.ok) throw new Error(`CV returned ${response.status}`);

    const markdown = await response.text();
    const html = await marked.parse(markdown);

    container.innerHTML = DOMPurify.sanitize(html);
  } catch (error) {
    console.error("Failed to load CV:", error);
    container.textContent = "Sorry, the CV couldn't be loaded. I SUCK.";
  }
}

// Display the selected project's information.
function openProjectPanel(project: Project): void {
  projectPanelContent.replaceChildren();

  projectPanelTitle.classList.add("active");

  if (project.url) {
    const link = document.createElement("a");
    link.href = project.url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = "View project";

    projectPanelContent.appendChild(link);
  }

  const readmeContainer = document.createElement("div");
  readmeContainer.classList.add("project-readme");
  projectPanelContent.appendChild(readmeContainer);

  void loadProjectReadme(project, readmeContainer);

  projectPanel.classList.add("active");
  projectPanel.setAttribute("aria-hidden", "false");

  projectPanelClose.classList.add("active");
}

// Show the CV panel.
cvLink?.addEventListener("click", (event) => {
  event.preventDefault();
  openCvPanel();
});

// Hide the project detail panel.
function closeProjectPanel(): void {
  projectPanel.classList.remove("active");
  projectPanel.setAttribute("aria-hidden", "true");

  projectPanelTitle.classList.remove("active");
  projectPanelTitle.setAttribute("aria-hidden", "true");
  projectPanelClose.classList.remove("active");
}

// Close the panel when its close button is clicked.
projectPanelClose.addEventListener("click", closeProjectPanel);

/** Movement, depth, and temporary collision effects for one background bubble. */
interface BackgroundBubbleState {
  bubble: SoftBodyBubble;
  velocity: THREE.Vector2;
  drift: number;
  depthPhase: number;
  depthSpeed: number;
  depthProgress: number;
  depthDirection: 1 | -1;
  travelsInDepth: boolean;
}

/** Half-width and half-height of the visible world, measured from its center. */
interface ViewportBounds {
  x: number;
  y: number;
}

// Scene, camera, and post-processing.
const scene = new THREE.Scene();
scene.background = new THREE.Color(config.theme.background);

const ambientLight = new THREE.AmbientLight(0xffffff, 1.2);
scene.add(ambientLight);

const keyLight = new THREE.DirectionalLight(0xffffff, 3.0);
keyLight.position.set(-3, 5, 5);
scene.add(keyLight);

const fillLight = new THREE.DirectionalLight(0xffffff, 1.0);
fillLight.position.set(4, -2, 3);
scene.add(fillLight);

const camera = new THREE.PerspectiveCamera(
  75,
  window.innerWidth / window.innerHeight,
  0.1,
  1000,
);
camera.position.z = 5;

const renderer = new THREE.WebGLRenderer({ antialias: true });

// Close the panel when clicking the background.
renderer.domElement.addEventListener("click", () => {
  if (projectPanel.classList.contains("active")) {
    closeProjectPanel();
  }
});

renderer.setSize(window.innerWidth, window.innerHeight);
document.body.appendChild(renderer.domElement);

// Create a procedural studio environment for reflective materials.
const roomEnvironment = new RoomEnvironment();
const pmremGenerator = new THREE.PMREMGenerator(renderer);

scene.environment = pmremGenerator.fromScene(roomEnvironment).texture;
scene.environmentIntensity = 0.7;

roomEnvironment.dispose();
pmremGenerator.dispose();

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
composer.addPass(
  new BokehPass(scene, camera, {
    focus: 5,
    aperture: 0.0004,
    maxblur: 0.02,
  }),
);

const projectBubbleMaterial = new THREE.MeshPhysicalMaterial({
  color: 0xffffff,
  transparent: true,
  opacity: config.projectBubbles.material.fillOpacity,
  roughness: 0.12,
  metalness: 0,
  clearcoat: 1.0,
  clearcoatRoughness: 0.08,
  transmission: 0.35,
  thickness: 0.5,
  side: THREE.DoubleSide,
});

const projectBubbleManager = new ProjectBubbleManager(
  scene,
  projectBubbleMaterial,
);

// Keep the existing projectBubbles reference being used by the physics functions.
const projectBubbles = projectBubbleManager.bubbles;

// Create a bubble for every project.
projects.forEach((project) => {
  projectBubbleManager.addProject(project, getViewportBounds());
});

// Detect clicks on project bubbles.
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();

const bubbleIndexByMesh = new Map<THREE.Object3D, number>();

// Keep track of which project each bubble mesh belongs to.
projectBubbles.forEach((bubble, index) => {
  bubble.mesh.traverse((object) => {
    if (object instanceof THREE.Mesh) {
      bubbleIndexByMesh.set(object, index);
    }
  });
});

// Open the selected project's detail panel.
renderer.domElement.addEventListener("click", (event) => {
  const rect = renderer.domElement.getBoundingClientRect();

  pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

  raycaster.setFromCamera(pointer, camera);

  const intersections = raycaster.intersectObjects([
    ...bubbleIndexByMesh.keys(),
  ]);

  if (intersections.length === 0) return;

  const projectIndex = bubbleIndexByMesh.get(intersections[0].object);

  if (projectIndex === undefined) return;

  openProjectPanel(projects[projectIndex]);
});

const backgroundBubbleStates: BackgroundBubbleState[] = [];

// Fade background bubbles as they approach the foreground layer.
const fadeStartZ = -2;
const fadeEndZ = 0;

// Convert a bubble's depth into the visible width and height at that distance.
function getViewportBounds(z = 0): ViewportBounds {
  const distance = camera.position.z - z;
  const vertical =
    2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * distance;
  const horizontal = vertical * camera.aspect;

  return { x: horizontal / 2, y: vertical / 2 };
}

// Place a new background bubble within the visible area at a random depth.
function placeBackgroundBubble(mesh: THREE.Group): void {
  const { depthMin, depthMax, initialPadding } =
    config.backgroundBubbles.appearance;

  mesh.position.z = depthMin + Math.random() * (depthMax - depthMin);

  const bounds = getViewportBounds(mesh.position.z);
  const paddingX = bounds.x * initialPadding;
  const paddingY = bounds.y * initialPadding;

  mesh.position.x = (Math.random() * 2 - 1) * (bounds.x - paddingX);
  mesh.position.y = (Math.random() * 2 - 1) * (bounds.y - paddingY);
}

// Respawn a bubble just outside a random edge and point it back into view.
function spawnBackgroundBubble(bubble: SoftBodyBubble): THREE.Vector2 {
  const { spawnPadding } = config.backgroundBubbles.appearance;

  const bounds = getViewportBounds(bubble.mesh.position.z);
  const edge = Math.floor(Math.random() * 4);
  const x = (Math.random() * 2 - 1) * bounds.x;
  const y = (Math.random() * 2 - 1) * bounds.y;

  if (edge === 0) {
    bubble.mesh.position.set(
      -bounds.x - spawnPadding,
      y,
      bubble.mesh.position.z,
    );
    return new THREE.Vector2(1, (Math.random() - 0.5) * 0.8).normalize();
  }

  if (edge === 1) {
    bubble.mesh.position.set(
      bounds.x + spawnPadding,
      y,
      bubble.mesh.position.z,
    );
    return new THREE.Vector2(-1, (Math.random() - 0.5) * 0.8).normalize();
  }

  if (edge === 2) {
    bubble.mesh.position.set(
      x,
      -bounds.y - spawnPadding,
      bubble.mesh.position.z,
    );
    return new THREE.Vector2((Math.random() - 0.5) * 0.8, 1).normalize();
  }

  bubble.mesh.position.set(x, bounds.y + spawnPadding, bubble.mesh.position.z);
  return new THREE.Vector2((Math.random() - 0.5) * 0.8, -1).normalize();
}

// Build the background bubbles once; each frame only updates their positions.
for (let index = 0; index < config.backgroundBubbles.count; index++) {
  const { sizeMin, sizeMax, depthTravelChance, meshDetail } =
    config.backgroundBubbles.appearance;

  const {
    driftMin,
    driftMax,
    speedMin,
    speedMax,
    depthSpeedMin,
    depthSpeedMax,
  } = config.backgroundBubbles.movement;

  const drift = driftMin + Math.random() * (driftMax - driftMin);

  const direction = new THREE.Vector2(
    (Math.random() - 0.5) * 2,
    (Math.random() - 0.5) * 2,
  ).normalize();

  const speed = speedMin + Math.random() * (speedMax - speedMin);

  const bubble = new SoftBodyBubble(projectBubbleMaterial, {
    visualOnly: true,
    externalMovement: true,
    opacity: config.backgroundBubbles.material.fillOpacity,
    meshDetail,
    sizeMin,
    sizeMax,
    color: config.backgroundBubbles.colors.fill,
    speedMin,
    speedMax,
  });

  const travelsInDepth = Math.random() < depthTravelChance;

  if (travelsInDepth) {
    const depthMin = config.backgroundBubbles.appearance.depthPathMin;
    const depthMax = Math.min(
      config.backgroundBubbles.appearance.depthPathMax,
      0,
    );

    const depthProgress = Math.random();

    bubble.mesh.position.z = depthMin + depthProgress * (depthMax - depthMin);

    const bounds = getViewportBounds(bubble.mesh.position.z);
    const padding = 0.15;

    bubble.mesh.position.x = (Math.random() * 2 - 1) * bounds.x * (1 - padding);
    bubble.mesh.position.y = (Math.random() * 2 - 1) * bounds.y * (1 - padding);
  } else {
    placeBackgroundBubble(bubble.mesh);
  }

  scene.add(bubble.mesh);

  backgroundBubbleStates.push({
    bubble,
    velocity: direction.multiplyScalar(speed),
    drift,
    depthPhase: Math.random() * Math.PI * 2,
    depthSpeed: depthSpeedMin + Math.random() * (depthSpeedMax - depthSpeedMin),
    depthProgress: travelsInDepth
      ? (bubble.mesh.position.z -
          config.backgroundBubbles.appearance.depthPathMin) /
        (Math.min(config.backgroundBubbles.appearance.depthPathMax, 0) -
          config.backgroundBubbles.appearance.depthPathMin)
      : Math.random(),
    depthDirection: Math.random() < 0.5 ? 1 : -1,
    travelsInDepth,
  });
}

// Advance foreground bubbles.
function updateProjectBubbles(deltaTime: number, time: number): void {
  const frameScale = Math.min(deltaTime, 0.05) * 60;

  for (let i = 0; i < projectBubbles.length; i++) {
    const bubble = projectBubbles[i];
    const homePosition = projectBubbleManager.getHomePosition(i);

    // Find the direction from the bubble towards its home position.
    const homeDirection = homePosition.clone().sub(bubble.mesh.position);

    // Gently accelerate the bubble towards home.
    bubble.velocity.addScaledVector(homeDirection, 0.0008 * frameScale);

    // Apply a little extra damping to discourage excessive drifting.
    bubble.velocity.multiplyScalar(0.995);

    // Run the existing movement and physics.
    bubble.update(deltaTime, time);
  }
}

// Gently damp bubbles as they approach the viewport boundaries.
function guideProjectBubblesAwayFromEdges(
  bounds: ViewportBounds,
  deltaTime: number,
): void {
  const influenceDistance = 0.8;
  const dampingStrength = 2.0;

  // Bubbles slow down gently near an edge instead of bouncing off it sharply.
  const influence = (distance: number): number => {
    const proximity = THREE.MathUtils.clamp(
      1 - distance / influenceDistance,
      0,
      1,
    );

    return proximity * proximity;
  };

  for (const bubble of projectBubbles) {
    const position = bubble.mesh.position;

    const safetyMargin = 0.5;

    const rightExtent =
      bubble.getSurfaceExtent(new THREE.Vector3(1, 0, 0)) + safetyMargin;
    const leftExtent =
      bubble.getSurfaceExtent(new THREE.Vector3(-1, 0, 0)) + safetyMargin;
    const topExtent =
      bubble.getSurfaceExtent(new THREE.Vector3(0, 1, 0)) + safetyMargin;
    const bottomExtent =
      bubble.getSurfaceExtent(new THREE.Vector3(0, -1)) + safetyMargin;

    const rightDistance = bounds.x - (position.x + rightExtent);
    const leftDistance = bounds.x + (position.x - leftExtent);
    const topDistance = bounds.y - (position.y + topExtent);
    const bottomDistance = bounds.y + (position.y - bottomExtent);

    const damping = Math.exp(-dampingStrength * deltaTime);

    if (bubble.velocity.x > 0) {
      bubble.velocity.x *= Math.pow(damping, influence(rightDistance));
    }

    if (bubble.velocity.x < 0) {
      bubble.velocity.x *= Math.pow(damping, influence(leftDistance));
    }

    if (bubble.velocity.y > 0) {
      bubble.velocity.y *= Math.pow(damping, influence(topDistance));
    }

    if (bubble.velocity.y < 0) {
      bubble.velocity.y *= Math.pow(damping, influence(bottomDistance));
    }
  }
}

// Deform overlapping foreground bubbles and exchange velocity along the
// collision direction when they are moving toward one another.
function resolveProjectBubbleCollisions(): void {
  const restitution = 0.05;

  for (let firstIndex = 0; firstIndex < projectBubbles.length; firstIndex++) {
    for (
      let secondIndex = firstIndex + 1;
      secondIndex < projectBubbles.length;
      secondIndex++
    ) {
      const first = projectBubbles[firstIndex];
      const second = projectBubbles[secondIndex];

      const direction = new THREE.Vector3().subVectors(
        second.mesh.position,
        first.mesh.position,
      );

      const distance = direction.length();

      if (distance < 0.0001) {
        direction.set(1, 0, 0);
      } else {
        direction.divideScalar(distance);
      }

      const firstExtent = first.getSurfaceExtent(direction);
      const secondExtent = second.getSurfaceExtent(direction.clone().negate());

      // Use each bubble's current shape, not just its original round radius.
      const minimumDistance = firstExtent + secondExtent;

      if (distance >= minimumDistance) {
        continue;
      }

      const overlap = minimumDistance - distance;
      const contactDirection = new THREE.Vector2(direction.x, direction.y);

      // Dent the two facing patches, then make a small positional correction.
      first.applyContactDeformation(contactDirection, overlap);
      second.applyContactDeformation(
        contactDirection.clone().negate(),
        overlap,
      );

      const separation = overlap * 0.1;

      first.mesh.position.addScaledVector(direction, -separation / 2);
      second.mesh.position.addScaledVector(direction, separation / 2);

      const relativeVelocity = second.velocity.clone().sub(first.velocity);
      const speedAlongCollision = relativeVelocity.dot(direction);

      if (speedAlongCollision < 0) {
        // Only exchange motion while the bubbles are moving into each other.
        const impulseStrength = (-(1 + restitution) * speedAlongCollision) / 2;
        const impulse = direction.clone().multiplyScalar(impulseStrength);
        const impactStrength = THREE.MathUtils.clamp(
          Math.abs(speedAlongCollision) * 12,
          0.025,
          0.12,
        );

        first.velocity.sub(impulse);
        second.velocity.add(impulse);

        first.applyImpact(contactDirection, impactStrength);
        second.applyImpact(contactDirection.clone().negate(), impactStrength);
      }
    }
  }
}

// Keep foreground bubbles inside the viewport without repeatedly reversing
// bubbles that are already travelling away from a boundary.
function constrainProjectBubblesToViewport(bounds: ViewportBounds): void {
  for (const bubble of projectBubbles) {
    const rightExtent = bubble.getSurfaceExtent(new THREE.Vector3(1, 0, 0));
    const leftExtent = bubble.getSurfaceExtent(new THREE.Vector3(-1, 0, 0));
    const topExtent = bubble.getSurfaceExtent(new THREE.Vector3(0, 1, 0));
    const bottomExtent = bubble.getSurfaceExtent(new THREE.Vector3(0, -1));

    const position = bubble.mesh.position;

    // Keep the entire bubble inside the horizontal boundaries.
    const maxX = bounds.x - rightExtent;
    const minX = -bounds.x + leftExtent;

    position.x = THREE.MathUtils.clamp(position.x, minX, maxX);

    // Remove velocity that would push the bubble outside.
    if (position.x >= maxX && bubble.velocity.x > 0) {
      bubble.velocity.x = 0;
    }

    if (position.x <= minX && bubble.velocity.x < 0) {
      bubble.velocity.x = 0;
    }

    // Keep the entire bubble inside the vertical boundaries.
    const maxY = bounds.y - topExtent;
    const minY = -bounds.y + bottomExtent;

    position.y = THREE.MathUtils.clamp(position.y, minY, maxY);

    if (position.y >= maxY && bubble.velocity.y > 0) {
      bubble.velocity.y = 0;
    }

    if (position.y <= minY && bubble.velocity.y < 0) {
      bubble.velocity.y = 0;
    }
  }
}

// Move, pulse, and stretch background bubbles, then respawn those that leave
// the viewport. The depth path is sampled from each bubble's stored state.
function updateBackgroundBubbles(time: number, deltaTime: number): void {
  const appearance = config.backgroundBubbles.appearance;
  const movement = config.backgroundBubbles.movement;
  const depthMin = appearance.depthPathMin;
  const depthMax = Math.min(appearance.depthPathMax, 0);
  const depthRange = depthMax - depthMin;

  for (let index = 0; index < backgroundBubbleStates.length; index++) {
    const state = backgroundBubbleStates[index];
    const { bubble, velocity } = state;
    const mesh = bubble.mesh;

    if (state.travelsInDepth) {
      state.depthProgress +=
        (state.depthDirection * state.depthSpeed * deltaTime) / depthRange;

      if (state.depthProgress >= 1) {
        state.depthProgress = 1;
        state.depthDirection = -1;
      }

      if (state.depthProgress <= 0) {
        state.depthProgress = 0;
        state.depthDirection = 1;
      }

      mesh.position.z = depthMin + state.depthProgress * depthRange;
    }

    const driftOffset =
      Math.sin(time * movement.driftFrequency + index) * state.drift;

    const frameScale = deltaTime * 60;

    mesh.position.x += (velocity.x + driftOffset) * frameScale;

    mesh.position.y +=
      (velocity.y +
        Math.cos(time * movement.driftFrequency + index) * state.drift) *
      frameScale;

    mesh.rotation.z = Math.atan2(velocity.y, velocity.x);

    // Fade distant bubbles.
    const opacityMultiplier =
      1 - THREE.MathUtils.smoothstep(mesh.position.z, fadeStartZ, fadeEndZ);

    bubble.setOpacity(
      config.backgroundBubbles.material.fillOpacity * opacityMultiplier,
    );

    const bounds = getViewportBounds(mesh.position.z);
    const margin = Math.max(mesh.scale.x, appearance.spawnPadding);

    const hasLeftViewport =
      mesh.position.x > bounds.x + margin ||
      mesh.position.x < -bounds.x - margin ||
      mesh.position.y > bounds.y + margin ||
      mesh.position.y < -bounds.y - margin;

    if (hasLeftViewport) {
      const previousZ = mesh.position.z;
      const direction = spawnBackgroundBubble(bubble);

      if (!state.travelsInDepth) {
        mesh.position.z = previousZ;
      }

      const respawnSpeed =
        movement.speedMin +
        Math.random() * (movement.speedMax - movement.speedMin);

      velocity.copy(direction).multiplyScalar(respawnSpeed);
    }

    // Update the bubble's visual animation and surface deformation.
    bubble.update(deltaTime, time);
  }
}

let previousFrameTime = 0;

// Run the simulation and render one frame, then schedule the next frame.
function animate(timestamp: number = performance.now()): void {
  const bounds = getViewportBounds();

  const deltaTime =
    previousFrameTime === 0
      ? 0
      : Math.min((timestamp - previousFrameTime) / 1000, 0.05);

  previousFrameTime = timestamp;

  // Update in order: drift, collide, then keep the foreground inside the view.
  guideProjectBubblesAwayFromEdges(bounds, deltaTime);
  updateProjectBubbles(deltaTime, timestamp / 1200);
  resolveProjectBubbleCollisions();
  constrainProjectBubblesToViewport(bounds);

  updateBackgroundBubbles(timestamp / 1000, deltaTime);

  composer.render();
  requestAnimationFrame(animate);
}

// Keep the camera projection and renderer dimensions in sync with the window.
window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();

  renderer.setSize(window.innerWidth, window.innerHeight);
  composer.setSize(window.innerWidth, window.innerHeight);
});

animate();
