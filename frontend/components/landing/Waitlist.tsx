"use client";

import { useState, type FormEvent } from "react";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function Waitlist() {
  const [email, setEmail] = useState("");
  const [submitted, setSubmitted] = useState(false);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!EMAIL_RE.test(email)) return;

    // TODO: POST email to waitlist endpoint
    setSubmitted(true);
  }

  return (
    <section className="waitlist section" id="waitlist">
      <div className="wrap">
        <p className="sec-kicker">Founding players get perks</p>
        <h2 className="sec-title display">Enter the first season</h2>
        <p className="sec-sub">
          Join the waitlist and you&apos;ll be first in when we kick off — with a
          founding player badge and a head start on your streak.
        </p>
        {submitted ? (
          <p className="wl-ok" role="status">
            ✓ You&apos;re on the list! We go holla you before kickoff.
          </p>
        ) : (
          <form className="wl-form" onSubmit={handleSubmit} noValidate>
            <input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="Your email address"
              required
              aria-label="Email address"
            />
            <button className="btn" type="submit">
              Save my spot
            </button>
          </form>
        )}
        <p className="wl-note">No spam. One email when the whistle blows.</p>
      </div>
    </section>
  );
}
