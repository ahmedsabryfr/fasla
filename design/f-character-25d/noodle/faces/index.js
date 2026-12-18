/* The face registry. look.face picks one by key; 'dots' is the default.

   A face kit is an object:
     key, name
     EXPRESSIONS               {name: params}: the expression table (data). Both faces have the same 20 names.
     BASE                      the neutral parameter set every expression is laid over
     exprOf(spec)              a name, {expr, ...overrides}, {mix: [a, b, t], ...overrides} or a param object -> params
     blendExpr(a, b, t)        interpolate two expressions (names or params); numbers lerp, marks / strings switch at .5
     flipExpr(E)               left <-> right (used for mirrored poses)
     prepare(spec, mirrored, look) -> E    what the head draws: the spec, the look target, mirrored if the pose is
     draw(ctx, E, {fl, SK, yaw, pitch, lod, blink, glasses, hatted}) -> {under, over, marks}
                               under: eyes, mouth, blush (below a head top / hat); over: brows; marks: drawn last
     squash(E) -> SVG transform ('' for none) applied to the sphere, face and top together
     mood(E) -> {perk, fright, tight}      what the head top reacts to
     hatLift(E) -> px a hat pops up        hatFit: which beanie fit (head.js HATS) suits the face
     glasses(ctx, E, yaw, pitch, lw) -> svg
     TRAY, renderTray(state, skin, skinRamp, {idp, topTray}) -> the 24 x 24 tray icon */
import dots from './dots.js';
import eyes from './eyes.js';

export const FACES = {dots, eyes};
export const faceOf = k => FACES[k] || FACES.dots;
