# Kapi in 3D: where the pictures come from

Made 16 Dec 2026 for the Keeper pop-up and Kapi's places on the site, after Carl pointed at the unicorn on
assistantly.com ("That's the quality that I want for Kapi").

- Model: GPT Image 2.6 (Higgsfield), quality high, 1k, transparent background, about 2.5 credits for two versions.
- Reference: Kapi's November picture (`assets/capy/kapi.webp`), uploaded as media `175ba0c4-8c8c-4936-8071-40eb86c83374`.
  Every pose keeps him: plush caramel fur, darker snout, pink ears, evergreen (#1D3F35) bandana, and a calamansi
  with one leaf on his head. Light: neutral white studio light from the upper left (not amber, not cinematic).
- The renders used (Higgsfield job IDs; each can be downloaded again from the account):

| Picture | Job | What it is |
|---|---|---|
| `hold.webp` | `de83ffd5-d60f-4df7-a33b-3844ced19043` | standing, holding up a blank print (its window is cut out so a real photo sits behind it) |
| `peek.webp` | `76c0b79e-df3e-4c19-b123-4fedd48b990c` | looking over an edge, paws on it (cut flat under the paws) |
| `wave.webp` | `4d275d9f-448c-45ce-8948-79fed647efa4` | standing, waving |
| `sleep.webp` | `08b55afa-b449-4c91-b686-062ae35d5db4` | lying asleep (flat underside) |
| `awake.webp` | `2c645fe6-117f-4540-bdf7-7bd8cc70c038` | the same picture with his eyes open (an edit of the sleeping one, so the two line up) |
| `student.webp` | `035e222e-1bf5-496a-83fc-cae5eb91f796` | walking with a backpack and a phone |
| `eyes.webp` | `24dba10f-b733-459c-a694-68854501e6c4` | the peek with his paws over his eyes (an edit of the peek; both cut to one frame so the sign-in can swap them) |
| `keys.webp` | `76cd6bea-3d7a-4b8b-994e-0f138939592b` | walking with a house key (the listing form's steps; shown flipped, facing the way he goes) |
| `map.webp` | `2c2b34d8-9bc1-4ae9-b50b-bd47e6129bdd` | puzzled, holding a street map (404, a room that is gone) |
| `sit.webp` | `012f7f86-e11a-468f-b663-18874b32779d` | sitting on an invisible edge, paws on it, legs hanging (17 Dec: for sitting on a headline's words; references were wave.webp and student.webp uploaded again as media `33590a65-4df4-4ff2-9256-ff1df48f50d6` and `1a7a2c09-bad5-45ba-baa1-cde63790a3a4`, because the old reference and job IDs no longer load in the current Higgsfield workspace) |

`print-heart.svg` and `print-plus.svg` are the empty prints he holds on an empty Saved list and on a Keeper's first listing.

`process.py` turns the 1024 px renders (saved next to it as hold-b.png, peek-a.png, wave-a.png, sleep-b.png,
awake-b.png, student-a.png) into `assets/kapi/*.webp` and writes `layout.json`: where the print's photo window and
its bottom border sit, in % of `hold.webp` (landlord.js and kapi3d.js use those numbers).
