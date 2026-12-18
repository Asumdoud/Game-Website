const accessedAt = '2026-12-17'

const sourcesById = {
  earth: {
    title: 'Earth',
    publisher: 'NASA Science',
    url: 'https://science.nasa.gov/earth/facts/',
    edition: 'Page last updated: Dec 05, 2025',
  },
  moon: {
    title: 'Moon Facts',
    publisher: 'NASA Science',
    url: 'https://science.nasa.gov/moon/facts/',
    edition: 'Page last updated: Feb 12, 2026',
  },
  mars: {
    title: 'Mars Facts',
    publisher: 'NASA Science',
    url: 'https://science.nasa.gov/mars/facts/',
    edition: 'Page last updated: Jul 10, 2026',
  },
  mercury: {
    title: 'Mercury Facts',
    publisher: 'NASA Science',
    url: 'https://science.nasa.gov/mercury/facts/',
    edition: 'Page last updated: Apr 25, 2025',
  },
  venus: {
    title: 'Venus Facts',
    publisher: 'NASA Science',
    url: 'https://science.nasa.gov/venus/venus-facts/',
    edition: 'Page last updated: Nov 12, 2026',
  },
  sun: {
    title: 'Our Sun: Facts',
    publisher: 'NASA Science',
    url: 'https://science.nasa.gov/sun/facts/',
    edition: 'Page last updated: Sep 17, 2026',
  },
  jupiter: {
    title: 'Jupiter Facts',
    publisher: 'NASA Science',
    url: 'https://science.nasa.gov/jupiter/jupiter-facts/',
    edition: 'Page last updated: Oct 15, 2026',
  },
  saturn: {
    title: 'Saturn Facts',
    publisher: 'NASA Science',
    url: 'https://science.nasa.gov/saturn/facts/',
    edition: 'Page last updated: Oct 15, 2026',
  },
  uranus: {
    title: 'Uranus Facts',
    publisher: 'NASA Science',
    url: 'https://science.nasa.gov/uranus/facts/',
    edition: 'Page last updated: Oct 15, 2026',
  },
  neptune: {
    title: 'Neptune Facts',
    publisher: 'NASA Science',
    url: 'https://science.nasa.gov/neptune/neptune-facts/',
    edition: 'Page last updated: Oct 15, 2026',
  },
  nistTime: {
    title: 'NIST Guide to the SI, Appendix B.9: Factors for units listed by kind of quantity or field of science',
    publisher: 'National Institute of Standards and Technology',
    url: 'https://www.nist.gov/pml/special-publication-811/nist-guide-si-appendix-b-conversion-factors/nist-guide-si-appendix-b9',
    edition: 'NIST Special Publication 811 (2008), Appendix B.9',
  },
  nistPrefixes: {
    title: 'Metric (SI) Prefixes',
    publisher: 'National Institute of Standards and Technology',
    url: 'https://www.nist.gov/pml/owm/metric-si-prefixes',
    edition: 'Page updated: Aug 13, 2025',
  },
  nistMath: {
    title: 'NIST Digital Library of Mathematical Functions §3.12: Mathematical Constants',
    publisher: 'National Institute of Standards and Technology',
    url: 'https://dlmf.nist.gov/3.12',
    publishedAt: '2026-12-15',
  },
}

function citation(sourceId, inputs) {
  return { ...sourcesById[sourceId], accessedAt, inputs }
}

function question(record) {
  return record
}

