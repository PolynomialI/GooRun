'use strict';
// Camera rig: behind and above the blob, rolls with the floor (eased), widens FOV with speed.

const CAM = {
  dist: 4.6, height: 2.0, lookAhead: 2.5, lookUp: 0.0,
  rollK: 361, rollZ: 1.0,          // omega 19: 95% settled in ~0.25 s, critically damped
  followK: 484, followZ: 1.0,       // lateral/anchor follow, omega 22 (lag 0.6 u at full steer)
  vertFollow: 0.55, vertK: 81,      // follows 55% of jump height, omega 9
  fov: 64, fovMax: 72,
  centrePull: 0.35,               // share of the eye's sideways offset from the tunnel's middle taken away
};

function makeCamera() {
  return {
    roll: { x: -Math.PI / 2, v: 0 }, // angle of the camera "up" in the x/y plane; floor (0,1) is +90deg
    ax: { x: 0, v: 0 }, ay: { x: 0, v: 0 }, az: { x: 0, v: 0 }, hv: { x: 0, v: 0 },
    eye: new Float32Array(3), target: new Float32Array(3), up: new Float32Array(3),
    fov: CAM.fov, inited: false, falling: false, fallHold: null,
  };
}

// st: interpolated player view {x,y,z,nx,ny,h,vz,speedRatio,falling}
function cameraUpdate(cam, st, dt) {
  const targetRoll = Math.atan2(st.cy, st.cx);
  if (!cam.inited) {
    cam.roll.x = targetRoll; cam.roll.v = 0;
    cam.hv.x = st.h * CAM.vertFollow;
  }
  // roll (shortest way round)
  const sub = Math.max(1, Math.ceil(dt / (1 / 240)));
  const h = dt / sub;
  for (let i = 0; i < sub; i++) {
    const err = wrapAngle(targetRoll - cam.roll.x);
    const c = 2 * Math.sqrt(CAM.rollK) * CAM.rollZ;
    cam.roll.v += (CAM.rollK * err - c * cam.roll.v) * h;
    cam.roll.x += cam.roll.v * h;
  }
  const ux = Math.cos(cam.roll.x), uy = Math.sin(cam.roll.x);
  // anchor: the blob's ground point plus part of its height above the floor
  const gx = st.x - st.nx * st.h, gy = st.y - st.ny * st.h;
  const hTarget = st.falling ? cam.hv.x : Math.max(0, st.h) * CAM.vertFollow;
  for (let i = 0; i < sub; i++) springStep(cam.hv, hTarget, CAM.vertK, 1.0, h);
  const axT = gx + st.nx * cam.hv.x, ayT = gy + st.ny * cam.hv.x, azT = st.z;
  if (!cam.inited || st.snap) {
    cam.ax.x = axT; cam.ay.x = ayT; cam.az.x = azT; cam.ax.v = cam.ay.v = cam.az.v = 0;
    cam.inited = true;
  }
  if (st.falling) {
    // stop following the fall; keep running forward a little and look down at the blob
    if (!cam.fallHold) cam.fallHold = { x: cam.ax.x, y: cam.ay.x };
    cam.ax.x = cam.fallHold.x; cam.ay.x = cam.fallHold.y;
    cam.az.x += st.vz * 0.35 * dt;
  } else {
    cam.fallHold = null;
    for (let i = 0; i < sub; i++) {
      springStep(cam.ax, axT, CAM.followK, CAM.followZ, h);
      springStep(cam.ay, ayT, CAM.followK, CAM.followZ, h);
    }
    // z follows tightly (the run is fast; lag would change the framing with speed)
    cam.az.x = azT;
  }
  cam.eye[0] = cam.ax.x + ux * CAM.height; cam.eye[1] = cam.ay.x + uy * CAM.height; cam.eye[2] = cam.az.x - CAM.dist;
  // pull the eye part way towards the middle of the face (sideways only), so in an outer lane the
  // near wall doesn't fill a third of the screen; the camera still looks at the blob
  const tx = -uy, ty = ux, lat = cam.eye[0] * tx + cam.eye[1] * ty;
  cam.eye[0] -= tx * lat * CAM.centrePull; cam.eye[1] -= ty * lat * CAM.centrePull;
  if (st.falling) {
    cam.target[0] = st.x; cam.target[1] = st.y; cam.target[2] = st.z;
  } else {
    cam.target[0] = cam.ax.x + ux * CAM.lookUp; cam.target[1] = cam.ay.x + uy * CAM.lookUp; cam.target[2] = cam.az.x + CAM.lookAhead;
  }
  cam.up[0] = ux; cam.up[1] = uy; cam.up[2] = 0;
  const fovT = CAM.fov + (CAM.fovMax - CAM.fov) * clamp(st.speedRatio, 0, 1);
  cam.fov += (fovT - cam.fov) * (1 - Math.exp(-dt * 4));
}
