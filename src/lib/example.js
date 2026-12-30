export const EXAMPLE_NAME = 'Forecast';

export const EXAMPLE = `{
  "id": 48213,
  "station": {
    "name": "Pillar Point Harbor",
    "location": { "lat": 37.5025, "lon": -122.4822 },
    "tide-gauge": true
  },
  "issued_at": "2026-06-09T09:41:00Z",
  "summary": "Good for tide pools",
  "advisory": null,
  "tides": [
    { "time": "04:26", "height": 5.1, "kind": "high" },
    { "time": "10:12", "height": -0.8, "kind": "low", "note": "Lowest this month" },
    { "time": "17:03", "height": 4.6, "kind": "high" }
  ],
  "wind": { "speed": 9, "gust": 14.5, "from": "NW" },
  "sightings": {
    "2026-06-07": { "species": "Ochre star", "count": 12 },
    "2026-06-08": { "species": "Sea hare", "count": 3 }
  },
  "tags": ["harbor", "tide pools"]
}
`;
