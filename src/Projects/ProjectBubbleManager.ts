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

  addProject(project: Project): SoftBodyBubble {
    const index = this.bubbles.length;
    const homePosition = this.homePositions[index];

    if (!homePosition)
      throw new Error(`No home position available for ${project.title}`);

    const bubble = new SoftBodyBubble(this.material);

    // Spawn directly at its assigned home position.
    bubble.mesh.position.copy(homePosition);

    // Start without any inherited movement.
    bubble.velocity.set(0, 0, 0);

    this.bubbles.push(bubble);
    this.scene.add(bubble.mesh);

    return bubble;
  }

  getHomePosition(index: number): THREE.Vector3 {
    return this.homePositions[index].clone();
  }
}
