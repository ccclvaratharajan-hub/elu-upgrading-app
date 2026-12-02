/* Verified block-wide flat types supplied by the owner on 2 December 2026.
 * Mixed totals do not identify individual units. They must never be allocated by order. */
(() => {
  'use strict';
  const all = new Map();
  for (let block = 531; block <= 550; block++) all.set(block, 'EXECUTIVE');
  for (const block of [552, 553, 555, 557]) all.set(block, '5-ROOM');
  const mixed = new Map([
    [551, {four:25, five:62}], [554, {four:12, five:72}], [556, {four:12, five:60}],
    [558, {four:60, five:24}], [559, {four:65, five:14}], [560, {four:60, five:14}],
    [561, {four:36, five:60}], [562, {four:24, five:48}]
  ]);
  function blockType(block) { return all.get(Number(block)) || ''; }
  function unitType(unit) { return blockType(unit?.block); }
  function note(block) {
    if (!block) return '';
    const type=blockType(block);
    if (type) return `All units: ${type}.`;
    if (mixed.has(Number(block))) return 'Mixed 4-room / 5-room block. Unit-wise room types are not yet provided; left blank.';
    return 'Room-type details are not yet provided; left blank.';
  }
  window.ELUFlatTypes=Object.freeze({blockType,unitType,note});
})();
