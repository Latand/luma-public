# Bounded pitch viewport

The trainer uses a stable pitch scale that follows the melody across registers. The visible span is at most 10 semitones, including margins.

## Baseline behavior

On base `d08a95cc`, `app/app.js:321` combines visible targets and four seconds of lookahead. `goalFor` has a minimum span and an uncapped maximum (`:338`), and `planScale` grows around the previous bounds or retains them when the destination is empty (`:343–349`). In the synthetic 1657 × 607 Chromium baseline, Fragment, Detail and Wider showed 27, 25.5 and 30 semitones respectively while MIDI 60 was active and MIDI 84 was still outside the plot. Contour in Fragment showed 27. The rounded percentiles at `:331–335` also admit the extreme of 25 samples. Twenty-four MIDI 60 frames and one MIDI 84 frame expanded a separate 8-semitone window to 29.5.

## Implementation

- `followRange` in `app/app.js` uses a fixed span and a movable center. Detail shows **4**, Fragment **8**, and Wider **10** semitones. The bounds start at 8 semitones before the first draw. At a fixed plot height, spacing stays constant within each mode.
- Follow the current drawn target via `targetAt(t, effective(), true)`, including the effective octave, contour edits and drawn wordless targets. Use the existing lookup's winner when targets overlap. Keep the center while the target is at least half a semitone from either edge. Recenter in the same frame when it leaves that inner band, including the first frame of a contiguous register leap. The plot clips distant past and future targets.
- During a rest, keep the last center and apply the same follow rule to the first eligible entry within 0.35 song seconds, within the current playback segment. Load, import, seek, phrase or A–B reposition, restart, lives rewind and loop wrap center afresh on the destination target or an entry within 0.35 seconds. The fallback is MIDI 60 plus the effective octave. A view or octave change also triggers reframing.
- Live, Review, camera and XR use the same projection. Live and saved voice points retain their trace and score paths.

## Octave scoring and guides

All three preset levels accept the same pitch class in any octave, within ±80 cents for Easy, ±50 for Normal and
±35 for Precise. Preserve timing and coverage thresholds. Replay and rescoring use octave equivalence for named
presets, including legacy takes. Verified-target feedback uses the same pitch distance. Saved raw traces and earlier
aggregate results remain intact.

Draw dim copies of the vocal target at −12 and +12 semitones from the selected vocal octave in Notes and Contour. Use
the same pitch projection and plot clip. Copies share the existing target colours at 42% opacity and carry no scoring
frames or map entries. Guide labels appear where the full text fits within the visible note bar. Each scored note
keeps its hit or miss mark on its visible copy as the window follows the current note. Contour places the mark at
the note midpoint. When the midpoint falls in a sample gap, the mark uses the closest visible painted segment of
the same note. The marker fits inside the plot.

In octave-free levels, a recent run of confident in-corridor points covering at least 120 ms of song time can select
the canonical or an adjacent octave. The scan can skip one isolated sample while keeping gaps between accepted points
at most 75 ms. Hold the selection through rests and carry it into the first frame of a register change. Listening uses
the chosen vocal octave. Explicit jumps, wraps, map and take changes re-evaluate the selection at the new position.
Paused and playing review recover the last qualified octave using samples within the take through the playhead.
Inside the take, both limit rest lookahead to the recorded end. A seek into a rest with no upcoming target in that
lookahead uses the preceding drawn target within the take when available. Singing uses the current capture start as
its cutoff.

## Verification and delivery

For this delivery, short non-browser probes check the actual scoring and projection functions, including transport
resets and the single-sample spike. Earlier desktop captures and measurements document rendered geometry. Fresh
browser automation and video tests were waived for this delivery.

The earlier before/after desktop captures use **1657 × 607**, the dark Ukrainian UI, and synthetic exercises.
The fixture matrix describes what to compare across Notes, Contour and the three scale settings.

| Fixture | Frames and assertions |
| --- | --- |
| Lesson-like synthetic exercise | Two sustained targets at MIDI 62 and 63 with a one-second gap. Check rail labels, target visibility and consistent pitch spacing during each sustain and the rest. |
| Wide synthetic exercise | MIDI 60 at 0–2 s, 84 at 8.8–12 s, 86 at 13–14 s and 67 at 30–34 s. Compare the distant note, rest, register onset and long hold. Check seek destinations in both registers and in the empty tail. |
| Fast changes and transport | Contiguous MIDI 60 → 61 → 60 → 84 → 60, one second per note. Compare both sides of the leap, an A–B wrap from high to low, restart and song change. Check stable framing through adjacent steps and target visibility in the first frame after each leap. |
| Noisy microphone | A held 60 with 24 confident frames at MIDI 48 or 72 and one outlier. Compare clean and noisy takes during singing and on paused and playing seeks. |
| Rest near take end | Seek in Notes and Contour to a rest just before the take ends, with a distant target just after the take. Compare the first paused and playing frames. |
| Contour sample gap | Remove the target sample at the midpoint of a held note. Check the hit and miss marks in the canonical and adjacent octaves against the visible segments of that note. |

Keep captures in private evidence storage. Check code, generated public text, commit text and the PR body for private
data and retain required license notices. The deployer runs `studio/build_html.py --rebuild` from the accepted
source snapshot against staged copies of served lessons and trainers. After verifying the embedded song and audio
payloads, install those HTML files at their existing routes and check the served bytes. The existing user-browser
refresh path can be used when available.

## Deferred

Phone layout and visual checks, 3D work, breath annotation and publication cleanup are outside this change.
