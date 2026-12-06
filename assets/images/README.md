# ClubPost image assets

**Every image here is optional.** The app builds and every screen looks finished without any of them
(gradients, vector logo and colored letter avatars are used instead).

## How to add / replace / remove an image

1. Drop the file in the right folder using the **exact name** from the table (`.png`, `.jpg`, `.jpeg` or `.webp`).
2. Run `node scripts/generate-asset-manifest.js`
   (or add `"assets": "node scripts/generate-asset-manifest.js"` to `package.json` scripts and run `npm run assets`).
3. Restart Metro with a clean cache: `npx expo start -c`.

To remove an image, delete the file and repeat steps 2–3. No component needs to be edited.

## Files

| Image name | Location | Recommended size | Aspect | Required? | Purpose |
|---|---|---|---|---|---|
| clubpost-logo.png | branding/ | 512 × 512 (transparent PNG) | 1:1 | Optional (vector logo used if absent) | Logo on the Welcome screen |
| clubpost-icon.png | branding/ | 512 × 512 | 1:1 | Optional | Reserved for your app-icon / splash source; not rendered in-app |
| university-campus.jpg | backgrounds/ | 1600 × 1000 | 16:10 | Optional (gradient if absent) | Middle band of the Welcome screen (fades into the gradient at top and bottom) |
| welcome-hero.jpg | backgrounds/ | 1200 × 800 | 3:2 | Optional (blue gradient if absent) | Background of the "Explore. Join. Be Part of Our Community." banner on Home |
| robotics-cover.jpg | clubs/ | 1200 × 600 | 2:1 | Optional | Club Details cover for clubs whose name matches robotics / mechatronics / automation / AI |
| coding-cover.jpg | clubs/ | 1200 × 600 | 2:1 | Optional | Cover for coding / dev / programming / tech / software / MTC clubs |
| design-cover.jpg | clubs/ | 1200 × 600 | 2:1 | Optional | Cover for design / art / creative / media / photo clubs |
| business-cover.jpg | clubs/ | 1200 × 600 | 2:1 | Optional | Cover for business / entrepreneurship / marketing / finance clubs |
| club-placeholder.png | clubs/ | 1200 × 600 | 2:1 | Optional | Cover for any club that matches none of the categories above |
| default-user.png | avatars/ | 512 × 512 | 1:1 | Optional (blue letter avatar if absent) | Shown when a user has no profile photo |
| default-club.png | avatars/ | 512 × 512 | 1:1 | Optional (colored letter avatar if absent) | Shown when a club has no `avatar_url` |
| *(post images)* | posts/ | – | – | – | Loaded dynamically from Supabase Storage – nothing to add here |

### Notes
- Cover images are shown with `cover` fitting, so keep the subject centered; the top ~25 % sits under the back/share buttons.
- Photos work best slightly dark or with low detail at the top-left and top-right corners (white buttons sit there).
- Club logos and university logos come from the `avatar_url` columns in your database, not from this folder.
- Category matching for club covers lives in `lib/images.ts` (`COVER_RULES`) – edit the keywords there to add categories.