export const FERMI_QUESTIONS = [
  question({
    id: 'earth-rotation-seconds',
    prompt: 'About how many seconds pass during one full rotation of Earth?',
    unit: 'seconds',
    category: 'time-and-space',
    tier: 'easy',
    answerExpression: '23.9 * 3600',
    answer: 86040,
    derivation: [
      'NASA gives the length of an Earth day as 23.9 hours.',
      'NIST gives 3,600 seconds per hour.',
      '23.9 × 3,600 = 86,040 seconds.',
    ],
    sources: [
      citation('earth', [{ label: 'Length of day', value: 23.9, unit: 'hours' }]),
      citation('nistTime', [{ label: 'Seconds per hour', value: 3600, unit: 'seconds/hour' }]),
    ],
  }),
  question({
    id: 'earth-moon-round-trip',
    prompt: 'How many kilometers would a direct out-and-back trip between Earth and the Moon cover?',
    unit: 'kilometers',
    category: 'spaceflight',
    tier: 'easy',
    answerExpression: '384400 * 2',
    answer: 768800,
    derivation: [
      'NASA reports the Moon is an average of 384,400 km from Earth.',
      'A direct return trip covers that one-way distance twice.',
      '384,400 × 2 = 768,800 km.',
    ],
    sources: [
      citation('moon', [{ label: 'Average Earth-Moon distance', value: 384400, unit: 'kilometers' }]),
    ],
  }),
  question({
    id: 'mars-canyon-length-meters',
    prompt: 'If a map displayed the full length of Mars’s Valles Marineris in meters, what number would it show?',
    unit: 'meters',
    category: 'planetary-geology',
    tier: 'easy',
    answerExpression: '3870 * 1000',
    answer: 3870000,
    derivation: [
      'NASA gives Valles Marineris a length of about 3,870 km.',
      'The SI prefix kilo means 1,000 base units.',
      '3,870 × 1,000 = 3,870,000 m.',
    ],
    sources: [
      citation('mars', [{ label: 'Valles Marineris length', value: 3870, unit: 'kilometers' }]),
      citation('nistPrefixes', [{ label: 'Kilo prefix factor', value: 1000, unit: 'base units per kilo-unit' }]),
    ],
  }),
  question({
    id: 'mercury-orbital-speed-meters-per-second',
    prompt: 'What is Mercury’s near-Sun orbital speed in meters per second?',
    unit: 'meters per second',
    category: 'planetary-motion',
    tier: 'easy',
    answerExpression: '47 * 1000',
    answer: 47000,
    derivation: [
      'NASA reports Mercury travels through space at nearly 47 km/s.',
      'One kilometer is 1,000 meters.',
      '47 × 1,000 = 47,000 m/s.',
    ],
    sources: [
      citation('mercury', [{ label: 'Approximate orbital speed', value: 47, unit: 'kilometers per second' }]),
      citation('nistPrefixes', [{ label: 'Kilo prefix factor', value: 1000, unit: 'meters per kilometer' }]),
    ],
  }),
  question({
    id: 'venus-year-hours',
    prompt: 'How many hours long is one Venus year, measured in Earth hours?',
    unit: 'hours',
    category: 'planetary-time',
    tier: 'easy',
    answerExpression: '225 * 86400 / 3600',
    answer: 5400,
    derivation: [
      'NASA gives a Venus year as 225 Earth days.',
      'NIST defines a day as 86,400 seconds and an hour as 3,600 seconds.',
      '225 × 86,400 ÷ 3,600 = 5,400 Earth hours.',
    ],
    sources: [
      citation('venus', [{ label: 'Venus orbital period', value: 225, unit: 'Earth days' }]),
      citation('nistTime', [
        { label: 'Seconds per day', value: 86400, unit: 'seconds/day' },
        { label: 'Seconds per hour', value: 3600, unit: 'seconds/hour' },
      ]),
    ],
  }),
  question({
    id: 'jupiter-day-minutes',
    prompt: 'How many minutes are in one Jupiter day?',
    unit: 'minutes',
    category: 'planetary-time',
    tier: 'easy',
    answerExpression: '9.9 * 3600 / 60',
    answer: 594,
    derivation: [
      'NASA gives Jupiter’s rotation period as about 9.9 hours.',
      'NIST gives 3,600 seconds per hour and 60 seconds per minute.',
      '9.9 × 3,600 ÷ 60 = 594 minutes.',
    ],
    sources: [
      citation('jupiter', [{ label: 'Length of day', value: 9.9, unit: 'hours' }]),
      citation('nistTime', [
        { label: 'Seconds per hour', value: 3600, unit: 'seconds/hour' },
        { label: 'Seconds per minute', value: 60, unit: 'seconds/minute' },
      ]),
    ],
  }),
  question({
    id: 'sun-radius-meters',
    prompt: 'About how many meters is the Sun’s radius?',
    unit: 'meters',
    category: 'stellar-scale',
    tier: 'easy',
    answerExpression: '700000 * 1000',
    answer: 700000000,
    derivation: [
      'NASA gives the Sun a radius of about 700,000 km.',
      'One kilometer is 1,000 meters.',
      '700,000 × 1,000 = 700,000,000 m.',
    ],
    sources: [
      citation('sun', [{ label: 'Approximate solar radius', value: 700000, unit: 'kilometers' }]),
      citation('nistPrefixes', [{ label: 'Kilo prefix factor', value: 1000, unit: 'meters per kilometer' }]),
    ],
  }),
  question({
    id: 'uranus-diameter-meters',
    prompt: 'About how many meters wide is Uranus at its equator?',
    unit: 'meters',
    category: 'planetary-scale',
    tier: 'easy',
    answerExpression: '51118 * 1000',
    answer: 51118000,
    derivation: [
      'NASA lists Uranus’s equatorial diameter as 51,118 km.',
      'One kilometer is 1,000 meters.',
      '51,118 × 1,000 = 51,118,000 m.',
    ],
    sources: [
      citation('uranus', [{ label: 'Equatorial diameter', value: 51118, unit: 'kilometers' }]),
      citation('nistPrefixes', [{ label: 'Kilo prefix factor', value: 1000, unit: 'meters per kilometer' }]),
    ],
  }),
  question({
    id: 'saturn-rings-extent-meters',
    prompt: 'How many meters from Saturn’s center does the outer reach of its ring system extend?',
    unit: 'meters',
    category: 'planetary-rings',
    tier: 'easy',
    answerExpression: '282000 * 1000',
    answer: 282000000,
    derivation: [
      'NASA says Saturn’s ring system extends up to 282,000 km from the planet.',
      'One kilometer is 1,000 meters.',
      '282,000 × 1,000 = 282,000,000 m.',
    ],
    sources: [
      citation('saturn', [{ label: 'Maximum ring-system extent from planet', value: 282000, unit: 'kilometers' }]),
      citation('nistPrefixes', [{ label: 'Kilo prefix factor', value: 1000, unit: 'meters per kilometer' }]),
    ],
  }),
  question({
    id: 'neptune-sunlight-travel-seconds',
    prompt: 'How many seconds does sunlight take to travel from the Sun to Neptune?',
    unit: 'seconds',
    category: 'light-and-space',
    tier: 'easy',
    answerExpression: '4 * 3600',
    answer: 14400,
    derivation: [
      'NASA gives the one-way sunlight travel time to Neptune as about 4 hours.',
      'NIST gives 3,600 seconds per hour.',
      '4 × 3,600 = 14,400 seconds.',
    ],
    sources: [
      citation('neptune', [{ label: 'One-way sunlight travel time', value: 4, unit: 'hours' }]),
      citation('nistTime', [{ label: 'Seconds per hour', value: 3600, unit: 'seconds/hour' }]),
    ],
  }),

  question({
    id: 'moon-gap-earth-diameters',
    prompt: 'About how many Earth diameters fit across the average gap between Earth and the Moon?',
    unit: 'Earth diameters',
    category: 'comparative-planetary-scale',
    tier: 'medium',
    answerExpression: '384400 / 12756',
    answer: 30.134838507369082,
    derivation: [
      'NASA gives the average Earth-Moon distance as 384,400 km and Earth’s equatorial diameter as 12,756 km.',
      'Divide the gap by one Earth diameter: 384,400 ÷ 12,756 ≈ 30.13.',
      'The average gap spans about 30 Earth diameters.',
    ],
    sources: [
      citation('moon', [{ label: 'Average Earth-Moon distance', value: 384400, unit: 'kilometers' }]),
      citation('earth', [{ label: 'Equatorial diameter', value: 12756, unit: 'kilometers' }]),
    ],
  }),
  question({
    id: 'earth-mars-orbit-gap',
    prompt: 'If Earth’s and Mars’s paths around the Sun were circular, about how far apart would their average orbital radii be?',
    unit: 'kilometers',
    category: 'orbital-mechanics',
    tier: 'medium',
    answerExpression: '228000000 - 150196428',
    answer: 77803572,
    derivation: [
      'NASA lists Mars’s average distance from the Sun as 228,000,000 km and Earth’s as 150,196,428 km.',
      'Subtract the average orbital radii: 228,000,000 − 150,196,428 = 77,803,572 km.',
    ],
    sources: [
      citation('mars', [{ label: 'Average distance from Sun', value: 228000000, unit: 'kilometers' }]),
      citation('earth', [{ label: 'Distance from Sun', value: 150196428, unit: 'kilometers' }]),
    ],
  }),
  question({
    id: 'sun-earth-diameter-ratio',
    prompt: 'About how many Earth diameters would fit across the Sun?',
    unit: 'Earth diameters',
    category: 'comparative-planetary-scale',
    tier: 'medium',
    answerExpression: '1400000 / 12756',
    answer: 109.75227343994983,
    derivation: [
      'NASA gives the Sun’s diameter as about 1,400,000 km and Earth’s equatorial diameter as 12,756 km.',
      'Divide the solar diameter by Earth’s: 1,400,000 ÷ 12,756 ≈ 109.75.',
    ],
    sources: [
      citation('sun', [{ label: 'Approximate diameter', value: 1400000, unit: 'kilometers' }]),
      citation('earth', [{ label: 'Equatorial diameter', value: 12756, unit: 'kilometers' }]),
    ],
  }),
  question({
    id: 'venus-earth-distance-span',
    prompt: 'Across the closest and farthest configurations, how much can the Earth-Venus separation span?',
    unit: 'kilometers',
    category: 'planetary-orbits',
    tier: 'medium',
    answerExpression: '261000000 - 38000000',
    answer: 223000000,
    derivation: [
      'NASA gives the nearest Earth-Venus distance as about 38,000,000 km and the maximum separation as about 261,000,000 km.',
      'Subtract the minimum from the maximum: 261,000,000 − 38,000,000 = 223,000,000 km.',
    ],
    sources: [
      citation('venus', [
        { label: 'Nearest distance to Earth', value: 38000000, unit: 'kilometers' },
        { label: 'Maximum distance from Earth', value: 261000000, unit: 'kilometers' },
      ]),
    ],
  }),
  question({
    id: 'valles-marineris-length-width',
    prompt: 'How many maximum-width spans of Valles Marineris would fit along its full length?',
    unit: 'widths',
    category: 'planetary-geology',
    tier: 'medium',
    answerExpression: '3870 / 600',
    answer: 6.45,
    derivation: [
      'NASA gives the canyon system a length of about 3,870 km and a maximum width of about 600 km.',
      'Divide length by maximum width: 3,870 ÷ 600 = 6.45.',
    ],
    sources: [
      citation('mars', [
        { label: 'Valles Marineris length', value: 3870, unit: 'kilometers' },
        { label: 'Valles Marineris maximum width', value: 600, unit: 'kilometers' },
      ]),
    ],
  }),
  question({
    id: 'saturn-ring-span-planet-diameters',
    prompt: 'Using NASA’s stated maximum reach of Saturn’s rings from the planet, about how many Saturn diameters does that distance equal?',
    unit: 'Saturn diameters of radial reach',
    category: 'planetary-rings',
    tier: 'medium',
    answerExpression: '282000 / 120500',
    answer: 2.340248962655602,
    derivation: [
      'NASA gives Saturn’s diameter as about 120,500 km and says its ring system extends up to 282,000 km from the planet.',
      'Divide the cited reach by Saturn’s diameter: 282,000 ÷ 120,500 ≈ 2.34 Saturn diameters.',
    ],
    sources: [
      citation('saturn', [
        { label: 'Equatorial diameter', value: 120500, unit: 'kilometers' },
        { label: 'Maximum ring-system extent from planet', value: 282000, unit: 'kilometers' },
      ]),
    ],
  }),
  question({
    id: 'neptune-earth-wind-speed-ratio',
    prompt: 'About how many times faster are Neptune’s strongest quoted winds than Earth’s strongest quoted winds?',
    unit: 'times Earth wind speed',
    category: 'planetary-atmospheres',
    tier: 'medium',
    answerExpression: '2000 / 400',
    answer: 5,
    derivation: [
      'NASA reports Neptune winds above 2,000 km/h and Earth’s strongest winds at about 400 km/h.',
      'Divide the speeds: 2,000 ÷ 400 = 5.',
    ],
    sources: [
      citation('neptune', [
        { label: 'Neptune wind speed', value: 2000, unit: 'kilometers per hour' },
        { label: 'Earth strongest wind speed comparison', value: 400, unit: 'kilometers per hour' },
      ]),
    ],
  }),
  question({
    id: 'mars-year-earth-years',
    prompt: 'How many Earth years long is a Mars year?',
    unit: 'Earth years',
    category: 'planetary-time',
    tier: 'medium',
    answerExpression: '687 / 365.25',
    answer: 1.8809034907597535,
    derivation: [
      'NASA gives a Mars year as 687 Earth days and an Earth year as 365.25 days.',
      'Divide the durations: 687 ÷ 365.25 ≈ 1.88 Earth years.',
    ],
    sources: [
      citation('mars', [{ label: 'Mars orbital period', value: 687, unit: 'Earth days' }]),
      citation('earth', [{ label: 'Length of year', value: 365.25, unit: 'days' }]),
    ],
  }),
  question({
    id: 'uranus-neptune-year-difference',
    prompt: 'How many Earth days longer is one Neptune year than one Uranus year?',
    unit: 'Earth days',
    category: 'planetary-time',
    tier: 'medium',
    answerExpression: '60190 - 30687',
    answer: 29503,
    derivation: [
      'NASA gives Neptune’s orbital period as 60,190 Earth days and Uranus’s as 30,687 Earth days.',
      'Subtract: 60,190 − 30,687 = 29,503 Earth days.',
    ],
    sources: [
      citation('neptune', [{ label: 'Orbital period', value: 60190, unit: 'Earth days' }]),
      citation('uranus', [{ label: 'Orbital period', value: 30687, unit: 'Earth days' }]),
    ],
  }),
  question({
    id: 'mercury-solar-day-orbital-years',
    prompt: 'How many Mercury orbital years pass during one Mercury solar day?',
    unit: 'Mercury orbital years',
    category: 'planetary-time',
    tier: 'medium',
    answerExpression: '176 / 88',
    answer: 2,
    derivation: [
      'NASA gives Mercury’s solar day as 176 Earth days and its orbital year as 88 Earth days.',
      'Divide the solar-day duration by the orbital period: 176 ÷ 88 = 2.',
    ],
    sources: [
      citation('mercury', [
        { label: 'Solar-day duration', value: 176, unit: 'Earth days' },
        { label: 'Orbital period', value: 88, unit: 'Earth days' },
      ]),
    ],
  }),

  question({
    id: 'earth-ocean-surface-area',
    prompt: 'Approximating Earth as a sphere, what surface area is covered by the global ocean?',
    unit: 'square kilometers',
    category: 'planetary-geometry',
    tier: 'hard',
    answerExpression: '3.14159265358979 * 12756 * 12756 * 0.71',
    answer: 362942012.0909927,
    derivation: [
      'NASA gives Earth’s equatorial diameter as 12,756 km and says the global ocean covers about 71% of Earth’s surface.',
      'For a sphere, surface area is π × diameter²; use π ≈ 3.14159265358979 from NIST.',
      '3.14159265358979 × 12,756² × 0.71 ≈ 362,942,012 km².',
    ],
    sources: [
      citation('earth', [
        { label: 'Equatorial diameter', value: 12756, unit: 'kilometers' },
        { label: 'Global-ocean share of planetary surface', value: 0.71, unit: 'fraction of surface area' },
      ]),
      citation('nistMath', [{ label: 'π, truncated decimal value', value: 3.14159265358979, unit: 'dimensionless' }]),
    ],
  }),
  question({
    id: 'earth-ocean-volume',
    prompt: 'Using Earth’s ocean coverage and average ocean depth, about how many cubic kilometers of water would a simple area-times-depth model give?',
    unit: 'cubic kilometers',
    category: 'planetary-oceanography',
    tier: 'hard',
    answerExpression: '3.14159265358979 * 12756 * 12756 * 0.71 * 3.6',
    answer: 1306591243.5275738,
    derivation: [
      'NASA gives Earth’s equatorial diameter as 12,756 km, global-ocean coverage as 71%, and average ocean depth as about 3.6 km.',
      'Approximate the ocean area as 0.71 × π × diameter², with π ≈ 3.14159265358979 from NIST.',
      'Multiply that area by mean depth: 0.71 × π × 12,756² × 3.6 ≈ 1,306,591,244 km³.',
      'This is a broad area-times-mean-depth estimate, not a bathymetric volume measurement.',
    ],
    sources: [
      citation('earth', [
        { label: 'Equatorial diameter', value: 12756, unit: 'kilometers' },
        { label: 'Global-ocean share of planetary surface', value: 0.71, unit: 'fraction of surface area' },
        { label: 'Average global-ocean depth', value: 3.6, unit: 'kilometers' },
      ]),
      citation('nistMath', [{ label: 'π, truncated decimal value', value: 3.14159265358979, unit: 'dimensionless' }]),
    ],
  }),
  question({
    id: 'earth-solar-orbit-circumference',
    prompt: 'If Earth’s orbit were circular at its average distance from the Sun, roughly how many kilometers would one orbit cover?',
    unit: 'kilometers',
    category: 'orbital-mechanics',
    tier: 'hard',
    answerExpression: '2 * 3.14159265358979 * 150196428',
    answer: 943711989.6004556,
    derivation: [
      'NASA lists Earth’s distance from the Sun as 150,196,428 km.',
      'Approximate the orbit as a circle: circumference = 2 × π × radius, using π ≈ 3.14159265358979 from NIST.',
      '2 × π × 150,196,428 ≈ 943,711,990 km per orbit.',
    ],
    sources: [
      citation('earth', [{ label: 'Distance from Sun', value: 150196428, unit: 'kilometers' }]),
      citation('nistMath', [{ label: 'π, truncated decimal value', value: 3.14159265358979, unit: 'dimensionless' }]),
    ],
  }),
  question({
    id: 'earth-spherical-volume',
    prompt: 'Treating Earth as a sphere, approximately how many cubic kilometers of volume does it contain?',
    unit: 'cubic kilometers',
    category: 'planetary-geometry',
    tier: 'hard',
    answerExpression: '3.14159265358979 * 12756 * 12756 * 12756 / 6',
    answer: 1086781292542.8881,
    derivation: [
      'NASA gives Earth’s equatorial diameter as 12,756 km.',
      'A sphere’s volume from its diameter D is πD³/6; use π ≈ 3.14159265358979 from NIST.',
      'π × 12,756³ ÷ 6 ≈ 1,086,781,292,543 km³.',
    ],
    sources: [
      citation('earth', [{ label: 'Equatorial diameter', value: 12756, unit: 'kilometers' }]),
      citation('nistMath', [{ label: 'π, truncated decimal value', value: 3.14159265358979, unit: 'dimensionless' }]),
    ],
  }),
  question({
    id: 'mars-earth-volume-ratio',
    prompt: 'If both Mars and Earth were perfect spheres, what fraction of Earth’s volume would Mars occupy?',
    unit: 'fraction of Earth volume',
    category: 'comparative-planetary-scale',
    tier: 'hard',
    answerExpression: '(3390 / (12756 / 2)) * (3390 / (12756 / 2)) * (3390 / (12756 / 2))',
    answer: 0.15015698858902002,
    derivation: [
      'NASA gives Mars’s radius as 3,390 km and Earth’s diameter as 12,756 km, so Earth’s radius is 12,756 ÷ 2 = 6,378 km.',
      'Sphere volume scales with the cube of radius, so the volume ratio is (3,390 ÷ 6,378)³.',
      '(3,390 ÷ 6,378)³ ≈ 0.1502, or about 15% of Earth’s volume.',
    ],
    sources: [
      citation('mars', [{ label: 'Radius', value: 3390, unit: 'kilometers' }]),
      citation('earth', [{ label: 'Equatorial diameter', value: 12756, unit: 'kilometers' }]),
    ],
  }),
  question({
    id: 'jupiter-earth-volume-ratio',
    prompt: 'Approximating both planets as spheres, about how many Earth volumes fit inside Jupiter?',
    unit: 'Earth volumes',
    category: 'comparative-planetary-scale',
    tier: 'hard',
    answerExpression: '(69911 / (12756 / 2)) * (69911 / (12756 / 2)) * (69911 / (12756 / 2))',
    answer: 1316.9915792260222,
    derivation: [
      'NASA gives Jupiter’s radius as 69,911 km and Earth’s diameter as 12,756 km, so Earth’s radius is 6,378 km.',
      'For spheres, the volume ratio is the cube of the radius ratio.',
      '(69,911 ÷ 6,378)³ ≈ 1,317 Earth volumes.',
    ],
    sources: [
      citation('jupiter', [{ label: 'Radius', value: 69911, unit: 'kilometers' }]),
      citation('earth', [{ label: 'Equatorial diameter', value: 12756, unit: 'kilometers' }]),
    ],
  }),
  question({
    id: 'sun-earth-volume-ratio',
    prompt: 'Using spherical shapes, about how many Earth volumes would fit inside the Sun?',
    unit: 'Earth volumes',
    category: 'comparative-stellar-scale',
    tier: 'hard',
    answerExpression: '(700000 / (12756 / 2)) * (700000 / (12756 / 2)) * (700000 / (12756 / 2))',
    answer: 1322027.7622556072,
    derivation: [
      'NASA gives the Sun’s radius as about 700,000 km and Earth’s diameter as 12,756 km, so Earth’s radius is 6,378 km.',
      'For spheres, divide the radii and cube the ratio.',
      '(700,000 ÷ 6,378)³ ≈ 1,322,028 Earth volumes.',
    ],
    sources: [
      citation('sun', [{ label: 'Approximate radius', value: 700000, unit: 'kilometers' }]),
      citation('earth', [{ label: 'Equatorial diameter', value: 12756, unit: 'kilometers' }]),
    ],
  }),
  question({
    id: 'valles-marineris-bounding-volume',
    prompt: 'If Valles Marineris were replaced by a rectangular box using its full length, maximum width, and deepest quoted depth, what volume would that box have?',
    unit: 'cubic kilometers',
    category: 'planetary-geology',
    tier: 'hard',
    answerExpression: '3870 * 600 * 9.3',
    answer: 21594600,
    derivation: [
      'NASA gives Valles Marineris a length of about 3,870 km, maximum width of about 600 km, and deepest point of about 9.3 km.',
      'A rectangular bounding box has volume length × width × depth.',
      '3,870 × 600 × 9.3 = 21,594,600 km³.',
      'This deliberately idealized bounding-box figure is not the canyon’s actual excavated volume.',
    ],
    sources: [
      citation('mars', [
        { label: 'Valles Marineris length', value: 3870, unit: 'kilometers' },
        { label: 'Valles Marineris maximum width', value: 600, unit: 'kilometers' },
        { label: 'Valles Marineris maximum depth', value: 9.3, unit: 'kilometers' },
      ]),
    ],
  }),
  question({
    id: 'sun-galactic-orbit-distance',
    prompt: 'At its stated average galactic speed, about how many kilometers would the Sun travel during one orbit around the Milky Way?',
    unit: 'kilometers',
    category: 'galactic-scale',
    tier: 'hard',
    answerExpression: '720000 * 230000000 * 365.25 * 86400 / 3600',
    answer: 1451649600000000000,
    derivation: [
      'NASA gives the solar system’s average galactic velocity as 720,000 km/h and one orbit around the Milky Way as about 230 million Earth years.',
      'NASA gives an Earth year as 365.25 days; NIST gives 86,400 seconds per day and 3,600 seconds per hour.',
      '720,000 × 230,000,000 × 365.25 × 86,400 ÷ 3,600 ≈ 1.45165 × 10^18 km.',
    ],
    sources: [
      citation('sun', [
        { label: 'Solar-system average galactic velocity', value: 720000, unit: 'kilometers per hour' },
        { label: 'Solar orbit period around Milky Way', value: 230000000, unit: 'Earth years' },
      ]),
      citation('earth', [{ label: 'Length of year', value: 365.25, unit: 'days' }]),
      citation('nistTime', [
        { label: 'Seconds per day', value: 86400, unit: 'seconds/day' },
        { label: 'Seconds per hour', value: 3600, unit: 'seconds/hour' },
      ]),
    ],
  }),
  question({
    id: 'moon-light-travel-time',
    prompt: 'Using NASA’s Earth-Sun distance and sunlight travel time as a speed reference, roughly how many seconds does light need to cross the average Earth-Moon gap?',
    unit: 'seconds',
    category: 'light-and-space',
    tier: 'hard',
    answerExpression: '384400 * (8.350022 * 60) / 150196428',
    answer: 1.2822202896063546,
    derivation: [
      'NASA gives an average Earth-Moon distance of 384,400 km, an Earth-Sun distance of 150,196,428 km, and a one-way sunlight time to Earth of 8.350022 minutes.',
      'Convert the Sun light-time to seconds: 8.350022 × 60 = 501.00132 s.',
      'Scale by the distance ratio: 384,400 × 501.00132 ÷ 150,196,428 ≈ 1.282 s.',
    ],
    sources: [
      citation('moon', [{ label: 'Average Earth-Moon distance', value: 384400, unit: 'kilometers' }]),
      citation('earth', [
        { label: 'Distance from Sun', value: 150196428, unit: 'kilometers' },
        { label: 'One-way light time to Sun', value: 8.350022, unit: 'minutes' },
      ]),
      citation('nistTime', [{ label: 'Seconds per minute', value: 60, unit: 'seconds/minute' }]),
    ],
  }),
]
