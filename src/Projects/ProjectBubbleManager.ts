import * as THREE from "three";
import { SoftBodyBubble } from "../bubbles/SoftBodyBubble";
import type { Project } from "./Project";

export class ProjectBubbleManager {
  readonly bubbles: SoftBodyBubble[] = [];

  private scene: THREE.Scene;
  private material: THREE.MeshPhysicalMaterial;

  private homePositions: THREE.Vector3[] = [
    new THREE.Vector3(-3.5, 1.8, 0),
    new THREE.Vector3(0, 2.0, 0),
    new THREE.Vector3(3.5, 2.2, 0),
    new THREE.Vector3(-2.0, -2.2, 0),
    new THREE.Vector3(2.0, -2.2, 0),
  ];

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

    let homePosition: THREE.Vector3;

    // Use the original positions for the first five bubbles.
    if (index < 5) {
      homePosition = this.homePositions[index].clone();
    } else {
      homePosition = this.findAvailablePosition(bubble.collisionRadius, bounds);

      this.homePositions.push(homePosition);
    }

    // Override the bubble's random starting position.
    bubble.mesh.position.copy(homePosition);
    bubble.velocity.set(0, 0, 0);

    this.bubbles.push(bubble);
    this.scene.add(bubble.mesh);

    return bubble;
  }

  private findAvailablePosition(
    radius: number,
    bounds: { x: number; y: number },
  ): THREE.Vector3 {
    const gap = 0.5;
    const searchStep = 0.5;

    const topRow = this.bubbles.filter((bubble) => bubble.mesh.position.y >= 0);

    const bottomRow = this.bubbles.filter(
      (bubble) => bubble.mesh.position.y < 0,
    );

    // Choose whichever row has fewer bubbles.
    const useBottomRow = bottomRow.length < topRow.length;

    const margin = radius + gap;

    const minX = -bounds.x + margin;
    const maxX = bounds.x - margin;
    const minY = -bounds.y + margin;
    const maxY = bounds.y - margin;

    // Keep the search within the selected half of the screen.
    const rowMinY = useBottomRow ? minY : Math.max(0, minY);
    const rowMaxY = useBottomRow ? Math.min(0, maxY) : maxY;

    const candidates: THREE.Vector3[] = [];

    for (let y = rowMinY; y <= rowMaxY; y += searchStep) {
      for (let x = minX; x <= maxX; x += searchStep) {
        candidates.push(new THREE.Vector3(x, y, 0));
      }
    }

    // Prefer positions closest to the centre of the selected row.
    const targetY = useBottomRow
      ? (rowMinY + rowMaxY) / 2
      : (rowMinY + rowMaxY) / 2;

    candidates.sort((a, b) => {
      const distanceA = a.x * a.x + (a.y - targetY) ** 2;
      const distanceB = b.x * b.x + (b.y - targetY) ** 2;

      return distanceA - distanceB;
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

  getHomePosition(index: number): THREE.Vector3 {
    const position = this.homePositions[index];

    if (!position) {
      throw new Error(`No home position found for bubble ${index}`);
    }

    return position.clone();
  }
}
