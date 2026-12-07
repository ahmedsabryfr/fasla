/* Turn one rendered Noodle SVG string into a solid black silhouette.
   Masks are kept as they are (they only cut shapes out, and blackening them would hide everything); everywhere else
   every fill and stroke colour, gradient fills included, becomes #000 and every opacity is dropped, so overlapping
   shading layers add up to one flat black shape. Render the pose with {noGround: true} first.
   Browser: window.noodleSilhouette(svg). Node: require('./silhouette.js')(svg). */
(function (root, fn) {
  if (typeof module === 'object' && module.exports) module.exports = fn;
  else root.noodleSilhouette = fn;
})(typeof self !== 'undefined' ? self : this, function silhouette(svg) {
  const parts = svg.split(/(<mask\b[\s\S]*?<\/mask>)/);
  return parts.map((s, i) => i % 2 ? s : s
    .replace(/\b(fill|stroke)="(?!none")[^"]*"/g, '$1="#000"')
    .replace(/\s(?:fill-|stroke-)?opacity="[^"]*"/g, '')
  ).join('');
});
