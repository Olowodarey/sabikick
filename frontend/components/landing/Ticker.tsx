import { Fragment } from "react";

const ITEMS: readonly { text: string; strong: string }[] = [
  { text: "Daily quiz ", strong: "7pm" },
  { text: "Predict with ", strong: "confidence" },
  { text: "7-pick fantasy ", strong: "5 start + 2 subs" },
  { text: "Winners paid ", strong: "instantly" },
  { text: "Beat your ", strong: "padi" },
  { text: "From ", strong: "$0.10" },
  { text: "Skill, ", strong: "no be luck" },
];

function Sequence() {
  return (
    <>
      {ITEMS.map((item) => (
        <span key={item.strong}>
          {item.text}
          <b>{item.strong}</b>
        </span>
      ))}
    </>
  );
}

export function Ticker() {
  return (
    <div className="ticker" aria-hidden="true">
      <div className="ticker-track">
        {/* Duplicate the sequence for a seamless -50% loop */}
        {[0, 1].map((n) => (
          <Fragment key={n}>
            <Sequence />
          </Fragment>
        ))}
      </div>
    </div>
  );
}
