// The plants a zone can use, at scale 1: radius of the crown and height in
// metres. Units that stand in a line give their length instead of a radius; they lean
// with the ground. `coat`: a closed coat of leaves, lit from outside (nodes.js); 2 if a
// solid body fills it. `stem`: how far trunks keep a walker from the axis (0.2). `file`: zones have a shape of their own under this name, grown
// after photographs of the campus; the plaza keeps the one that bears the name.
// The files are public/trees/<file or name>.bin; those with a `file`, cedar1, cedar2,
// ginkgo0, maple0, willow0, crape0, pine2, forsythia0, hedge1, hedge2, shrub3 to shrub5 and all
// at the end of the table come from campus/trees/grow.js, the others from trees/grow.js.
export const species = {
  // King cherries in full bloom: a broad old one and three of middle size.
  cherry0: { radius: 6.2, height: 9.8 }, cherry1: { radius: 4.5, height: 6.9 }, cherry2: { radius: 5, height: 7.8 }, cherry3: { radius: 4.6, height: 7.5 },
  // Bare plane trees, zelkovas in their first leaves.
  plane0: { radius: 4, height: 13, stem: 0.35, file: 'plane0-campus' }, plane1: { radius: 3.6, height: 10.6, stem: 0.3, file: 'plane1-campus' }, zelkova0: { radius: 4.4, height: 11.6, file: 'zelkova0-campus' },
  // Ginkgo before its leaves, slender.
  ginkgo0: { radius: 2.6, height: 13.4 },
  // Japanese maple with bronze leaves just unfolding; an old weeping willow in light green,
  // whose shoots hang down to 1 m above the ground.
  maple0: { radius: 2.6, height: 4.8, stem: 0.6 }, willow0: { radius: 6.5, height: 15, stem: 0.45 },
  // Crape myrtle, bare until late April, with the seeds of last year.
  crape0: { radius: 1.8, height: 4, stem: 0.9 },
  // A tall red pine, a clipped one and a young one with an umbrella crown,
  // incense cedar, a big Himalayan cedar and dawn redwood.
  pine0: { radius: 3.4, height: 10.7, file: 'pine0-campus' }, pine1: { radius: 1.3, height: 3.1 }, pine2: { radius: 2.5, height: 5.5 }, cedar0: { radius: 2.8, height: 14.9 }, cedar1: { radius: 5, height: 18, stem: 0.3 }, redwood0: { radius: 2.5, height: 16.1 },
  // Azaleas in bloom, bushes in leaf: a ball, a low mat for slopes, a trimmed row.
  hedge0: { length: 4, width: 1.6, height: 1.5, coat: 1 }, shrub0: { radius: 0.65, height: 1, coat: 1 }, shrub1: { radius: 1.45, height: 0.6, coat: 1 }, shrub2: { length: 3.1, width: 0.8, height: 0.6, coat: 1 },
  // Clipped evergreens: rows of boxwood and of spindle, a ball of boxwood, a dome and
  // an egg of juniper. Domes stand about 3.6 m apart where they form a row.
  hedge1: { length: 3.1, width: 1, height: 0.7, coat: 2 }, hedge2: { length: 3.1, width: 1.1, height: 0.95, coat: 2 }, shrub3: { radius: 0.5, height: 0.65, coat: 2 }, shrub4: { radius: 1.9, height: 2.1, coat: 2 }, shrub5: { radius: 1, height: 3.2, coat: 2 },
  // Forsythia in full bloom, a loose hedge that hangs over.
  forsythia0: { length: 3.1, width: 1.9, height: 1.6 },
  // Clipped hedges without leaves, dry azaleas, grass at the foot of a trunk.
  brush0: { length: 3.1, width: 0.75, height: 1.2 }, brush1: { length: 3.1, width: 0.55, height: 0.62 }, brush2: { length: 3.1, width: 0.6, height: 0.56 }, tuft0: { radius: 0.47, height: 0.15 },
  // Climbing roses, made to measure for the stairs beside the plaza.
  rose0: { radius: 4.5, height: 4 },
  // Which cedar: cedar0 where the crown is slender and dense down to the ground, cedar1 for a Himalayan cedar with one stem and a pointed top, cedar2 for a broad old one that forks low and has room for 13 m of level limbs, as along the sports field.
  cedar2: { radius: 6.5, height: 16, stem: 0.5 },
  // Which zelkova: zelkova0 along streets, where its crown is a narrow fan; zelkova1 for an old one with room, wider than high and closed, as before the museum. Which pine: pine3 for a tall slender one with a bare stem and few needles, pine0 for an old one with broad clouds.
  zelkova1: { radius: 6.2, height: 9.8, stem: 0.4 }, pine3: { radius: 2.1, height: 10.6 },
  // Which clipped one: pine1 for a small airy bonsai, pine4 for a garden tree of closed round pads.
  pine4: { radius: 1.45, height: 3.8, stem: 0.5, coat: 1 },
  // A column of juniper beside a door, and bare ivy: a unit on a wall, `turn` along it with the outside to the right.
  juniper0: { radius: 0.7, height: 5.1, stem: 0.5, coat: 2 }, ivy0: { length: 4, width: 0.12, height: 10 },
}
export const fileOf = name => species[name]?.file ?? name
// Pages of the card atlas beyond the first are the same pictures dyed: in the
// brown of a bare hedge, in the yellow of forsythia and in olive. Linear colours. The
// four pages after these are the second sheet (trees/flora.js) in the same dyes.
export const dyes = [[1, 1, 1], [0.5, 0.36, 0.27], [0.98, 0.72, 0.03], [1.35, 0.95, 0.9]]
// Only the shoots of juniper there take another last one: the deep green of garden trees
// that are clipped into clouds.
export const deep = [0.52, 0.6, 0.44]
