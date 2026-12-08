export const SOURCES = {
  btp: {
    n: 1,
    label: "BTP 2023 blackspot crash-fatality ranking (all road users, via News Karnataka) — primary OpenCity dataset not browsable (bot-check wall)",
    url: "https://newskarnataka.com/bengaluru/bengalurus-road-safety-crisis-north-division-leads-in-fatalities/28022025/",
  },
  ncrb: {
    n: 2,
    label: "NCRB, Accidental Deaths & Suicides in India 2023",
    url: "https://www.thenewsminute.com/karnataka/292-pedestrian-deaths-in-bengaluru-highest-in-2023-ncrb",
  },
  fhwa: {
    n: 3,
    label: "FHWA, Countermeasure effectiveness (US-derived — calibrate for India)",
    url: "https://highways.dot.gov/safety/pedestrian-bicyclist/safety-tools/toolbox-countermeasures-and-their-potential-effectiveness",
  },
  cost: {
    n: 4,
    label: "Indicative cost — anchored to Bengaluru projects; BBMP Schedule of Rates pending",
    url: null,
  },
};

export const METHOD_NOTE =
  "Risk = BTP blackspot crash-fatality count (all road users, 2023 ranking — not confirmed pedestrian-specific; 5 of 8 spots are unverified estimates, see each location's fatality source note). Reduction = FHWA countermeasure effectiveness, combined (1 − Π(1−r)) and capped at 90%. Cost is indicative.";
