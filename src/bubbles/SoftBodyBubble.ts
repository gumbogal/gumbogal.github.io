import * as THREE from "three";
import { config } from "../config";

import { createSurfaceMesh } from "../physics/single-bubble/SurfaceMesh";
import { createBubbleState } from "../physics/single-bubble/BubbleState";
import {
  createEdgeConstraints,
  resetEdgeConstraintLambdas,
  solveEdgeConstraints,
} from "../physics/single-bubble/ElasticitySolver";
import {
  createVolumeConstraint,
  resetVolumeConstraintLambda,
  solveVolumeConstraint,
} from "../physics/single-bubble/VolumeSolver";
import { applySurfaceTension } from "../physics/single-bubble/SurfaceTensionSolver";

// Physics settings.
const FIXED_TIME_STEP = 1 / 120;
const SOLVER_ITERATIONS = 5;
const EDGE_COMPLIANCE = 1e-3;
const VOLUME_COMPLIANCE = 0;
const SURFACE_TENSION_STRENGTH = 0.1;
const DAMPING = 0.995;

// These rates ease the impact shape in and out so it does not snap back.
const IMPACT_RECOVERY_RATE = 0.45;
const IMPACT_RESPONSE_RATE = 3.5;
const IMPACT_DIRECTION_RATE = 3;

interface SoftBodyBubbleOptions {
  emoji?: string;
  visualOnly?: boolean;
  meshDetail?: number;
  sizeMin?: number;
  sizeMax?: number;
  color?: number;
  speedMin?: number;
  speedMax?: number;
  externalMovement?: boolean;
  opacity?: number;
}

export class SoftBodyBubble {
  mesh: THREE.Group;
  velocity: THREE.Vector3;

  private emojiSprite?: THREE.Sprite;
  private emojiPhase = Math.random() * Math.PI * 2;
  private fillMaterial!: THREE.MeshPhysicalMaterial;
  private externalMovement: boolean;
  private visualOnly: boolean;
  private baseScale: number;
  private surfaceMesh;
  private bubbleState;
  private edgeConstraints;
  private volumeConstraint;

  private geometry: THREE.BufferGeometry;
  private positionAttribute: THREE.BufferAttribute;

  private accumulatedTime = 0;

  private pulsePhase: number;
  private pulseFrequency: number;

  private impactStrength = 0;
  private impactTarget = 0;
  private impactDirection = new THREE.Vector3(1, 0, 0);
  private impactOrientation = new THREE.Quaternion();
  private impactOrientationTarget = new THREE.Quaternion();

  private visualPositions: Float32Array;
  private smoothedPositions: Float32Array;

  private shaderUniforms: { uTime: THREE.IUniform<number> } | null = null;

  private wavePhase = Math.random() * Math.PI * 2;

