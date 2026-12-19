Restyle the UI of CarePath Africa to look like a warm, modern African NGO / public-health website. VISUAL CHANGES ONLY: do not change any API routes, data, logic, safety rules, or the text of the safety footer. npm run build must still pass.



DESIGN SYSTEM

\- Fonts via next/font/google: "DM Serif Display" for headings, "Inter" for body text.

\- Colours (add to tailwind.config as named colours):

&#x20; cream #FAF6EE (page background), ink #1A1A1A (text, primary buttons),

&#x20; ochre #F2B705 (main accent), ochreDeep #D98E04, leaf #3E8E41 (secondary accent),

&#x20; clay #C2552D (emergency/danger), sand #EDE6D9 (borders, subtle panels).

\- Primary buttons: solid ink background, white text, slightly rounded, a bit of padding. Secondary buttons: ink outline.

\- Cards: white, rounded-2xl, soft shadow, sand border.

\- A reusable <BrushHighlight> component: an inline SVG hand-painted brush stroke (irregular edges) placed behind or under a word, in ochre or leaf. Use it sparingly.



PAGE LAYOUT (app/page.tsx)

1\. Top nav: small logo mark (a simple SVG of a stylised map pin made of a leaf shape, ochre + leaf green) + "CarePath Africa" wordmark; right side a black "Start a referral" button that scrolls to the form.

2\. Hero section (two columns on desktop, stacked on mobile):

&#x20;  - Left: large serif headline "The right care, \*at the right place\*, faster." with an ochre BrushHighlight under "right place". Subheading: "Evidence-backed referral support for community health workers in Lagos. Powered by Fireworks Nexus." Buttons: "Start a referral" (primary) and "How it works" (secondary, scrolls to the steps).

&#x20;  - Right: a decorative composition: a large ochre circle with green and ochre brush strokes behind a white card showing three real stats in big serif numbers: "2,798 facilities mapped", "20 Lagos LGAs", "\~seconds per referral". No photos of people.

3\. "How it works" row: 4 icon cards in a line (lucide-react icons): Danger-sign check, Care assessment, Facility match, Referral you approve. One short sentence each.

4\. The referral tool section (existing form + results), restyled:

&#x20;  - Section title in serif with a leaf-green BrushHighlight.

&#x20;  - Form inside a large white card: case textarea, example buttons as pill chips, LGA dropdown, Assess button (ink).

&#x20;  - EMERGENCY banner: clay background, white text, alert icon, bold.

&#x20;  - Assessment card: urgency as a coloured pill (clay = emergency, ochre = urgent, leaf = routine), Reasoning and Uncertain as tidy icon lists.

&#x20;  - Facility cards: serif facility name, level and ownership as small pills, distance in large text, "Open in Maps" link, source line in small grey text, unknowns in a sand-coloured note box.

&#x20;  - Referral: textarea styled like paper (cream background, subtle lines feel), checkbox, Approve \& Copy button; show "Copied ✓" feedback.

&#x20;  - Run trace: a neat table in a sand panel titled "Routed by Fireworks Nexus Auto", totals in bold.

5\. Footer: ink background, cream text: the existing safety disclaimer, "Facility data: GRID3 NGA Health Facilities", and "Built with Fireworks Nexus".



QUALITY

\- Fully responsive (looks good on a phone).

\- Accessible: good contrast, visible focus rings, buttons have labels.

\- Subtle polish only: gentle hover states and fade-in for results. No heavy animation.

\- Update app/layout.tsx metadata title "CarePath Africa - Referral support for health workers".

When done, run npm run build, fix any errors, and summarise what changed.

