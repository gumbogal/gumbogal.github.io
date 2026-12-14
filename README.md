# Personal Developer Portfolio

An interactive 3D developer portfolio built with **Three.js**, **TypeScript** and **Vite**.

Rather than presenting projects in a conventional grid of cards, this portfolio uses a floating environment of translucent, deformable bubbles. Each foreground bubble represents a project, surrounded by a larger field of smaller animated bubbles.

The intention is to create a portfolio that feels exploratory and alive, while keeping the underlying implementation modular, configurable and suitable for further development.

## Features

- Interactive 3D environment rendered with Three.js.
- Floating project bubbles with soft-body deformation.
- Animated background bubbles with independent movement.
- Procedural bubble geometry and surface animation.
- Bubble-to-bubble collision detection and deformation.
- Volume preservation and surface elasticity.
- Reflective, translucent materials with procedural iridescence.
- Studio-style environment lighting.
- Depth-of-field post-processing.
- Responsive camera and viewport handling.
- Configurable visual appearance and movement.

### Development in progress

The portfolio is also being developed to support project detail panels. The intended interaction is to select a project bubble and display its GitHub README inside an HTML overlay, allowing visitors to explore a project's documentation without leaving the portfolio.

The panel uses Markdown rendering and HTML sanitisation. This functionality is being integrated into the existing Three.js scene.

---

## Technology

| Technology   | Purpose                                        |
| ------------ | ---------------------------------------------- |
| TypeScript   | Application logic and type safety              |
| Three.js     | 3D rendering, geometry, materials and lighting |
| Vite         | Development server and production build        |
| WebGL        | Browser-based graphics rendering               |
| HTML and CSS | Page structure and interface styling           |

The project uses a modular TypeScript structure, separating the 3D scene, bubble behaviour, physics calculations and configuration.

## How the application works

### 1. Application entry point

`index.html` provides the initial HTML document and loads `src/main.ts`.

`src/main.ts` is responsible for assembling the application. It creates the Three.js scene, camera, renderer, lighting, post-processing pipeline, project bubbles and background bubbles.

It also runs the animation loop, coordinating movement, collision handling, deformation and rendering.

The main application is organised around a continuous update cycle:

1. Calculate the current viewport boundaries.
2. Guide foreground bubbles away from the screen edges.
3. Update foreground bubble movement and physics.
4. Resolve collisions between foreground bubbles.
5. Constrain foreground bubbles to the visible area.
6. Update background bubble movement and appearance.
7. Render the completed scene.
8. Request the next animation frame.

This keeps the simulation and rendering coordinated within a single animation loop.

### 2. The Three.js scene

The scene is created using a `THREE.Scene`, with a perspective camera and WebGL renderer.

The camera is positioned in front of the scene, looking towards the origin. Its field of view and aspect ratio determine how much of the 3D environment is visible.

A helper function, `getViewportBounds()`, calculates the visible horizontal and vertical dimensions at a particular depth.

This is important because objects at different Z positions occupy different amounts of screen space. The application uses these calculated boundaries when positioning bubbles, spawning background bubbles and keeping foreground bubbles inside the viewport.

The renderer is configured with antialiasing to improve the appearance of curved bubble surfaces.

### 3. Lighting and reflective materials

The scene uses three primary lights:

- Ambient light provides general illumination.
- Directional key light creates the main highlights.
- Directional fill light illuminates areas away from the key light.

A procedural studio environment is generated using Three.js's `RoomEnvironment` and `PMREMGenerator`.

The resulting environment texture is assigned to `scene.environment`, allowing physically based materials to reflect their surroundings.

Project bubbles use `THREE.MeshPhysicalMaterial`, with properties including:

- Transparency
- Low roughness
- Clearcoat
- Transmission
- Thickness
- Double-sided rendering

Together, these properties produce a glass-like appearance.

A `MeshPhysicalMaterial` is shared as a starting point, but each bubble clones the material so that its opacity, colour and shader behaviour can be controlled independently.

### 4. Post-processing

The scene is rendered through an `EffectComposer` rather than directly through the renderer.

A `RenderPass` renders the Three.js scene, followed by a `BokehPass`.

The Bokeh pass introduces depth-of-field effects, making the environment feel less flat and helping distinguish the foreground project bubbles from the background.

The renderer and composer are both resized when the browser window changes dimensions.

---

## Bubble architecture

Bubble behaviour is implemented in `src/bubbles/SoftBodyBubble.ts`.

The `SoftBodyBubble` class is responsible for creating and updating an individual bubble. It combines several different systems:

- Surface geometry
- Physics state
- Elasticity constraints
- Volume preservation
- Surface tension
- Movement
- Pulsing and surface waves
- Collision deformation
- Material and shader animation

The same class is used for both foreground project bubbles and background bubbles.

Its constructor accepts options that allow certain behaviours to be enabled or disabled. For example, background bubbles use `visualOnly` and `externalMovement` to avoid running the full soft-body physics simulation.

This avoids maintaining two entirely separate bubble implementations.