  constructor(
    material: THREE.MeshPhysicalMaterial,
    options: SoftBodyBubbleOptions = {},
  ) {
    this.externalMovement = options.externalMovement ?? false;
    this.visualOnly = options.visualOnly ?? false;
    this.mesh = new THREE.Group();

    // Create an independent deformable surface for this bubble.
    const meshDetail = options.meshDetail ?? config.projectBubbles.meshDetail;
    this.surfaceMesh = createSurfaceMesh(meshDetail);
    this.smoothedPositions = this.surfaceMesh.positions.slice();
    this.visualPositions = this.surfaceMesh.positions.slice();

    if (!this.visualOnly) {
      this.bubbleState = createBubbleState(this.surfaceMesh);
      this.edgeConstraints = createEdgeConstraints(this.surfaceMesh);
      this.volumeConstraint = createVolumeConstraint(
        this.bubbleState.restVolume,
      );
    }

    // Create geometry whose vertex positions can be updated by the physics.
    this.geometry = new THREE.BufferGeometry();

    this.positionAttribute = new THREE.BufferAttribute(this.visualPositions, 3);
    this.positionAttribute.setUsage(THREE.DynamicDrawUsage);

    this.geometry.setAttribute("position", this.positionAttribute);
    this.geometry.setIndex(Array.from(this.surfaceMesh.triangles));
    this.geometry.computeVertexNormals();

    // Create the bubble's fill material.
    const fillMaterial = material.clone();
    this.fillMaterial = fillMaterial;

    if (options.opacity !== undefined) {
      fillMaterial.opacity = options.opacity;
    }

    if (this.visualOnly) {
      fillMaterial.depthWrite = false;
    }

    fillMaterial.side = THREE.DoubleSide;

    fillMaterial.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = { value: 0 };

      this.shaderUniforms = shader.uniforms as {
        uTime: THREE.IUniform<number>;
      };

      shader.vertexShader = shader.vertexShader.replace(
        "#include <common>",
        `
        #include <common>

        varying vec3 vBubblePosition;
        varying vec3 vBubbleNormal;
        `,
      );

      shader.vertexShader = shader.vertexShader.replace(
        "#include <begin_vertex>",
        `
        #include <begin_vertex>

        vBubblePosition = position;
        vBubbleNormal = normalize(normalMatrix * normal);
        `,
      );

      shader.fragmentShader = shader.fragmentShader.replace(
        "#include <common>",
        `
        #include <common>

        uniform float uTime;

        varying vec3 vBubblePosition;
        varying vec3 vBubbleNormal;

        // Pseudo-random value for each point in 3D space.
        float hash31(vec3 p) {
          p = fract(p * 0.1031);
          p += dot(p, p.yzx + 33.33);
          return fract((p.x + p.y) * p.z);
        }

        // Smooth interpolated 3D value noise.
        float noise3D(vec3 p) {
          vec3 i = floor(p);
          vec3 f = fract(p);

          f = f * f * (3.0 - 2.0 * f);

          float n000 = hash31(i);
          float n100 = hash31(i + vec3(1.0, 0.0, 0.0));
          float n010 = hash31(i + vec3(0.0, 1.0, 0.0));
          float n110 = hash31(i + vec3(1.0, 1.0, 0.0));
          float n001 = hash31(i + vec3(0.0, 0.0, 1.0));
          float n101 = hash31(i + vec3(1.0, 0.0, 1.0));
          float n011 = hash31(i + vec3(0.0, 1.0, 1.0));
          float n111 = hash31(i + vec3(1.0, 1.0, 1.0));

          float x00 = mix(n000, n100, f.x);
          float x10 = mix(n010, n110, f.x);
          float x01 = mix(n001, n101, f.x);
          float x11 = mix(n011, n111, f.x);

          return mix(
            mix(x00, x10, f.y),
            mix(x01, x11, f.y),
            f.z
          );
        }
        `,
      );

      shader.fragmentShader = shader.fragmentShader.replace(
        "#include <color_fragment>",
        `
        #include <color_fragment>

        // Surface angle relative to the camera.
        float facing = abs(dot(
          normalize(vBubbleNormal),
          vec3(0.0, 0.0, 1.0)
        ));

        float grazing = 1.0 - facing;

        // Slowly varying film thickness.
        float thickness = noise3D(
          vBubblePosition * 3.0
          + vec3(
            uTime * 0.08,
            uTime * 0.05,
            uTime * 0.03
          )
        );

        // Approximate thin-film interference.
        float phase = (
          grazing * 2.5
          + thickness * 0.8
          + uTime * 0.08
        ) * 6.28318;

        vec3 iridescence = 0.5 + 0.5 * cos(
          phase + vec3(0.0, 1.4, 2.8)
        );

        iridescence = mix(
          iridescence,
          vec3(1.0, 0.42, 0.72),
          0.55
        );

        // Keep the rainbow colours soft rather than neon.
        float filmStrength = (
          0.08 + grazing * 0.32
        ) * (0.65 + thickness * 0.35);

        diffuseColor.rgb = mix(
          diffuseColor.rgb,
          iridescence,
          filmStrength
        );

        // Retain the existing glossy edge highlights.
        float fresnel = pow(grazing, 2.0);

        diffuseColor.rgb = mix(
          diffuseColor.rgb,
          vec3(1.0),
          fresnel * 0.35
        );

        // Make the centre more transparent than the curved edges.
        float edgeOpacity = smoothstep(0.05, 0.85, grazing);

        diffuseColor.a *= mix(
          0.3,
          1.0,
          edgeOpacity
        );
        `,
      );
    };

    const fill = new THREE.Mesh(this.geometry, fillMaterial);

    this.mesh.add(fill);

    if (options.emoji) this.createEmojiSprite(options.emoji);

    // Assign a random configured colour.
    const colors = config.projectBubbles.colors;
    const color =
      options.color ?? colors[Math.floor(Math.random() * colors.length)];
    (fill.material as THREE.MeshPhysicalMaterial).color.setHex(color);

