# Remaining player avatar prompts — CV-142

Three are done (Marcus Hale, Danny Okafor, Theo Brandt — studio portraits, kept as the
"used a real headshot" minority). **The remaining eleven are deliberately not portraits.**
A real group's avatars are a grab bag: someone's action shot from a game, someone's dog,
someone's flowers, someone who never changed it from a photo of their boots. That is what
makes the demo read as a real squad rather than a stock-photo set.

Four batch prompts below, covering 3 + 3 + 3 + 2.

---

## The shared block — paste this with every batch

These constraints are not style preferences. They come from how the avatar actually renders:
`Avatar` masks to a circle (`borderRadius: box/2`, `overflow: hidden`) at boxes from **28pt to
88pt**. Corners are cut off entirely, and at 28pt there are only ~84 real pixels to work with.

> **Shared rules for every image in this batch:**
> Square 1:1. One single clear dominant subject, framed tight and centred, filling the middle
> 60–70% of the frame with clear margin on all four sides — the image will be cropped to a circle
> and displayed as small as 28 pixels, so wide scenes, small distant figures and busy backgrounds
> are unusable. Strong tonal separation between subject and background. Natural available light,
> candid and lived-in rather than studio-lit. Photorealistic, shot on a 50mm or 85mm lens with
> shallow depth of field. No text, no watermark, no logo, no border, no vignette, no collage or
> split frames. Any people shown are fictional and must not resemble any real or famous person.
>
> Generate three separate square images:

*(If your tool returns one image at a time, paste the shared block once and then ask for image 1,
2, 3 in turn — the point is that all three share the wording verbatim.)*

---

## Batch 1 — on the pitch

> 1. A footballer photographed mid-air heading a ball, cropped tight from the chest up, floodlights
>    and a dark blurred night sky behind him. Fair skin, ginger hair, freckles, late 20s.
> 2. A goalkeeper in gloves diving to his left, cropped close on his upper body and outstretched
>    hands, blurred green grass behind. East Asian man, mid-20s, black hair.
> 3. A footballer celebrating, arms flung wide, head tipped back, cropped tight on head and
>    shoulders, blurred crowd behind him. Dark skin, early 20s, short twists, open joyful mouth.

## Batch 2 — around the game

> 1. A man sitting on a wooden bench lacing up a football boot, photographed close from the side,
>    hands and boot in sharp focus, his face partly visible and out of focus behind. Olive skin,
>    early 30s, black hair, full dark beard.
> 2. A pair of well-worn leather football boots hanging by their knotted laces over a shoulder,
>    photographed close against a plain blurred outdoor background, late afternoon light.
> 3. A lone footballer in silhouette against a deep orange sunset on an empty pitch, cropped tight
>    so the figure fills most of the frame, ball at his feet.

## Batch 3 — off the pitch entirely

> 1. A bunch of wild flowers — cornflowers, daisies and a few poppies — crammed into a chipped
>    glass jar on a sunlit windowsill, photographed close so the flowers fill the frame.
> 2. A golden retriever's head and shoulders, looking straight into the lens with its mouth open,
>    photographed at eye level outdoors, blurred green background.
> 3. A close overhead photograph of a plate of jollof rice with fried plantain and a piece of
>    grilled chicken, on a plain wooden table.

## Batch 4 — two more people

> 1. A candid close photograph of a man laughing genuinely, head and shoulders, caught mid-laugh
>    with his eyes creased shut, outdoors on an overcast day. Dark skin, late 30s, shaved head,
>    greying stubble.
> 2. A man in a knitted bobble hat and a scarf on a cold morning, breath visible in the air,
>    photographed close, cheeks flushed. Very fair skin, ash-blond hair showing under the hat,
>    around 30.

---

## Reject on sight

- **Anything where the subject is small in the frame.** This is the failure mode for action shots
  specifically — a beautiful wide photo of a player on a pitch becomes an unreadable smudge at
  28pt. If you can't tell what it is squinting at a thumbnail, it fails.
- **Anything cropped tight to the very edge.** The circular mask removes the corners; a subject
  touching the frame edge loses part of itself.
- **Busy or high-detail backgrounds.** Crowds, foliage, and pitch markings all turn to noise at
  small sizes. Blur behind the subject is doing real work here.
- **Split frames, grids, or collages.** Some tools return three images as one grid — that is three
  unusable images.

---

## Mapping — which image belongs to whom

Assigned so the two players with no match history (Miles, Gabe) get the joke avatars, since their
profiles are the emptiest in the demo.

| Player | Image | Status |
|---|---|---|
| Marcus Hale | studio portrait | ✅ done |
| Danny Okafor | studio portrait | ✅ done |
| Theo Brandt | studio portrait | ✅ done |
| Sam Whitaker | 1.1 header, mid-air | |
| Ellis Park | 1.2 goalkeeper diving | (he is the fixture GK, #1) |
| Caleb Nwosu | 1.3 celebrating | |
| Jonah Reyes | 2.1 lacing boots | |
| Miles Ferreira | 2.2 boots over shoulder | |
| Owen Delgado | 2.3 sunset silhouette | |
| Riley Chen | 3.1 flowers in a jar | |
| Tobias Meyer | 3.2 golden retriever | |
| Gabe Vandermolen | 3.3 jollof rice | |
| Andre Boone | 4.1 laughing | |
| Isaac Lindqvist | 4.2 bobble hat | |

The three finished files are staged at `C:/Users/nhyir/Downloads/campus-ball-avatars/`, named by
player. The mapping above is the only record of which prompt produced which face — it exists
nowhere else.