### Surface geometry

Each bubble begins with an icosahedron generated using `THREE.IcosahedronGeometry`.

The geometry is converted into a shared-vertex surface mesh by `createSurfaceMesh()`.

Three.js initially stores triangle corners independently. Matching vertices are merged so that neighbouring triangles share the same movable points.

The resulting `SurfaceMesh` contains:

- `restPositions`: the original undeformed vertex positions.
- `positions`: the current vertex positions.
- `triangles`: the indices defining the surface triangles.
- `neighbours`: the adjacent vertices connected to each surface point.

The neighbour information is used by the visual smoothing system to prevent deformation from appearing unnecessarily jagged.

The geometry is then transferred into a `THREE.BufferGeometry`. Its position attribute is marked as dynamic so that vertex positions can be updated during the animation loop.

### Soft-body physics

The physics implementation uses a surface-based approach. Rather than simulating a solid object made from internal tetrahedra, it simulates the points and connections forming the bubble's outer skin.

The physics is divided into several cooperating systems.

#### Bubble state

`BubbleState.ts` creates the physical state associated with a surface mesh.

It stores:

- The surface mesh.
- A velocity for every vertex.
- The original enclosed volume.
- The original surface area.

The original measurements provide reference values for the solvers.

#### Elasticity solver

`ElasticitySolver.ts` creates constraints between connected surface vertices.

Each edge constraint stores:

- The two connected vertex indices.
- The edge's original length.
- A correction value called lambda.

When a bubble deforms, these constraints attempt to restore the original distances between connected points.

This gives the surface its elastic behaviour and helps it recover from stretching and compression.

The solver uses compliance to control how rigid or flexible the constraints are.

A lower compliance produces stronger resistance to deformation.

#### Volume solver

`VolumeSolver.ts` helps preserve the bubble's enclosed volume.

The solver compares the current volume against the original volume saved in `BubbleState`.

It then calculates a volume gradient, describing how moving each surface vertex affects the enclosed volume.

`PressureSolver.ts` contains the gradient calculation used by this process.

The volume solver uses that gradient to correct the surface positions, preventing the bubble from losing its overall size when it deforms.

#### Surface tension

`SurfaceTensionSolver.ts` calculates how the surface area changes when individual vertices move.

It uses this information to apply a gentle inward force to the bubble's surface.

Surface tension encourages the bubble to maintain a compact, smooth shape.

However, surface tension alone would cause the bubble to shrink. It therefore works alongside volume preservation, which counteracts that tendency.

#### Physics update order

Within `SoftBodyBubble.updatePhysics()`, the simulation performs the following operations:

1. Save the current vertex positions.
2. Apply surface tension to the vertex velocities.
3. Integrate the velocities to update vertex positions.
4. Reset the constraint correction values.
5. Run several iterations of the elasticity solver.
6. Run the volume preservation solver.
7. Recalculate vertex velocities from the corrected positions.
8. Apply damping to reduce excessive oscillation.

The simulation uses a fixed timestep of `1 / 120` seconds, with five solver iterations per physics step.

Using a fixed timestep helps make the physical behaviour more consistent across different rendering frame rates.

### Visual deformation and surface animation

The physical simulation and the visual appearance of the bubble are treated separately.

After the physics positions are updated, `updateSurfaceWaves()` prepares the positions used for rendering.

It first smooths deformation using the neighbouring vertices recorded in `SurfaceMesh`.

It then adds procedural surface waves using sine functions.

The resulting surface is modified by any lingering impact deformation, producing the impression of a soft, elastic material.

This separation means the physical surface can be simulated independently of the additional visual effects.

### Collision deformation

Foreground project bubbles are checked against one another in `resolveProjectBubbleCollisions()`.

The collision system compares the distance between two bubble centres with the distance their current surfaces extend towards one another.

Importantly, it uses `getSurfaceExtent()` rather than relying exclusively on the original radius. This allows collision detection to account for the bubbles' changing shapes.

When two bubbles overlap:

1. Their facing surface patches are pushed inward using `applyContactDeformation()`.
2. Their positions are adjusted slightly to reduce the overlap.
3. Their relative velocities are compared along the collision direction.
4. If they are moving towards one another, an impulse is applied.
5. Both bubbles receive an impact effect through `applyImpact()`.

The impact effect is eased in and out over time, rather than snapping immediately back to the original shape.

A small restitution value keeps collisions relatively soft rather than producing hard, bouncing-ball behaviour.

---

## Project bubble management

`src/Projects/ProjectBubbleManager.ts` manages the creation and placement of project bubbles.

It receives the Three.js scene and shared bubble material through its constructor.

When `addProject()` is called, it:

1. Creates a new `SoftBodyBubble`.
2. Records its preferred size.
3. Resizes the existing bubbles to accommodate the new project.
4. Finds a suitable home position.
5. Adds the bubble to its internal collection.
6. Adds the bubble to the Three.js scene.

The first five bubbles use predefined home positions.

