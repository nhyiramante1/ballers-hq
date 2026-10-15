"use client";

import { useEffect, useRef, useState } from "react";
import "./reveal-preview.css";

export type RevealDesign = "a" | "b" | "c";
export type RevealAssets = Record<`${RevealDesign}-${"podium" | "personal"}`, string>;
type Screen = "match" | "home" | "raters";
type RevealState = "revealed" | "short" | "pending" | "expired";

const designs: { id: RevealDesign; name: string; detail: string }[] = [
  { id: "a", name: "Matchday podium", detail: "Classic steps · green rating" },
  { id: "b", name: "Player cards", detail: "Light cards · separate players" },
  { id: "c", name: "Floodlit stats", detail: "Dark steps · aligned ratings" },
];

export function previewVisibility(state: RevealState) {
  return {
    podium: state !== "pending",
    personal: state === "revealed" || state === "expired",
    homeNotice: state === "revealed" || state === "short",
  };
}

export function RevealPreview({ assets }: { assets: RevealAssets }) {
  const [podiumDesign, setPodiumDesign] = useState<RevealDesign>("a");
  const [personalDesign, setPersonalDesign] = useState<RevealDesign>("a");
  const [screen, setScreen] = useState<Screen>("match");
  const [state, setState] = useState<RevealState>("revealed");
  const [theme, setTheme] = useState("dark");
  const [width, setWidth] = useState("phone");
  const [image, setImage] = useState<"podium" | "personal" | null>(null);
  const [notice, setNotice] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const visibility = previewVisibility(state);
  const imageKey = `${image === "personal" ? personalDesign : podiumDesign}-${image ?? "podium"}` as keyof RevealAssets;

  useEffect(() => {
    if (image) dialog.current?.showModal();
  }, [image]);

  function navigate(next: Screen) {
    setScreen(next);
    setNotice("");
  }

  async function share(kind: "podium" | "personal") {
    const design = kind === "podium" ? podiumDesign : personalDesign;
    const key = `${design}-${kind}` as keyof RevealAssets;
    try {
      const response = await fetch(assets[key]);
      if (!response.ok) throw new Error("Image unavailable");
      const file = new File([await response.blob()], `ballers-${key}.png`, { type: "image/png" });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file] });
        setNotice("Image shared.");
      } else {
        const link = document.createElement("a");
        link.href = assets[key];
        link.download = file.name;
        link.click();
        setNotice("Image downloaded. You can send the PNG in any chat.");
      }
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;
      setNotice("Could not share this image. Open it and use Download PNG instead.");
    }
  }

  function poster(kind: "podium" | "personal") {
    const design = kind === "podium" ? podiumDesign : personalDesign;
    return (
      <button className="rp-poster" onClick={() => setImage(kind)} aria-label={`Open ${kind} image full size`}>
        <img src={assets[`${design}-${kind}`]} width="1080" height="1350" alt={kind === "podium" ? `${design.toUpperCase()} podium: Marcus first, Theo second, Riley third, with day and current ratings` : `${design.toUpperCase()} personal card: Alex, 7.4 out of 10 from four teammates, current 6.9`} />
      </button>
    );
  }

  function personal() {
    if (!visibility.personal) {
      return <div className="rp-empty"><strong>{state === "pending" ? "Ratings are still sealed" : "Not enough teammates rated you this time (2 of 3 needed)"}</strong><p>{state === "pending" ? "Your rating and the podium will appear after the reveal." : "Your current overall stays 6.9. No personal rating image is available."}</p></div>;
    }
    return <section className="rp-section"><h2>Your rating</h2>{poster("personal")}<button className="rp-primary" onClick={() => void share("personal")}>Share my rating</button><button className="rp-secondary" onClick={() => navigate("raters")}>See who rated you →</button></section>;
  }

  return (
    <div className="rp-workbench">
      <header className="rp-intro"><span className="rp-kicker">BALLERS HQ / HANDS-ON BUILD</span><h1>Try the three reveals.</h1><p>Switch a design, scroll the match, open Home, and share the actual images. All names and scores are fictional. This is an isolated preview, not your live account.</p></header>
      <div className="rp-workspace">
        <aside className="rp-controls" aria-label="Preview controls">
          <fieldset><legend>1. Try a complete design</legend><div className="rp-designs">{designs.map(design => <button key={design.id} aria-pressed={podiumDesign === design.id && personalDesign === design.id} onClick={() => { setPodiumDesign(design.id); setPersonalDesign(design.id); setImage(null); }}><span className="rp-letter">{design.id.toUpperCase()}</span><span><strong>{design.name}</strong><small>{design.detail}</small></span></button>)}</div></fieldset>
          <fieldset className="rp-mix"><legend>Or mix the two cards</legend><label>Podium<select value={podiumDesign} onChange={event => setPodiumDesign(event.target.value as RevealDesign)}>{designs.map(design => <option key={design.id} value={design.id}>{design.id.toUpperCase()} · {design.name}</option>)}</select></label><label>Personal card<select value={personalDesign} onChange={event => setPersonalDesign(event.target.value as RevealDesign)}>{designs.map(design => <option key={design.id} value={design.id}>{design.id.toUpperCase()} · {design.name}</option>)}</select></label></fieldset>
          <fieldset><legend>2. Inspect the states</legend><label>Reveal state<select value={state} onChange={event => { setState(event.target.value as RevealState); setImage(null); setNotice(""); }}>{[["revealed", "Revealed · 4 teammates"], ["short", "Below threshold · 2 of 3"], ["pending", "Before the reveal"], ["expired", "Revealed · after 48 hours"]].map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label><label>App appearance<select value={theme} onChange={event => setTheme(event.target.value)}><option value="dark">Dark</option><option value="light">Light</option></select></label><label>Viewport<select value={width} onChange={event => setWidth(event.target.value)}><option value="phone">Phone · 390 px</option><option value="wide">Wide · 760 px</option></select></label></fieldset>
          <div className="rp-help"><strong>What to try</strong><ol><li>Switch A, B, C on the same screen.</li><li>Tap a card to inspect its full image.</li><li>Try Share my rating and See who rated you.</li><li>Open Home, then View reveal.</li><li>Try below-threshold and 48-hour states.</li></ol><p>Cards reuse the six rendered designs. Navigation and image sharing work; database ranking, authentication and live match integration are not connected.</p></div>
        </aside>
        <div className="rp-stage">
          <div className="rp-screen-switch" role="group" aria-label="Preview screen"><button aria-pressed={screen === "home"} onClick={() => navigate("home")}>Home</button><button aria-pressed={screen !== "home"} onClick={() => navigate("match")}>Finished match</button></div>
          <div className={`rp-device rp-${width}`} data-theme={theme}>
            <header className="rp-app-header"><span className="rp-ball">◈</span><strong>BALLERS HQ</strong><span className="rp-avatar">AP</span></header>
            <main className="rp-app-content">
              {screen === "home" ? <>
                <div className="rp-page-title"><span className="rp-muted">THURSDAY, OCTOBER 15</span><h2>Hey, Alex.</h2><p>Good game. Here’s how it went.</p></div>
                {visibility.homeNotice && <section className="rp-home-notice"><span className="rp-tag">THE REVEAL</span><h3>{visibility.personal ? "Your rating is in" : "The match reveal is in"}</h3>{visibility.personal ? <><div className="rp-home-number">7.4 <span>/ 10</span></div><p>From 4 teammates · Current 6.9</p></> : <p>Not enough teammates rated you this time (2 of 3 needed)</p>}<p className="rp-muted">EZ DUB · Jama Black Stars 3–1 Caucasian Invasion</p><button className="rp-primary" onClick={() => navigate("match")}>View reveal →</button></section>}
                <section className="rp-section"><h3>Recent match</h3><button className="rp-recent" onClick={() => navigate("match")}><span><strong>EZ DUB</strong><small>Thu 15 Oct · Phi Chi</small></span><b>3–1 →</b></button></section>
                <section className="rp-empty"><strong>No upcoming matches</strong><p>Your next match will show up here.</p></section>
              </> : screen === "raters" && visibility.personal ? <>
                <button className="rp-back" onClick={() => navigate("match")}>← Back to match</button><div className="rp-page-title"><h2>Who rated you</h2><p>EZ DUB · Your rating 7.4 / 10</p></div><div className="rp-empty"><strong>From 4 teammates</strong><p>You can see who rated you, never the score each person gave.</p></div>{["Marcus Hale", "Theo Brandt", "Riley Chen", "Jordan Brooks"].map(name => <div className="rp-person" key={name}><span className="rp-avatar">{name.split(" ").map(part => part[0]).join("")}</span><strong>{name}</strong><span className="rp-muted">Rated you</span></div>)}
              </> : <>
                <button className="rp-back" onClick={() => navigate("home")}>← Home</button>
                <section className="rp-section rp-reveal"><div className="rp-section-heading"><h2>{visibility.podium ? "The reveal" : "Reveal pending"}</h2><span className="rp-tag">{visibility.podium ? "REVEALED" : "SEALED"}</span></div>{visibility.podium && <>{poster("podium")}<button className="rp-primary" onClick={() => void share("podium")}>Share podium</button></>}</section>
                {personal()}
                <section className="rp-match-info"><div className="rp-section-heading"><h2>EZ DUB</h2><span className="rp-tag">FINAL</span></div><p className="rp-score">Jama Black Stars <b>3–1</b><br />Caucasian Invasion</p><p className="rp-muted">Thu 15 Oct · 5:00 PM · Phi Chi</p></section>
                <section className="rp-section"><h3>Lineup <span className="rp-muted">· 13 played</span></h3>{["Alex Parker", "Marcus Hale", "Theo Brandt", "Riley Chen", "Jordan Brooks"].map((name, index) => <div className="rp-person" key={name}><span className="rp-avatar">{name.split(" ").map(part => part[0]).join("")}</span><strong>{name}{index === 0 ? " (you)" : ""}</strong><span className="rp-played">Played</span></div>)}<p className="rp-muted rp-rest">+ 8 teammates</p></section>
                <section className="rp-empty"><strong>You have rated your teammates.</strong><p>{state === "pending" ? "Ratings stay private until the reveal." : "Thanks for playing your part."}</p></section>
              </>}
              <p className="rp-disclaimer">Interactive preview · fictional match · no live changes</p>
            </main>
            <nav className="rp-app-nav" aria-label="App navigation"><button aria-current={screen === "home" ? "page" : undefined} onClick={() => navigate("home")}>⌂ Home</button><button aria-current={screen !== "home" ? "page" : undefined} onClick={() => navigate("match")}>◈ Match</button></nav>
          </div>
          <p className="rp-status" role="status">{notice || `Podium ${podiumDesign.toUpperCase()} + personal ${personalDesign.toUpperCase()} · ${width === "phone" ? "390 px phone" : "760 px wide"}`}</p>
        </div>
      </div>
      {image && <dialog ref={dialog} className="rp-overlay" aria-label={`${image} image`} onCancel={() => setImage(null)} onClick={event => { if (event.target === event.currentTarget) setImage(null); }}><section className="rp-modal"><div className="rp-modal-toolbar"><a href={assets[imageKey]} download={`ballers-${imageKey}.png`}>Download PNG</a><button autoFocus onClick={() => setImage(null)}>Close ×</button></div><img src={assets[imageKey]} width="1080" height="1350" alt={`${image} export, 1080 by 1350 pixels`} /></section></dialog>}
    </div>
  );
}
