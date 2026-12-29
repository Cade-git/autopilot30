# Recipe import from websites, photos, and videos: copy for legal review

Status: drafted by engineering and **not yet reviewed**. The text below is live in the app as soon as this branch is merged and deployed.

`TERMS_VERSION` and `PRIVACY_VERSION` are now `2026-12-28.3`.

## Please decide

1. **People who already agreed.** They agreed to version `.2`, which did not mention websites, videos, sound, links, TikTok, or Anthropic. The app only checks that somebody agreed once, so nobody is asked again. Should existing people agree to `.3` before their first import? If yes, that is a code change.
2. **Google's use of the data.** On Gemini's **free** tier Google may use what we send to improve its products, and people may read it. On the **paid** tier Google says it does not. We should use a paid key. If that is confirmed, the sentence about Google improving its products can be removed. Until then it has to stay.
3. **"We do not use them to train AI models"** is true of EasyLean. It does not speak for Google or Anthropic, and the policy says so.
4. **"Deleted right after it is read."** We delete the video from our storage and tell Google to delete its copy, whether or not the import worked. If that call fails, Google removes the file by itself after 48 hours. Both companies may keep request logs under their own terms.
5. **"Normally within 24 hours"** describes leftovers from an interrupted upload. A daily job removes them, and the host may start it up to an hour late.
6. **Rights to videos.** The app tells people to import only videos they are allowed to use, and the Terms now say the same. We store the link and the creator's name with the recipe and show both. Is that enough for recipes read from other people's videos? Do YouTube's terms allow sending its public links to Gemini, a feature Google itself offers?
7. **Recipes from websites.** Our server opens the one page a person pastes, as `EasyLeanRecipeImport`, and never follows other links on it. We save the title, ingredients, steps, and nutrition to that person's own account, never the photo, and show "Recipe from" the site with a link back. Steps can be the site's own wording. Is saving them for private use acceptable, or should steps be left out or reworded? We do not check a site's terms or robots.txt.
8. **Consumer health data.** Is the new Anthropic line needed here, given that recipes are not tied to health details when they are sent?

## In the app

Under the import choices:

> Only import recipes you're allowed to use. We save the recipe, not the video.
>
> We send your photo, or your video with its sound, and any caption or video link to Google or Anthropic to read the recipe. For a website, our server opens the page, and sends its text to them only when the page has no recipe details we can read. Uploaded files are deleted from our storage right after. Privacy Policy

On every imported recipe:

> Estimated macros — confirm or adjust before saving

On a recipe from a website, with a link back:

> Recipe from Allrecipes

Other messages:

> Instagram doesn't let apps pull videos. Save the Reel to your phone and upload it here (paste the caption too for best results).

> For the most accurate recipe, save the TikTok and upload the video.

> We couldn't find a recipe in that. Try another link, video, or photo.

> Contains mushrooms (on your dislikes). Try zucchini instead.

The last kind is shown next to the existing reminder that foods to avoid are preferences, not an allergy check.

## What is sent, and where

| What | Sent to | Kept by us |
| --- | --- | --- |
| Photo (made smaller first, which also drops location data) | Anthropic, or Google | Never stored |
| Pasted recipe text | Anthropic, or Google | Never stored |
| Uploaded video with sound, and its caption | Google | Private storage until it is read, then deleted |
| YouTube link, and pasted caption | Google | The link, if the recipe is saved |
| TikTok link | TikTok, for the public caption | The link and creator, if the recipe is saved |
| TikTok caption | Google | Never stored |
| Instagram link | Nobody | Never stored |
| Website link | That website, which sees our server and not the person | The link and site name, if the recipe is saved |
| Text of a web page, only when it has no recipe details we can read | Anthropic, or Google | Never stored |

For each import we keep the account, type, time, provider, model, result, size, cost, and duration. Never the content.

## Changes to the published pages

### Privacy Policy

**Before**

> - **Recipe photos and pasted text.** If you add a recipe from a photo or pasted text, you provide that photo or text so it can be read and turned into a recipe draft.

**After**

> - **Recipe photos, videos, links, and text.** If you import a recipe, you provide a photo, a video including its sound, a link to a video or to a recipe on a website, a caption, or pasted text so it can be read and turned into a recipe draft. We also record that an import happened, such as its type, time, the AI provider used, and how much it cost us, so we can apply daily limits. That record does not include the photo, video, link, web page, or text.

### Privacy Policy

**Before**

