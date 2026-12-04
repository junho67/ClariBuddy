# ClariBuddy Apple App Store release

Prepared on 5 November 2026. The owner confirmed a paid Apple Developer membership and no existing App Store Connect app. The iOS Bundle ID is `com.claribuddy`, matching the Android app identifier. The existing Android AAB and EAS upload key are preserved.

## Current configuration and verification

- Expo SDK 57, existing EAS owner project connected.
- Production iOS profile is a device/store build with remote build-number increments. Public API is https://13-54-221-243.sslip.io.
- iOS camera and microphone purpose strings describe on-device processing and separately agreed score uploads. Background audio and photo-library-write permission are removed.
- The app uses HTTPS and operating-system secure storage; no custom encryption implementation was found in the client. The non-exempt-encryption flag is false for this configuration. Revisit export compliance if encryption changes.
- Privacy manifests declare user IDs, product interaction, other user content, photos/videos and customer support for app functionality, linked to the user, without tracking. SDK required-reason manifests must be checked in the built IPA too.
- Signed iOS build preparation initially stopped because Apple distribution credentials were not configured. This is an account setup prerequisite, not a successful IPA build.
- Local Xcode 26.6 and an iOS 26.5 simulator runtime are available. The global selected developer directory remains unchanged. EAS builds do not require changing it.
- The previous Android endpoint https://13.54.221.243 remains active. The production iOS profile uses the public IP-based sslip.io DNS hostname, served by the same EC2 and a trusted TLS certificate. No additional application server or database is used. sslip.io is an external DNS dependency; replace it with an owned domain when available, keeping old clients working.
- Live API, AI capability, privacy and support pages respond over trusted HTTPS. The app uses first-party ID/password authentication, not social login.

## Owner authentication step

Run on the owner's terminal:

```sh
cd /Users/dongyoung/Downloads/Clarinet/app
EAS_NO_VCS=1 npx eas-cli credentials:configure-build --platform ios --profile production
```

Sign in to Apple, complete 2FA and choose the owner's paid Developer team. Create or select the distribution certificate and App Store provisioning profile for `com.claribuddy`. Never paste Apple passwords, 2FA codes, private keys or session state into chat or source files. Do not revoke unrelated existing certificates.

After credentials are ready, build with:

```sh
EAS_NO_VCS=1 npx eas-cli build --platform ios --profile production
```

The first non-interactive preparation initialized remote build number 1; a later actual build may use a higher number. Always use the built IPA's recorded build number rather than assume it.

## Create the App Store Connect app

After the Bundle ID has been registered by the signing setup, open App Store Connect > Apps > + > New App:

| Field | Value |
| --- | --- |
| Platforms | iOS |
| Name | ClariBuddy |
| Primary language | English (U.S.) |
| Bundle ID | com.claribuddy |
| SKU | CLARIBUDDY_IOS_001 |
| User access | Full Access, unless the owner needs a restricted internal team |

The name must be available in the owner's account/store. Save the numeric Apple ID from App Information; it is required to identify the app for upload. Apple account legal agreements, business/trader status, contact phone number, target countries and pricing must reflect the owner's actual details and cannot be invented.

## Upload and review

Set `ascAppId` under `submit.production.ios` in eas.json after the numeric ID is known. Use the owner's Apple/ASC authorization or a properly authorized App Store Connect API key. API private keys belong in a protected location, never in the app source or public build environment.

```sh
EAS_NO_VCS=1 npx eas-cli submit --platform ios --profile production --latest
```

An upload processed by TestFlight is distinct from App Review submission and public release. Test the resulting build on iPhone/iPad, finish the listing and App Privacy answers, choose the correct build, then submit the review. Do not describe an uploaded build as approved or publicly released.

## English metadata and reviewer access

Copy-ready English text is in `app/store/apple-app-store/en-US/`: name, subtitle, promotional text, keywords, description and review notes. Text-length checks passed.

- Category: Education; Music can be a secondary category if appropriate.
- Privacy URL: https://13-54-221-243.sslip.io/privacy
- Support URL: https://13-54-221-243.sslip.io/support
- Account deletion: https://13-54-221-243.sslip.io/delete-account
- Operator: 최찬석. Public support: rchoi2029@gmail.com.
- No advertising, subscriptions or in-app purchases in this version. ClariBuddy Plus is hidden in release builds (`PLUS_FOR_SALE`).
- 1:1 lessons are requested in the app and paid outside it by bank transfer after the teacher confirms (Guideline 3.1.3(d), person-to-person services). Lesson contact (email or messenger ID) is collected: declare Contact Info → Email Address, linked, App Functionality, in App Privacy.
- Standard Apple EULA unless the owner provides a different valid agreement.
- Dedicated Apple reviewer login: `app/credentials/apple-app-review-access.txt`, verified against the live HTTPS API. Enter it only in the private App Review Sign-in Information fields. Keep the separate recovery-key file private. It is separate from the Google reviewer account.

