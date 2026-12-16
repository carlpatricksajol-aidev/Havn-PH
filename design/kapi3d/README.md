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

`process.py` turns the 1024 px renders (saved next to it as hold-b.png, peek-a.png, wave-a.png, sleep-b.png,
awake-b.png, student-a.png) into `assets/kapi/*.webp` and writes `layout.json`: where the print's photo window and
its bottom border sit, in % of `hold.webp` (landlord.js and kapi3d.js use those numbers).
