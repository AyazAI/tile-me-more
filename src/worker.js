// Searches one family at a time and reports the cuts it liked.
onmessage = ({ data: { fams, outline, inner } }) => {
  const stiff = firmer(inner), rough = prepare(outline, 72, stiff), fine = prepare(outline, 144, stiff);
  for (const id of fams) {
    const found = search(FAMILIES.find(f => f.id === id), outline, rough, fine);
    postMessage({ id, found: found.map(r => ({ fam: r.fam, cuts: r.cuts, phi: r.phi, score: score(r) })) });
  }
};
