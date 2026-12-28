// Smooth motion for fighters that are driven from another computer.
// Every update carries the sender's clock. We play it back a moment late, so there are
// always two known positions to move between, even when packets arrive unevenly.
const DELAY = 0.11, CARRY = 0.12;
export const MOVE = { crouch: 1, prone: 2, slide: 4, air: 8, sprint: 16 };

export function createTrack() {
  let snaps = [], shift = null;
  const pose = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, reload: 0, crouching: false, prone: false, sliding: false, airborne: false, sprinting: false, ready: false };
  return {
    pose,
    clear() { snaps = []; pose.ready = false; },
    push(t, now, s) {
      // The smallest gap seen is the clock difference. Let it creep up in case the clocks drift.
      shift = shift === null ? now - t : Math.min(shift + 0.0002, now - t);
      if (snaps.length && t <= snaps[snaps.length - 1].t) return;
      const last = snaps[snaps.length - 1];
      if (last && Math.hypot(s.position.x - last.x, s.position.z - last.z) > 6) snaps = []; // a new round, not a run
      snaps.push({ t, x: s.position.x, y: s.position.y, z: s.position.z, yaw: s.yaw, pitch: s.pitch, moves: s.moves, reload: s.reload });
      if (snaps.length > 24) snaps.shift();
    },
    sample(now) {
      if (!snaps.length) return pose;
      const t = now - shift - DELAY;
      while (snaps.length > 2 && snaps[1].t <= t) snaps.shift();
      const a = snaps[0], b = snaps[1] || a;
      let k = b === a ? 0 : (t - a.t) / (b.t - a.t);
      if (k < 0) k = 0;
      else if (k > 1) k = 1 + Math.min(t - b.t, CARRY) / (b.t - a.t); // nothing newer yet: carry on briefly
      pose.x = a.x + (b.x - a.x) * k; pose.z = a.z + (b.z - a.z) * k; pose.y = a.y + (b.y - a.y) * Math.min(k, 1);
      pose.yaw = a.yaw + Math.atan2(Math.sin(b.yaw - a.yaw), Math.cos(b.yaw - a.yaw)) * Math.min(k, 1);
      pose.pitch = a.pitch + (b.pitch - a.pitch) * Math.min(k, 1);
      const s = k > 0.5 ? b : a;
      pose.reload = s.reload; pose.crouching = !!(s.moves & 1); pose.prone = !!(s.moves & 2); pose.sliding = !!(s.moves & 4); pose.airborne = !!(s.moves & 8); pose.sprinting = !!(s.moves & 16);
      pose.ready = true;
      return pose;
    }
  };
}
