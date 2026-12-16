/* Verified block-wide types and owner-supplied unit stacks, updated 16 December 2026.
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
  const stacks = new Map([
    [551, {four:[97,99], five:[91,93,95,101,103]}],
    [554, {four:[127], five:[117,119,121,123,125,129]}],
    [556, {four:[151], five:[143,145,147,149,153]}],
    [558, {four:[299,301,303,305,307], five:[]}],
    [559, {four:[215,217,219,221,223,225,227,229], five:[]}],
    [560, {four:[235,237,239,241,243,245,247,249], five:[]}],
    [561, {four:[273,275,277], five:[265,267,269,271,279]}],
    [562, {four:[255,257], five:[253,259,261,263]}]
  ]);
  function unitType(unit) {
    const block=Number(unit?.block), floor=Number(unit?.floor), number=Number(unit?.unit);
    const type=blockType(block);
    if (type) return type;
    if (block===559 && floor===1 && number===223) return ''; // No such unit.
    if (block===558 && [297,309].includes(number) && floor>=2 && floor<=13) return '5-ROOM';
    if ([559,560].includes(block)) {
      const pair=block===559 ? [213,231] : [233,251];
      if (pair.includes(number) && floor>=2 && floor<=8) return '5-ROOM';
      if (floor===1 && (block===559 ? pair.includes(number) : number===251)) return '4-ROOM';
    }
    const known=stacks.get(block);
    if (known?.four.includes(number)) return '4-ROOM';
    if (known?.five.includes(number)) return '5-ROOM';
    return '';
  }
  function formEGroups(units) {
    const grouped=new Map();
    for (const unit of units) {
      const type=unitType(unit) || 'Residential Units';
      if (!grouped.has(type)) grouped.set(type, []);
      grouped.get(type).push(unit);
    }
    const order=['4-ROOM','5-ROOM','EXECUTIVE','Residential Units'];
    return [...grouped].sort(([a],[b])=>order.indexOf(a)-order.indexOf(b))
      .map(([type, rows])=>({type, units:rows.slice().sort((a,b)=>Number(a.floor)-Number(b.floor)||Number(a.unit)-Number(b.unit))}));
  }
  function note(block) {
    if (!block) return '';
    const type=blockType(block);
    if (type) return `All units: ${type}.`;
    if (mixed.has(Number(block))) return 'Mixed 4-room / 5-room block. Verified unit types are applied; Form E lists each type on separate sheets.';
    return 'Room-type details are not yet provided; left blank.';
  }
  window.ELUFlatTypes=Object.freeze({blockType,unitType,formEGroups,note});
})();