> - read recipe photos or pasted recipe text when you ask us to, and find foods when you search;

**After**

> - read recipe photos, videos, links, captions, or pasted recipe text when you ask us to, and find foods when you search;

### Privacy Policy

**Before**

> - **Google Gemini** is used when you add a recipe from a photo or pasted text. Our server sends that photo or text to Gemini so it can fill in the recipe title, ingredients, steps, and estimated nutrition. We do not store the photo or the original pasted text; we save only the recipe you choose to save. Google may retain information it receives for a period of time, and depending on the type of Gemini service used, Google may use it to improve its products and human reviewers may read it. Please do not upload medical records, photos of people, or other private information. You can type a recipe in yourself instead, in which case nothing is sent to Gemini.

**After**

> - **Google Gemini and Anthropic Claude** (the Gemini API and the Claude API) are used when you import a recipe. Our server sends the photo, the video including its sound, the video link, and any caption or pasted text to one of them so it can fill in the recipe title, ingredients, steps, and estimated nutrition. Photos, captions, and pasted text may go to either company. Videos and links to videos go to Google.
- **Links to recipe websites.** When you import a link to a website, our server opens that page. The website can see that our server asked for it. We do not send the website your name, email address, or account information. If the page includes recipe details in a form our server can read, nothing is sent to an AI provider. If it does not, our server sends the text of the page to Google Gemini or Anthropic Claude to find the recipe. We do not store the page.
> - **What happens to imported files.** Photos and text pass through our server and are not stored by us. An uploaded video is placed in private storage, sent to Google, and then deleted from our storage and from Google's file storage right after it is read, whether or not a recipe was found. If that is interrupted, a daily clean-up removes the video, normally within 24 hours. We save only the recipe you choose to save, along with the link and the creator or website name if you imported from a link. We do not use your photos, videos, links, or text to train AI models. Google and Anthropic may keep information they receive for a period of time under their own terms, and depending on the type of Gemini service used, Google may use it to improve its products and human reviewers may read it. Please do not upload medical records, photos of people, or other private information, and import only recipes you are allowed to use. You can type a recipe in yourself instead, in which case nothing is sent to Google or Anthropic for this feature. Nutrition amounts filled in this way are estimates and are not medical advice.
> - **TikTok** receives the link when you import from a TikTok link. Our server asks TikTok for the public caption of that video. We do not send TikTok your name, email address, or account information.

### Privacy Policy

**Before**

> or information Google received when you used the recipe photo or text feature.

**After**

> or information Google, Anthropic, or TikTok received when you used the recipe import feature.

### Privacy Policy

**Before**

> - **Recipe photos.** You can choose not to use the photo or pasted-text feature and type recipes in yourself.

**After**

> - **Recipe import.** You can choose not to import recipes from photos, videos, links, or pasted text, and type them in yourself.

### Terms of Service

**Before**

> Recipes and nutrition details filled in from a photo or pasted text are produced with AI

**After**

> Recipes and nutrition details filled in from a photo, video, link, caption, or pasted text are produced with AI

### Terms of Service

**Before**

> or photos of people, including when using the recipe photo or text feature;

**After**

> or photos or videos of people who have not agreed to it, including when using the recipe import feature;
> - import a recipe, video, photo, web page, or text that you do not have the right to use;

### Terms of Service

**Before**

> custom recipes, recipe photos or pasted recipe text, and reviews

**After**

> custom recipes, recipe photos, videos, links, captions, or pasted recipe text, and reviews

### Terms of Service

**Before**

> and for the Gemini AI service used to read recipe photos and pasted recipe text, Stripe

**After**

> and for the Gemini AI service used to read recipe photos, videos, links, and text, Anthropic for the Claude AI service used to read recipe photos and text, recipe websites you link to, YouTube, TikTok, and Instagram for videos you link to, Stripe

### Terms of Service

**Before**

> estimated nutrition filled in from a photo or pasted text, can be inaccurate

**After**

> estimated nutrition filled in from a photo, video, link, caption, or pasted text, can be inaccurate

### Consumer Health Data Privacy Policy

**Before**

> - Google, only if you add a recipe from a photo or pasted text, in which case that photo or text is sent to Google Gemini to prepare a recipe draft.

**After**

> - Google and Anthropic, only if you import a recipe from a photo, video, link, caption, or pasted text, in which case that content is sent to the Google Gemini API or the Anthropic Claude API to prepare a recipe draft. Videos, including their sound, go to Google.
