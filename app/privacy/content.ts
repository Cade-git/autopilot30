/** Verbatim copy of app/privacy/privacy.md. */
export const PRIVACY_MARKDOWN = `# Privacy Policy

Effective Date: December 28, 2026
Last Updated: December 29, 2026

This Privacy Policy explains how EasyLean, the operator of the EasyLean website and app available at https://easylean.app (together, the "Service"), collects, uses, shares, and protects information. It also explains the choices you have. Questions about this Privacy Policy can be sent to support@easylean.app.

## 1. Scope

This Privacy Policy applies to information collected through the Service. It does not apply to third-party websites or services that we link to or that you use separately, such as Google or Stripe, which are governed by their own privacy policies.

EasyLean is a general wellness app. It is not a health care provider, health plan, or health care clearinghouse, and it is not a "covered entity" or "business associate" under the Health Insurance Portability and Accountability Act (HIPAA). Information you provide to the Service is handled as described in this Privacy Policy, not under HIPAA.

If you are a Washington or Nevada consumer, also read the Consumer Health Data Privacy Policy at https://easylean.app/consumer-health-data.

## 2. Information We Collect

**Information you provide**

- **Account information.** Your email address and password when you sign up with email. If you continue with Google, Google provides your name, email address, and profile picture, which are stored with your account by our sign-in provider.
- **Quiz answers.** Sex, age, height, current weight, goal weight, activity level, gym access, meals per day, pace, food preference, and foods you like or avoid. We use these to calculate your calorie, protein, step, and water targets and to choose your meals.
- **Your plan and what you record.** Your plan and any adjustments to it, meals and swaps, favorite meals, meals you mark as eaten, extra foods you log, custom recipes, weigh-ins, steps, water, workouts, and grocery list checks.
- **Food at home.** If you mark groceries as bought, the foods you have at home, the date you bought each one, and the date you froze it, if you did. We also save your eating style and whether you chose "Quick meals only." We use this to plan meals, update your grocery list, and send "Use it soon" reminders if you turn them on.
- **Recipe photos, videos, links, and text.** If you import a recipe, you provide a photo, a video including its sound, a link to a video or to a recipe on a website, a caption, or pasted text so it can be read and turned into a recipe draft. We also record that an import happened, such as its type, time, the AI provider used, and how much it cost us, so we can apply daily limits. That record does not include the photo, video, link, web page, or text.
- **Reviews.** If you send a review, your rating, your comment, and whether you allow it to be featured.
- **Notification settings.** If you turn on push notifications, your reminder preferences, reminder times, and time zone.
- **Communications.** The content of messages you send to support, and your email address.

**Information collected automatically**

- **Push subscription details.** If you turn on push notifications, the push subscription endpoint and keys provided by your browser, and your browser type.
- **Referral information.** If the link you followed includes a referral code or source, your browser stores it. If you then create an account, whether with an email address and password or with Google, the referral code, the source, or both are saved with your account on our server, along with how you signed up and the date and time. The first referral saved for an account is kept and is not replaced later. It is deleted when you delete your account.
- **Agreement records.** When you agree to the Terms of Service and Privacy Policy, we record your account, the date and time, the versions of the Terms and Privacy Policy you agreed to, and whether you agreed while signing up with email, while signing up with Google, or on the agreement page. We also record your browser's user agent (which identifies the browser and device type) and a keyed scrambled (hashed) value derived from your network (IP) address. We do not store the IP address itself in this record. We use this record to show that the agreement was given. It is deleted when you delete your account.
- **Download records.** If you use "Download my data," we log the date and time of each download, your browser's user agent, and a keyed scrambled (hashed) value derived from your network (IP) address, so that a download made by someone who took over an account leaves a record. These records are deleted when you delete your account.
- **Security information.** To limit password guessing and other abuse, we count sign-in, sign-up, and password-reset attempts using a scrambled (hashed) value derived from the visitor's network address or email address.
- **Technical information.** Like most websites, our hosting provider may log technical information such as IP address, browser type, pages requested, and the date and time of requests.

Before you create an account, your quiz answers and plan are stored in your browser. After you create an account, they are saved to your account.

## 3. How We Use Information

We use the information described above to:

- create and maintain your account and keep you signed in;
- build your plan, show your daily meals, grocery list, and progress, and adjust your targets and explain each change;
- sync your information across the devices you sign in on and keep an offline copy in your browser;
- read recipe photos, videos, links, captions, or pasted recipe text when you ask us to, and find foods when you search;
- send the reminders you choose to turn on;
- respond to support requests, including refund requests;
- protect the Service and its users against fraud, abuse, and unauthorized access;
- understand how people find the Service, using referral codes and sources;
- comply with law and enforce our Terms of Service; and
- keep a record of your agreement to the Terms of Service and Privacy Policy.

We do not sell your personal information, and we do not use it for third-party advertising.

## 4. Cookies and Browser Storage

We use cookies that are necessary for the Service to work:

- **Sign-in cookies** (named \`__Host-easylean\`, which may be split into numbered parts) keep you signed in. They are HttpOnly, so scripts in the page cannot read them.
- **Google sign-in cookie** (\`__Host-easylean_next\`) protects sign-in with Google and remembers where to send you afterward. It lasts up to 15 minutes.
- **Team access cookies** (\`__Host-easylean_demo\` and \`__Host-easylean_film\`) are used only by the EasyLean team to open hidden demo or filming sessions. They last up to 12 hours.

We do not use advertising or cross-site tracking cookies, and we do not use third-party analytics services.

Your browser's local storage holds an offline copy of your plan and records (under the key \`autopilot30:v1\`), any referral code or source from the link you followed, and a referral code for sharing your plan. Session storage holds small interface settings, such as update notices you have closed. The app's service worker also caches app files so the Service can load offline. Signing out or deleting your account removes the offline copy of your plan and records from that browser. Referral codes stored in your browser remain until you clear your browser's site data.

## 5. Service Providers and Other Third Parties

We share information with service providers only as needed to operate the Service:

- **Supabase** provides our database and sign-in system and stores account information, plans, logs, recipes, reviews, and notification settings for us. Supabase also stores passwords in hashed form.
- **Vercel** hosts the website and app and may process technical logs such as IP addresses.
- **Google** provides "Continue with Google" sign-in. If you use it, Google tells us your name, email address, and profile picture.
- **Google Gemini and Anthropic Claude** (the Gemini API and the Claude API) are used when you import a recipe. Our server sends the photo, the video including its sound, the video link, and any caption or pasted text to one of them so it can fill in the recipe title, ingredients, steps, and estimated nutrition. Photos, captions added to photos, and pasted text go to Anthropic Claude Haiku. Videos, including their sound, go only to Google Gemini: we send Google a YouTube link so it can read the video, and for TikTok we send Google the caption, not the video. Any caption you add to a video also goes only to Google. If Anthropic is not set up, or we select Gemini instead, photos, captions added to photos, and pasted text go to Google Gemini.
- **Links to recipe websites.** When you import a link to a website, our server opens that page. The website can see that our server asked for it. We do not send the website your name, email address, or account information. If the page includes recipe details in a form our server can read, nothing is sent to an AI provider. If it does not, our server sends the text of the page to Anthropic Claude Haiku to find the recipe, or to Google Gemini if Anthropic is not set up or we select Gemini instead. We do not store the page.
- **What happens to imported files.** Photos and text pass through our server and are not stored by us. An uploaded video is placed in private storage, sent to Google, and then deleted from our storage and from Google's file storage right after it is read, whether or not a recipe was found. If that is interrupted, a daily clean-up removes the video from our storage, normally within 24 hours. If our request to delete the video from Google's file storage fails, Google deletes that file after 48 hours. We save only the recipe you choose to save, along with the link and the creator or website name if you imported from a link. We do not use your photos, videos, links, or text to train AI models. Google and Anthropic may keep information they receive for a period of time under their own terms. We currently use Google's unpaid Gemini API service, so Google may use the content we send to improve its products, and human reviewers may read it. Please do not upload medical records, photos of people, or other private information, and import only recipes you are allowed to use. You can type a recipe in yourself instead, in which case nothing is sent to Google or Anthropic for this feature. Nutrition amounts filled in this way are estimates and are not medical advice.
- **TikTok** receives the link when you import from a TikTok link. Our server asks TikTok for the public caption of that video. We do not send TikTok your name, email address, or account information.
- **USDA FoodData Central and Open Food Facts** receive the search words or barcode number you enter when you search for a food. We do not send them your name, email address, or account information.
- **Push notification services** operated by your browser or device maker deliver reminders if you turn them on.
- **Stripe** handles payments if you buy a subscription. As of the Effective Date, paid subscriptions are not on sale, and creating a free account sends nothing to Stripe. If you buy a subscription, Stripe collects your card and contact details, we send Stripe your email address, and we can see your payments and subscription status. We never see your full card number.

We may also disclose information if required by law or legal process, to protect the rights, safety, or property of EasyLean, our users, or others, or as part of a merger, acquisition, reorganization, or sale of assets, in which case this Privacy Policy will continue to apply to your information.

## 6. Data Retention

We keep your account and the information stored with it until you delete your account. We do not automatically delete inactive accounts.

Records used to limit sign-in and other attempts are kept in scrambled form, normally for up to two days. Our service providers, including Supabase, Vercel, Google, and Stripe, may keep logs, backups, or records for longer periods under their own policies and legal obligations. Deleting your account does not remove payment records that Stripe keeps, or information Google, Anthropic, or TikTok received when you used the recipe import feature.

## 7. Your Choices and Account Deletion

- **Access and correction.** You can review and change most of the information in your account, such as your profile, plan, logs, and recipes, from within the Service. You can also write to support@easylean.app to ask what information we hold about you or to ask us to correct it.
- **Download my data.** If you are signed in, you can download a copy of your information from Settings, under "Account & Sync," by tapping "Download my data." The file is in JSON format. It includes your account details (such as your email address, when the account was created, your last sign-in, and your sign-in methods), the profile details stored with your account, and the records stored for your account, such as your profile and plan, logs, custom recipes, favorites, food preferences, reviews, reminder settings and devices, agreement records, referral information, and download records. The keys that let our servers send notifications to your devices are left out. You can download your data up to five times an hour. You can also ask us for a copy by writing to support@easylean.app.
- **Account deletion.** You can delete your account at any time in Settings or on your Account page. Deletion takes effect immediately and cannot be undone. It ends any paid subscription and removes your account and the information stored with it from our database, including your profile and plan, logs, custom recipes, favorites, reviews, push subscriptions, and reminder settings. The browser you use to delete the account also removes the copy of your plan and records stored in it, its other stored app data and cached app files, and its push notification subscription. Your other devices are signed out. The next time one of them opens the app, returns to it, or reconnects and can reach our servers, it removes the copy stored on it, its other stored app data and cached app files, and its push notification subscription, and shows that your account was deleted. Until then, or while it is offline, that copy stays on that device. If a device was signed out for another reason, such as a password change, and your account still exists, it keeps its copy so that anything not yet synced is not lost.
- **Push notifications.** You can turn reminders off in Settings at any time, or block notifications in your browser or device settings.
- **Recipe import.** You can choose not to import recipes from photos, videos, links, or pasted text, and type them in yourself.
- **Browser storage.** You can clear cookies and site data in your browser settings. Doing so will sign you out and remove the offline copy stored in that browser.

## 8. Data Security

We use reasonable technical and organizational measures designed to protect information, including encrypted HTTPS connections, sign-in cookies that scripts in the page cannot read, database access rules that limit each account to its own records, and keeping secret keys on our servers. No method of transmission or storage is completely secure, so we cannot guarantee absolute security. Please use a strong, unique password and keep your sign-in details private.

## 9. Children's Privacy and Age Requirement

The Service is intended only for adults aged 18 or older and is not directed to anyone under 18. We do not knowingly collect personal information from anyone under 18. If you believe someone under 18 has provided information to us, please contact support@easylean.app and we will delete it.

## 10. US State Privacy Rights and Do Not Track

Depending on where you live, applicable state law may give you rights to request access to, correction of, or deletion of your personal information, or to opt out of certain uses. We do not sell personal information or share it for targeted advertising. To make a request, write to support@easylean.app. We may need to verify that the request comes from you or your authorized agent, and we will not discriminate against you for exercising a privacy right.

Some browsers offer a "Do Not Track" signal. Because there is no common standard for how to respond to these signals, the Service does not respond to them. We do not track users across third-party websites.

## 11. Changes to This Privacy Policy

We may update this Privacy Policy from time to time. When we do, we will post the updated policy on this page and update the "Last Updated" date above. If a change is material, we will provide additional notice, such as a notice within the Service or by email, where reasonably practicable.

## 12. Contact Information

Questions or requests about this Privacy Policy or your information can be sent to EasyLean at support@easylean.app.
`;
