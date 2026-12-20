// core/geometry.js: rectangles as plain {x, y, w, h} objects. No Hammerspoon calls.
'use strict';

function rect(x, y, w, h) { return { x, y, w, h }; }

function round(r) {
  return rect(Math.round(r.x), Math.round(r.y), Math.round(r.w), Math.round(r.h));
}

// Position and size as fractions of a screen's usable area (menu bar and Dock excluded).
function toFraction(frame, area) {
  return {
    x: (frame.x - area.x) / area.w,
    y: (frame.y - area.y) / area.h,
    w: frame.w / area.w,
    h: frame.h / area.h,
  };
}

function fromFraction(frac, area) {
  return round(rect(area.x + frac.x * area.w, area.y + frac.y * area.h, frac.w * area.w, frac.h * area.h));
}

// Offset from the area's top-left corner, in points, keeping the window's own size.
function toOffset(frame, area) {
  return { dx: frame.x - area.x, dy: frame.y - area.y, w: frame.w, h: frame.h };
}

function fromOffset(off, area) {
  return round(rect(area.x + off.dx, area.y + off.dy, off.w, off.h));
}

// Keep a window on its screen: shrink it if it is bigger than the area, then move it inside.
function clamp(frame, area) {
  const w = Math.min(frame.w, area.w);
  const h = Math.min(frame.h, area.h);
  const x = Math.min(Math.max(frame.x, area.x), area.x + area.w - w);
  const y = Math.min(Math.max(frame.y, area.y), area.y + area.h - h);
  return round(rect(x, y, w, h));
}

function center(r) { return { x: r.x + r.w / 2, y: r.y + r.h / 2 }; }

function contains(area, p) {
  return p.x >= area.x && p.x < area.x + area.w && p.y >= area.y && p.y < area.y + area.h;
}

function intersectionArea(a, b) {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return w > 0 && h > 0 ? w * h : 0;
}

// The screen a frame belongs to: the one holding its centre, else the one it overlaps most.
function screenForFrame(frame, screens) {
  const c = center(frame);
  const hit = screens.find(s => contains(s.frame, c));
  if (hit) return hit;
  let best = null, bestArea = 0;
  for (const s of screens) {
    const a = intersectionArea(frame, s.frame);
    if (a > bestArea) { best = s; bestArea = a; }
  }
  return best;
}

function nearlyEqual(a, b, tolerance) {
  const t = tolerance == null ? 2 : tolerance;
  return Math.abs(a.x - b.x) <= t && Math.abs(a.y - b.y) <= t && Math.abs(a.w - b.w) <= t && Math.abs(a.h - b.h) <= t;
}

module.exports = { rect, round, toFraction, fromFraction, toOffset, fromOffset, clamp, center, contains, intersectionArea, screenForFrame, nearlyEqual };