    // Assign a random configured size.
    const sizeMin = options.sizeMin ?? config.projectBubbles.appearance.sizeMin;
    const sizeMax = options.sizeMax ?? config.projectBubbles.appearance.sizeMax;
    this.baseScale = sizeMin + Math.random() * (sizeMax - sizeMin);
    this.mesh.scale.setScalar(this.baseScale);

    const appearance = this.visualOnly
      ? config.backgroundBubbles.appearance
      : config.projectBubbles.appearance;

    this.pulsePhase = Math.random() * Math.PI * 2 + appearance.pulsePhaseOffset;
    this.pulseFrequency = appearance.pulseFrequency;

    // Start at a random position.
    if (!this.externalMovement) {
      this.mesh.position.set(Math.random() * 6 - 3, Math.random() * 4 - 2, 0);
    }

    // Give the bubble a random movement direction and speed.
    const angle = Math.random() * Math.PI * 2;
    const speedMin =
      options.speedMin ?? config.projectBubbles.movement.speedMin;
    const speedMax =
      options.speedMin ?? config.projectBubbles.movement.speedMax;
    const speed = speedMin + Math.random() * (speedMax - speedMin);

    this.velocity = new THREE.Vector3(
      Math.cos(angle) * speed,
      Math.sin(angle) * speed,
      0,
    );
  }

  get collisionRadius(): number {
    return this.baseScale * 0.95;
  }

  setBaseScale(scale: number): void {
    if (!Number.isFinite(scale) || scale <= 0) {
      throw new Error("Bubble must be a positive number.");
    }

    this.baseScale = scale;
    this.mesh.scale.setScalar(scale);
  }

  setOpacity(opacity: number): void {
    this.fillMaterial.opacity = THREE.MathUtils.clamp(opacity, 0, 1);
  }

  private createEmojiSprite(emoji: string): void {
    const canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 256;

    const context = canvas.getContext("2d");

    if (!context) return;

    context.font = "180px serif";
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText(emoji, 128, 128);

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;

    const material = new THREE.SpriteMaterial({
      map: texture,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
      depthTest: false,
      blending: THREE.NormalBlending,
      toneMapped: false,
    });

    this.emojiSprite = new THREE.Sprite(material);
    this.emojiSprite.material.color.set(0xffc1dc);
    this.emojiSprite.scale.set(0.8, 0.8, 1);
    this.emojiSprite.position.set(0, 0, 0.65);

    this.mesh.add(this.emojiSprite);
  }

  private updateEmoji(time: number): void {
    if (!this.emojiSprite) return;

    this.emojiSprite.position.y = Math.sin(time * 1.2 + this.emojiPhase) * 0.06;

    this.emojiSprite.position.x =
      Math.cos(time * 0.8 + this.emojiPhase) * 0.035;

    this.emojiSprite.material.rotation =
      Math.sin(time * 0.7 + this.emojiPhase) * 0.08;
  }

  private updatePulse(time: number): void {
    const appearance = this.visualOnly
      ? config.backgroundBubbles.appearance
      : config.projectBubbles.appearance;

    const pulse =
      1 +
      Math.sin(time * this.pulseFrequency + this.pulsePhase) *
        appearance.pulseAmplitude;

    this.mesh.scale.setScalar(this.baseScale * pulse);
  }

  private updateSurfaceWaves(time: number): void {
    const appearance = this.visualOnly
      ? config.backgroundBubbles.appearance
      : config.projectBubbles.appearance;

    const amplitude = appearance.waveAmplitude;
    const frequency = appearance.waveFrequency;
    const speed = appearance.waveSpeed;
    const phaseOffset = appearance.wavePhaseOffset + this.wavePhase;

    // Compress along the collision direction and spread out sideways.
    const squashScale = 1 - this.impactStrength;
    const bulgeScale = 1 / Math.sqrt(squashScale);
    const impactX = this.impactDirection.x;
    const impactY = this.impactDirection.y;
    const impactZ = this.impactDirection.z;

    const positions = this.surfaceMesh.positions;
    const restPositions = this.surfaceMesh.restPositions;
    const neighbours = this.surfaceMesh.neighbours;

    // Smooth the physics deformation without modifying the physics itself.
    const smoothing = 0.25;

    for (let i = 0; i < neighbours.length; i++) {
      const offset = i * 3;

      let averageX = 0;
      let averageY = 0;
      let averageZ = 0;

      for (const neighbour of neighbours[i]) {
        const neighbourOffset = neighbour * 3;

        averageX += positions[neighbourOffset] - restPositions[neighbourOffset];

        averageY +=
          positions[neighbourOffset + 1] - restPositions[neighbourOffset + 1];

        averageZ +=
          positions[neighbourOffset + 2] - restPositions[neighbourOffset + 2];
      }

      const inverseCount = 1 / neighbours[i].length;

      const ownX = positions[offset] - restPositions[offset];
      const ownY = positions[offset + 1] - restPositions[offset + 1];
      const ownZ = positions[offset + 2] - restPositions[offset + 2];

      this.smoothedPositions[offset] =
        restPositions[offset] +
        THREE.MathUtils.lerp(ownX, averageX * inverseCount, smoothing);

      this.smoothedPositions[offset + 1] =
        restPositions[offset + 1] +
        THREE.MathUtils.lerp(ownY, averageY * inverseCount, smoothing);

      this.smoothedPositions[offset + 2] =
        restPositions[offset + 2] +
        THREE.MathUtils.lerp(ownZ, averageZ * inverseCount, smoothing);
    }

    // Add small travelling ripples, then apply any lingering impact squash.
    for (let i = 0; i < this.smoothedPositions.length; i += 3) {
      const x = this.smoothedPositions[i];
      const y = this.smoothedPositions[i + 1];
      const z = this.smoothedPositions[i + 2];

      const waveA = Math.sin((x + y * 0.5) * frequency - time * speed);

      const waveB = Math.sin(
        (y + z * 0.7) * frequency * 0.8 - time * speed * 1.3 + phaseOffset,
      );

      const waveC = Math.sin(
        (z + x * 0.6) * frequency * 1.2 - time * speed * 0.7,
      );

      const wave = (waveA + waveB + waveC) / 3;
      const scale = 1 + wave * amplitude;

      const wavedX = x * scale;
      const wavedY = y * scale;
      const wavedZ = z * scale;
      // Separate each point into its along-impact and sideways parts.
      const impactProjection =
        wavedX * impactX + wavedY * impactY + wavedZ * impactZ;

      this.visualPositions[i] =
        wavedX * bulgeScale +
        impactX * impactProjection * (squashScale - bulgeScale);
      this.visualPositions[i + 1] =
        wavedY * bulgeScale +
        impactY * impactProjection * (squashScale - bulgeScale);
      this.visualPositions[i + 2] =
        wavedZ * bulgeScale +
        impactZ * impactProjection * (squashScale - bulgeScale);
    }

    this.positionAttribute.needsUpdate = true;
    this.geometry.computeVertexNormals();
    this.geometry.computeBoundingSphere();
  }

  /**
   * Finds how far the live surface reaches along a direction in the scene.
   * This checks the deformed shape instead of assuming the bubble is round.
   */
  getSurfaceExtent(sceneDirection: THREE.Vector3): number {
    const localDirection = sceneDirection
      .clone()
      .normalize()
      .applyQuaternion(this.mesh.quaternion.clone().invert());

    const positions = this.surfaceMesh.positions;
    let maximumExtent = 0;

    for (let i = 0; i < positions.length; i += 3) {
      const projection =
        positions[i] * localDirection.x +
        positions[i + 1] * localDirection.y +
        positions[i + 2] * localDirection.z;

      maximumExtent = Math.max(maximumExtent, projection);
    }

    return maximumExtent * this.mesh.scale.x;
  }

  /**
   * Pushes a small patch inward where another bubble is pressing against it.
   * The direction points from this bubble toward the other one.
   */
  applyContactDeformation(direction: THREE.Vector2, penetration: number): void {
    if (penetration <= 0) return;

    const localDirection = new THREE.Vector3(
      direction.x,
      direction.y,
      0,
    ).normalize();

    localDirection.applyAxisAngle(
      new THREE.Vector3(0, 0, 1),
      -this.mesh.rotation.z,
    );

    const positions = this.surfaceMesh.positions;

    // Limit the dent so a deep overlap cannot squash the whole bubble.
    const indentation =
      Math.min(penetration * 0.35, this.baseScale * 0.12) / this.mesh.scale.x;

    for (let i = 0; i < positions.length; i += 3) {
      const x = positions[i];
      const y = positions[i + 1];
      const z = positions[i + 2];
      const length = Math.sqrt(x * x + y * y + z * z);

      if (length < 1e-8) continue;

      const alignment =
        (x * localDirection.x + y * localDirection.y + z * localDirection.z) /
        length;

      if (alignment <= 0.45) continue;

      // Fade the dent smoothly toward the edges of the contact patch.
      const falloff = THREE.MathUtils.smoothstep(alignment, 0.45, 1);
      const correction = indentation * falloff;

      positions[i] -= localDirection.x * correction;
      positions[i + 1] -= localDirection.y * correction;
      positions[i + 2] -= localDirection.z * correction;
    }
  }

  /**
   * Remember a collision so the bubble can squash gently over the next moments.
   * The direction points from this bubble toward the one it hit.
   */
  applyImpact(direction: THREE.Vector2, strength: number): void {
    const localDirection = new THREE.Vector3(direction.x, direction.y, 0)
      .normalize()
      .applyAxisAngle(new THREE.Vector3(0, 0, 1), -this.mesh.rotation.z);

    if (strength >= this.impactTarget) {
      this.impactOrientationTarget.setFromUnitVectors(
        new THREE.Vector3(1, 0, 0),
        localDirection,
      );
    }

    this.impactTarget = Math.max(this.impactTarget, strength);
  }

  /**
   * Advances movement and soft-body physics.
   */
  update(deltaTime = 1 / 60, time = 0): void {
    const elapsed = Math.min(Math.max(deltaTime, 0), 0.05);

    // Let the squash linger, then ease its size and direction back to normal.
    this.impactTarget *= Math.exp(-IMPACT_RECOVERY_RATE * elapsed);
    this.impactStrength = THREE.MathUtils.damp(
      this.impactStrength,
      this.impactTarget,
      IMPACT_RESPONSE_RATE,
      elapsed,
    );
    this.impactOrientation.slerp(
      this.impactOrientationTarget,
      1 - Math.exp(-IMPACT_DIRECTION_RATE * elapsed),
    );
    this.impactDirection.set(1, 0, 0).applyQuaternion(this.impactOrientation);

    this.updatePulse(time);
    this.updateEmoji(time);

    if (this.shaderUniforms) {
      this.shaderUniforms.uTime.value = time;
    }

    // Scale movement by frame length so it stays similar at different frame rates.
    if (!this.externalMovement) {
      const frameScale = Math.min(deltaTime, 0.05) * 60;

      const movement = config.projectBubbles.movement;

      this.velocity.x +=
        (Math.random() - 0.5) * movement.randomForceX * frameScale;

      this.velocity.y +=
        (Math.random() - 0.5) * movement.randomForceY * frameScale;

      this.velocity.clampLength(0, movement.maxSpeed);

      this.mesh.position.addScaledVector(this.velocity, frameScale);
    }

    if (!this.visualOnly) {
      this.accumulatedTime += Math.min(deltaTime, 0.05);

      while (this.accumulatedTime >= FIXED_TIME_STEP) {
        this.updatePhysics();
        this.accumulatedTime -= FIXED_TIME_STEP;
      }
    }

    this.updateSurfaceWaves(time);
  }

  private updatePhysics(): void {
    if (!this.bubbleState || !this.edgeConstraints || !this.volumeConstraint)
      return;

    const positions = this.surfaceMesh.positions;
    const velocities = this.bubbleState?.velocities;

    const previousPositions = positions.slice();

    // Pull the surface inward slightly before the shape-restoring steps run.
    applySurfaceTension(
      this.surfaceMesh,
      velocities,
      SURFACE_TENSION_STRENGTH,
      FIXED_TIME_STEP,
    );

    for (let i = 0; i < positions.length; i++) {
      positions[i] += velocities[i] * FIXED_TIME_STEP;
    }

    // Start each small physics step with fresh solver history.
    resetEdgeConstraintLambdas(this.edgeConstraints);
    resetVolumeConstraintLambda(this.volumeConstraint);

    // Repeated passes let the bubble keep its mesh connections and overall size.
    for (let iteration = 0; iteration < SOLVER_ITERATIONS; iteration++) {
      solveEdgeConstraints(
        this.surfaceMesh,
        this.edgeConstraints,
        FIXED_TIME_STEP,
        EDGE_COMPLIANCE,
      );

      solveVolumeConstraint(
        this.surfaceMesh,
        this.volumeConstraint,
        FIXED_TIME_STEP,
        VOLUME_COMPLIANCE,
      );
    }

    for (let i = 0; i < velocities.length; i++) {
      velocities[i] =
        ((positions[i] - previousPositions[i]) / FIXED_TIME_STEP) * DAMPING;
    }
  }
}
