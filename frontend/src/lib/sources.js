export const SOURCES = {
  btp: {
    n: 1,
    label: "Bengaluru Traffic Police / OpenCity, 2021–23",
    url: "https://data.opencity.in/dataset/bengaluru-road-crashes-data",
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
  "Risk = BTP pedestrian fatalities 2021–23. Reduction = FHWA countermeasure effectiveness, combined (1 − Π(1−r)) and capped at 90%. Cost is indicative.";