Current Apple uploads require Xcode 26 or later and the iOS 26 SDK or later. Check the actual SDK used in the signed binary. With iPad support enabled, supply real iPad screenshots in addition to the required iPhone screenshots. Use current App Store Connect size requirements and actual native app captures; do not submit browser captures as native screenshots.

## App Privacy worksheet

This is based on the current code and enabled server features; final answers must cover the shipped binary and third-party handling.

| Data type | Flow and purpose |
| --- | --- |
| User ID | Account ID, assigned guest/account identity, authentication, backup and abuse prevention. App Functionality, linked, no tracking. |
| Product Interaction | Practice progress and preferences uploaded when cloud backup is enabled. App Functionality, linked, no tracking. |
| Other User Content | Imported score notes, titles and filenames in optional backup; PDF score content for AI. App Functionality, linked, no tracking. |
| Photos or Videos | Selected score photos uploaded after per-upload agreement to Anthropic processing. App Functionality, conservatively linked, no tracking. Do not claim ephemeral handling for the entire provider flow. |
| Customer Support | In-app requests, safety reports and replies associated with the account or guest identity. App Functionality, linked, no tracking. |

Audio and hand-video analysis stays on the device; no uploaded audio/video for those analyses. Apple defines collection differently from Play: off-device data retained longer than necessary to service a real-time request is collected. The room display nickname is held in memory during participation; account identifiers and consent records are retained. Do not copy Play's Name classification into Apple without applying Apple's definitions.

The support form does not show the account name prominently beside the submission, so the strict Apple optional-feedback disclosure exception is not assumed. External AI standard retention and exceptions are disclosed; lack of raw-image storage on the EC2 does not mean the provider retains nothing. No ATT prompt is needed for the current no-tracking design.

## Remaining release validation

- Signed IPA: Bundle ID, signature/profile team, distribution type, SDK/build number, purpose strings, ATS, privacy manifests and bundled camera model/runtime.
- TestFlight on real iPhone/iPad: permission denial/re-enable, pitch capture, hand-camera start/stop, backgrounding, files/photos/PDF, notifications, export/share, account recovery, cloud conflict and deletion.
- Actual screenshots, App Review contact phone, current age-rating questionnaire and owner business/trader details.
- Evidence of distribution rights for existing art, 3D models, score arrangements and adapted UI in `app/assets/rights.json`. A binary build does not establish these rights.

## Official sources

- https://docs.expo.dev/versions/v57.0.0/
- https://docs.expo.dev/submit/ios/
- https://developer.apple.com/news/upcoming-requirements/
- https://developer.apple.com/app-store/app-privacy-details/
- https://developer.apple.com/app-store/review/guidelines/

## Verification record, 5 November 2026

- Root `npm test`: 15 server integration tests, the live local account-client scenario, TypeScript, all 16 repertoire checks and synthetic finger tests passed.
- iOS and Android source privacy checks and the score-image byte-format test passed.
- A fresh iOS Metro export produced Hermes bytecode and all 44 referenced assets, including the offline hand model/runtime. This is not an IPA.
- EC2 release: `/opt/claribuddy/releases/release-20261105-ios-review-final`, selected by `/opt/claribuddy/current`; an online SQLite backup was completed before deployment.
- Public smoke checks passed on the DNS endpoint: trusted HTTPS, database readiness, policy/support/deletion pages, model/runtime/WASM delivery, unauthorized progress rejection, guest authentication, WSS identity and logout revocation.
- The dedicated Apple reviewer login and authenticated progress access passed on the DNS endpoint; the temporary session was logged out. The IP endpoint remains healthy and serves the revised policy too.
- Store text length checks passed. The release-readiness check still fails for missing owner distribution-rights evidence for brand art, reference models and repertoire. Componentry UI license evidence is now verified. This check must not be described as entirely passing.
- Actual DNS64/NAT64 device testing, signed native binary inspection, App Store Connect creation, signing and submission remain outstanding. The attempted public DNS64 probe could not resolve its resolver hostname in this environment and is not treated as a successful IPv6 test.
