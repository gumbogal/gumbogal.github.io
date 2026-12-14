import * as THREE from "three";
import { SoftBodyBubble } from "../bubbles/SoftBodyBubble";
import type { Project } from "./Project";

export class ProjectBubbleManager {
  readonly bubbles: SoftBodyBubble[] = [];

  private scene: THREE.Scene;
  private material: THREE.MeshPhysicalMaterial;

  // Remember each bubble's original size so resizing is reversible.
  private preferredScales: number[] = [];

  private homePositions: THREE.Vector3[] = [];

  constructor(scene: THREE.Scene, material: THREE.MeshPhysicalMaterial) {
    this.scene = scene;
    this.material = material;
  }

  addProject(
    project: Project,
    bounds: { x: number; y: number },
  ): SoftBodyBubble {
    const bubble = new SoftBodyBubble(this.material);
    const index = this.bubbles.length;

    // Remember the bubble's original size.
    const preferredScale = bubble.collisionRadius / 0.95;

    // Resize all bubbles before searching for a new position.
    this.resizeBubbles(bounds, bubble, preferredScale);

    // Recalculate the preferred positions for every bubble.
    const spacing = bubble.collisionRadius * 2 + 0.5;

    this.homePositions = this.calculateHomePositions(index + 1, spacing);

    const homePosition = this.homePositions[index].clone();

    this.preferredScales.push(preferredScale);
    this.bubbles.push(bubble);

    // Place every bubble directly into its new layout position.
    this.bubbles.forEach((bubble, index) => {
      bubble.mesh.position.copy(this.homePositions[index]);
      bubble.velocity.set(0, 0, 0);
    });

    this.scene.add(bubble.mesh);

    return bubble;
  }

  private resizeBubbles(
    bounds: { x: number; y: number },
    newBubble: SoftBodyBubble,
    newBubblePreferredScale: number,
  ): void {
    const count = this.bubbles.length + 1;

    // Gradually reduce bubble size as the project count increases.
    const countScale = Math.sqrt(5 / count);

    // Reduce bubble size when the viewport is smaller.
    const viewportScale = Math.min(1, bounds.x / 5.5, bounds.y / 3.5);

    // Combine both scaling factors.
    const scaleFactor = Math.max(0.2, Math.min(countScale, viewportScale));

    // Resize existing bubbles.
    this.bubbles.forEach((bubble, index) => {
      bubble.setBaseScale(this.preferredScales[index] * scaleFactor);
    });

    // Apply the same scaling to the new bubble.
    newBubble.setBaseScale(newBubblePreferredScale * scaleFactor);
  }

  private findAvailablePosition(
    radius: number,
    bounds: { x: number; y: number },
  ): THREE.Vector3 {
    const gap = 0.5;
    const searchStep = 0.25;

    const topRow = this.bubbles.filter((bubble) => bubble.mesh.position.y >= 0);

    const bottomRow = this.bubbles.filter(
      (bubble) => bubble.mesh.position.y < 0,
    );

    // Prefer whichever row has fewer bubbles.
    const preferBottom = bottomRow.length < topRow.length;

    const margin = radius + gap;

    const minX = -bounds.x + margin;
    const maxX = bounds.x - margin;
    const minY = -bounds.y + margin;
    const maxY = bounds.y - margin;

    const candidates: THREE.Vector3[] = [];

    // Search the entire visible area.
    for (let y = minY; y <= maxY; y += searchStep) {
      for (let x = minX; x <= maxX; x += searchStep) {
        candidates.push(new THREE.Vector3(x, y, 0));
      }
    }

    // Try the preferred row first, then the other row.
    candidates.sort((a, b) => {
      const aPreferred = preferBottom ? a.y < 0 : a.y >= 0;
      const bPreferred = preferBottom ? b.y < 0 : b.y >= 0;

      if (aPreferred !== bPreferred) {
        return aPreferred ? -1 : 1;
      }

      return Math.abs(a.x) - Math.abs(b.x);
    });

    for (const candidate of candidates) {
      const overlaps = this.bubbles.some((existingBubble) => {
        const minimumDistance = radius + existingBubble.collisionRadius + gap;

        return (
          candidate.distanceTo(existingBubble.mesh.position) < minimumDistance
        );
      });

      if (!overlaps) {
        return candidate;
      }
    }

    throw new Error(
      "No available space for another project bubble. Increase the viewport or adjust the layout.",
    );
  }

  private calculateHomePositions(
    count: number,
    spacing: number,
  ): THREE.Vector3[] {
    const half = spacing / 2;

    const layouts: Record<number, THREE.Vector3[]> = {
      1: [new THREE.Vector3(0, 0, 0)],

      2: [new THREE.Vector3(-half, 0, 0), new THREE.Vector3(half, 0, 0)],

      3: [
        new THREE.Vector3(0, half, 0),
        new THREE.Vector3(-spacing, -half, 0),
        new THREE.Vector3(spacing, -half, 0),
      ],

      4: [
        new THREE.Vector3(-half, half, 0),
        new THREE.Vector3(half, half, 0),
        new THREE.Vector3(-half, -half, 0),
        new THREE.Vector3(half, -half, 0),
      ],

      5: [
        new THREE.Vector3(-spacing, half, 0),
        new THREE.Vector3(-half, -half, 0),
        new THREE.Vector3(0, half, 0),
        new THREE.Vector3(half, -half, 0),
        new THREE.Vector3(spacing, half, 0),
      ],
    };

    return layouts[count] ?? [];
  }

  getHomePosition(index: number): THREE.Vector3 {
    const position = this.homePositions[index];

    if (!position) {
      throw new Error(`No home position found for bubble ${index}`);
    }

    return position.clone();
  }
}
