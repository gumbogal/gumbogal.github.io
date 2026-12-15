export const config = {
  theme: {
    background: 0x100914, // Main page background colour.
    accent: 0xe92584, // Primary accent colour for interactive elements.
    highlight: 0xff83c5, // Highlight colour for headings and UI details.
    text: 0xf2c9df, // Main text colour.
  },

  // Small decorative bubbles behind the larger project bubbles.
  backgroundBubbles: {
    count: 200, // Number of background bubbles to generate.
    movement: {
      speedMin: 0.001, // Slowest sideways movement.
      speedMax: 0.006, // Fastest sideways movement.
      depthSpeedMin: 0.08, // Slowest movement toward or away from the camera.
      depthSpeedMax: 0.16, // Fastest movement toward or away from the camera.

      driftMin: 0.000001, // Minimum drift amount for the background bubbles.
      driftMax: 0.00001, // Maximum drift amount for the background bubbles.
      driftFrequency: 0.0001, // Frequency of the drift oscillation for the background bubbles.
    },
    appearance: {
      sizeMin: 0.15, // Minimum size of the background bubbles.
      sizeMax: 0.5, // Maximum size of the background bubbles.
      depthPathMin: -8, // Farthest Z position in the depth-travel path.
      depthPathMax: 4.8, // Nearest Z position in the depth-travel path.
      depthTravelChance: 0, // Chance that each bubble moves along the depth path.

      pulseAmplitude: 0.009, // Amplitude of the pulsing effect for the background bubbles.
      pulseFrequency: 5 + Math.random() * 5.2, // Frequency of the pulsing effect for the background bubbles.
      pulsePhaseOffset: 1.2, // Offsets each bubble's pulse so they do not move in sync.

      meshDetail: 3, // Level of detail for the background bubble meshes.

      waveAmplitude: 0.055, // Strength of the surface waves.
      waveFrequency: 5.0, // Spacing between surface waves.
      waveSpeed: 2.0, // Speed at which surface waves travel.
      wavePhaseOffset: 1.2, // Offsets the wave timing for each bubble.

      depthMin: -3, // Minimum depth (z-position) of the background bubbles.
      depthMax: -1, // Maximum depth (z-position) of the background bubbles.

      spawnPadding: 1, // Distance outside the visible area background bubbles can spawn.
      initialPadding: 0.1, // Distance to the edge how close background bubbles can spawn.
    },
    material: {
      fillOpacity: 0.25, // Opacity of the fill material for the background bubbles.
      outlineOpacity: 0.12, // Opacity of the outline material for the background bubbles.
    },
    colors: {
      fill: 0x291329, // Dark plum fill colour for background bubbles.
      outline: 0xb84b85, // Muted rose outline colour for background bubbles.
    },
  },

  projectBubbles: {
    // Larger bubbles that display the projects and use the soft-body solver.
    count: 5, // Number of project bubbles to generate.
    movement: {
      speedMin: 0.001, // Minimum speed of the project bubbles.
      speedMax: 0.006, // Maximum speed of the project bubbles.
      maxSpeed: 0.015, // Maximum speed the project bubbles can reach.
      randomForceX: 0.0005, // Random force applied to the project bubbles' X axis for gentle movement.
      randomForceY: 0.0005, // Random force applied to the project bubbles' Y axis for gentle movement.
    },
    appearance: {
      sizeMin: 0.9, // Minimum size of the project bubbles.
      sizeMax: 1.5, // Maximum size of the project bubbles.

      pulseAmplitude: 0.009, // How much the bubble gently grows and shrinks.
      pulseFrequency: 5 + Math.random() * 5.2, // How quickly it pulses.
      pulsePhaseOffset: 1.2, // Varies when each bubble reaches its largest size.

      waveAmplitude: 0.1, // Strength of the slow ripples across the surface.
      waveFrequency: 5.0, // Spacing between ripples.
      waveSpeed: 2.0, // How quickly ripples travel.
      wavePhaseOffset: 1.2, // Gives bubbles different ripple timing.
    },

    // Colours randomly assigned to project bubbles.
    colors: [
      0xff83c5, // Bubblegum pink.
      0xe86aa8, // Rose pink.
      // 0xc78bdb, // Lavender.
      0xf2a6c9, // Blush pink.
      // 0xa978c9, // Soft purple.
    ],

    material: {
      fillOpacity: 0.65, // Opacity of the fill material for the project bubbles.
      outlineOpacity: 0.8, // Opacity of the outline material for the project bubbles.
    },
    glow: {
      opacity: 0.08, // Opacity of the glow around the project bubbles.
      scale: 1.15, // Scale of the glow around the project bubbles.
    },
    meshDetail: 6, // Level of detail for the project bubble meshes (higher = more vertices).
  },
};