Additional bubbles use `findAvailablePosition()`, which searches the visible area for a position that does not overlap existing bubbles.

The manager also accounts for the number of projects and the viewport dimensions when calculating bubble sizes.

`getHomePosition()` provides the original target position for each bubble. The main animation loop uses these positions to gently guide project bubbles back towards their intended locations.

This separates project layout responsibilities from the individual bubble's physics and visual behaviour.

## Background bubbles

Background bubbles are created separately in `src/main.ts`.

The application generates the number specified by `config.backgroundBubbles.count`.

Each background bubble has its own movement state, containing:

- A reference to its bubble.
- A movement velocity.
- A drift amount.
- Depth movement information.
- A direction for its depth travel.

Background bubbles move independently of the foreground project bubbles.

Their movement includes gentle sideways drift, pulsing and surface waves.

When a bubble leaves the visible viewport, `spawnBackgroundBubble()` places it outside a randomly selected edge and gives it a direction back into view.

Background bubbles also fade as they approach the foreground depth range.

They use the visual-only configuration of `SoftBodyBubble`, avoiding the computational cost of the full soft-body simulation.

---

## Configuration

`src/config.ts` contains the central configuration object.

It separates settings into three main areas:

### Theme

Controls the portfolio's background, accent, highlight and text colours.

### Background bubbles

Controls the decorative bubble population, including:

- Bubble count.
- Size range.
- Movement speed.
- Drift.
- Depth range.
- Pulse and wave behaviour.
- Mesh detail.
- Material opacity.
- Colours.

### Project bubbles

Controls the foreground bubbles, including:

- Movement and maximum speed.
- Random movement forces.
- Size range.
- Pulse and wave behaviour.
- Colour.
- Material opacity.
- Mesh detail.

Keeping these values in one place makes it easier to experiment with the visual design without changing the underlying simulation code.

---

## Project structure

```text
personal-developer-website/
├── index.html
├── package.json
├── package-lock.json
├── tsconfig.json
├── vite.config.ts
│
└── src/
    ├── main.ts
    ├── config.ts
    ├── style.css
    │
    ├── bubbles/
    │   ├── Bubble.ts
    │   └── SoftBodyBubble.ts
    │
    ├── Projects/
    │   ├── Project.ts
    │   ├── projectData.ts
    │   └── ProjectBubbleManager.ts
    │
    └── physics/
        └── single-bubble/
            ├── main.ts
            ├── SurfaceMesh.ts
            ├── BubbleState.ts
            ├── BubbleGeometry.ts
            ├── ElasticitySolver.ts
            ├── PressureSolver.ts
            ├── VolumeSolver.ts
            └── SurfaceTensionSolver.ts
```

### File responsibilities

| File                            | Responsibility                                    |
| ------------------------------- | ------------------------------------------------- |
| `main.ts`                       | Creates the scene and coordinates the application |
| `config.ts`                     | Central configuration for appearance and movement |
| `style.css`                     | Page-level styling and visual effects             |
| `Bubble.ts`                     | Earlier/simple bubble implementation              |
| `SoftBodyBubble.ts`             | Main deformable bubble implementation             |
| `Project.ts`                    | Defines the project data interface                |
| `projectData.ts`                | Stores the projects displayed by the portfolio    |
| `ProjectBubbleManager.ts`       | Creates, positions and resizes project bubbles    |
| `SurfaceMesh.ts`                | Creates the shared-vertex surface mesh            |
| `BubbleState.ts`                | Stores physical state and original measurements   |
| `BubbleGeometry.ts`             | Calculates enclosed volume and surface area       |
| `ElasticitySolver.ts`           | Maintains connections between surface vertices    |
| `PressureSolver.ts`             | Calculates the volume gradient                    |
| `VolumeSolver.ts`               | Preserves the bubble's enclosed volume            |
| `SurfaceTensionSolver.ts`       | Calculates and applies surface tension            |
| `physics/single-bubble/main.ts` | Standalone physics development prototype          |

The standalone physics prototype is useful for experimenting with the surface simulation independently of the portfolio environment.

---

## Getting started

### Requirements

- Node.js
- npm

### Installation

Clone the repository:

```bash
git clone https://github.com/gumbogal/personal-developer-website.git
cd personal-developer-website
```

Install dependencies:

```bash
npm install
```

### Development server

Start the local development server:

```bash
npm run dev
```

Vite will provide a local URL where the portfolio can be viewed in a browser.

### Production build

Run the TypeScript compiler and Vite production build:

```bash
npm run build
```

### Preview the production build

```bash
npm run preview
```

## Design goals

The portfolio is intended to balance visual experimentation with a maintainable application structure.

The floating bubbles provide a distinctive way to explore projects, while the underlying code separates rendering, physics, configuration and project management.

Future development will focus on:

- Completing the interactive project detail panels.
- Loading and displaying repository README files.
- Improving responsive behaviour.
- Refining bubble interactions and deformation.
- Maintaining smooth real-time performance as the scene grows.

## Licence

No licence has currently been specified for this repository.
