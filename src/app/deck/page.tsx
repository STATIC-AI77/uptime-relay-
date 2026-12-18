const SLIDES = [
  {
    eyebrow: "Problem",
    title: "Every downtime minute burns cash",
    points: [
      "Hingna & Butibori MIDC factories lose ₹25,000/hr per stalled line",
      "OEM parts take 36–96 hours to arrive",
      "The needed part may already sit in another factory's register",
    ],
  },
  {
    eyebrow: "Economics",
    title: "₹ burn is the anchor",
    points: [
      "Live editable hourly cost and ticking loss counter",
      "Every rescue path shows ₹ saved vs OEM wait",
      "15% urgency bounty makes responders move in seconds",
    ],
  },
  {
    eyebrow: "Network",
    title: "A hyperlocal downtime exchange",
    points: [
      "Radar map of matched units across MIDC",
      "Three-tier waterfall: exact → cross-brand → local CNC fallback",
      "Ghost inventory extracted from photos, CSVs, and GST invoices",
    ],
  },
  {
    eyebrow: "Execution",
    title: "One ping, 60-second decision",
    points: [
      "Storekeeper phone gets part, bounty, and countdown",
      "Shelf photo verification in two seconds",
      "Atomic swap locks escrow, credits Factory B, raises restock PO",
    ],
  },
  {
    eyebrow: "Architecture",
    title: "Mock-first, realtime-ready",
    points: [
      "Single REST/WSS client with USE_MOCK switch",
      "Contract-typed events over BroadcastChannel or WSS",
      "Public Next.js deployment with reconnect and demo reset guards",
    ],
  },
  {
    eyebrow: "Cluster immunity",
    title: "Every swap makes MIDC stronger",
    points: [
      "Repeat breakdown tracking across factories",
      "Co-owned safety stock pools with transparent cost splits",
      "Factory Trust Score leaderboard drives participation",
    ],
  },
];

export default function DeckPage() {
  return (
    <div className="space-y-5">
      {SLIDES.map((slide, index) => (
        <article key={slide.title} className="panel flex gap-5 p-6">
          <span className="text-2xl font-bold text-white/15">0{index + 1}</span>
          <div>
            <p className="label text-accent/70">{slide.eyebrow}</p>
            <h2 className="mt-1 text-xl font-bold uppercase text-white">{slide.title}</h2>
            <ul className="mt-3 space-y-1">
              {slide.points.map((point) => (
                <li key={point} className="text-xs text-white/50">
                  — {point}
                </li>
              ))}
            </ul>
          </div>
        </article>
      ))}
    </div>
  );
}
